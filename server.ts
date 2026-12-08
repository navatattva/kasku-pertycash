import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  checkDatabaseHealth,
  closeDatabaseConnections,
  getSnapshot,
  initDatabase,
} from './server/db.ts';
import { authenticateRequest } from './server/middleware/authMiddleware.ts';
import { generalApiRateLimiterMiddleware } from './server/middleware/rateLimiter.ts';
import { securityHeadersMiddleware } from './server/middleware/securityHeaders.ts';
import { registerActivityLogRoutes } from './server/routes/activityLogsRoutes.ts';
import { registerAuthRoutes } from './server/routes/authRoutes.ts';
import { registerClosingRoutes } from './server/routes/closingsRoutes.ts';
import { registerDepartmentRoutes } from './server/routes/departmentsRoutes.ts';
import { registerDownPaymentRoutes } from './server/routes/downPaymentsRoutes.ts';
import { registerMasterRoutes } from './server/routes/masterRoutes.ts';
import { registerModuleRoutes } from './server/routes/modulesRoutes.ts';
import { registerRbacRoutes } from './server/routes/rbacRoutes.ts';
import { registerRecurringRoutes } from './server/routes/recurringRoutes.ts';
import { registerRequestRoutes } from './server/routes/requestsRoutes.ts';
import { registerSubscriptionRoutes } from './server/routes/subscriptionRoutes.ts';
import { registerSuperadminRoutes } from './server/routes/superadminRoutes.ts';
import { registerUploadRoutes } from './server/routes/uploadsRoutes.ts';
import {
  ensureTenantRegistry,
  getSnapshotForTenant,
} from './server/services/superadminService.ts';
import { handleSseStream } from './server/sse.ts';

dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

export interface CreateAppOptions {
  skipFrontend?: boolean;
}

export async function createApp(options: CreateAppOptions = {}) {
  dotenv.config({ path: '.env.local' });
  dotenv.config({ path: '.env' });
  const storageMode = await initDatabase();
  ensureTenantRegistry();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware);
  app.use('/api', generalApiRateLimiterMiddleware);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', async (_req, res) => {
    const dbHealth = await checkDatabaseHealth();
    res.status(dbHealth.ok ? 200 : 503).json({
      ok: dbHealth.ok,
      storage: dbHealth.storage || storageMode,
      time: new Date().toISOString(),
    });
  });

  registerAuthRoutes(app);

  app.get('/api/state', authenticateRequest, (req, res) => {
    const imp = req.auth!.impersonation;
    if (imp) {
      res.json(getSnapshotForTenant(imp.tenantId, req.auth!.permissions, imp));
      return;
    }
    res.json(getSnapshot(req.auth!.permissions));
  });

  app.get('/api/stream', authenticateRequest, handleSseStream);

  registerSuperadminRoutes(app);
  registerRbacRoutes(app);
  registerUploadRoutes(app);
  registerRequestRoutes(app);
  registerRecurringRoutes(app);
  registerDepartmentRoutes(app);
  registerMasterRoutes(app);
  registerModuleRoutes(app);
  registerSubscriptionRoutes(app);
  registerDownPaymentRoutes(app);
  registerClosingRoutes(app);
  registerActivityLogRoutes(app);

  // Return JSON 404 for unknown /api/* endpoints instead of SPA HTML fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Safe API error handler: avoid leaking stack traces or internal file paths
  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: NextFunction
    ): void => {
      if (req.path.startsWith('/api/')) {
        if (err instanceof SyntaxError && 'body' in err) {
          res.status(400).json({ error: 'Format JSON tidak valid.' });
          return;
        }
        res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
        return;
      }
      next(err);
    }
  );

  const proposalDir = path.resolve(__dirname, 'docs', 'proposal');
  app.get('/proposal/download/pdf', (_req, res) => {
    const filePath = path.join(
      proposalDir,
      'KasKu-Kargo-Business-Proposal-Deck.pdf'
    );
    res.download(filePath, 'KasKu-Kargo-Business-Proposal-Deck.pdf');
  });
  app.get('/proposal/download/pptx', (_req, res) => {
    const filePath = path.join(
      proposalDir,
      'KasKu-Kargo-Business-Proposal-Deck.pptx'
    );
    res.download(filePath, 'KasKu-Kargo-Business-Proposal-Deck.pptx');
  });
  app.use('/proposal', express.static(proposalDir, { index: 'presentation.html' }));

  const instagramDir = path.resolve(__dirname, 'docs', 'instagram');
  const allowedIgFiles = new Set([
    'slide-1-hook.jpg',
    'slide-2-solusi.jpg',
    'slide-3-fitur.jpg',
    'slide-4-keunggulan.jpg',
    'slide-5-cta.jpg',
  ]);
  app.get('/instagram/download/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '');
    if (!allowedIgFiles.has(filename)) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }
    res.download(path.join(instagramDir, filename), `KasKu-IG-${filename}`);
  });
  app.use('/instagram', express.static(instagramDir, { index: 'index.html' }));

  const isProd = process.env.NODE_ENV === 'production';
  if (!options.skipFrontend) {
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

export async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const app = await createApp();

  if (
    isProd &&
    !process.env.AUTH_JWT_SECRET?.trim() &&
    !process.env.SESSION_SECRET?.trim()
  ) {
    console.warn(
      '[KasKu Kargo] AUTH_JWT_SECRET belum diatur. Menggunakan secret sementara di memori; atur AUTH_JWT_SECRET di Environment Dokploy agar sesi tetap aktif saat container restart.'
    );
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`KasKu Kargo server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[KasKu Kargo] Menerima sinyal ${signal}, menutup server...`);
    server.close(async () => {
      await closeDatabaseConnections().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  return server;
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  startServer();
}
