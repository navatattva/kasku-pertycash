import type { Express } from 'express';
import { authenticatePlatformAdmin } from '../middleware/authMiddleware.ts';
import { authRateLimiterMiddleware } from '../middleware/rateLimiter.ts';
import {
  claimFirstPlatformAdmin,
  getPlatformAuthStatus,
  loginPlatformAdmin,
  logoutPlatformSession,
  resolvePlatformSessionInfo,
} from '../services/platformAuthService.ts';
import {
  createTenantWorkspace,
  getPlatformOverview,
  startTenantImpersonation,
  stopTenantImpersonation,
  updateTenantControl,
} from '../services/superadminService.ts';

export function registerSuperadminRoutes(app: Express): void {
  // Public auth status for standalone Platform Super Admin portal
  app.get('/api/superadmin/auth/status', (_req, res) => {
    res.json(getPlatformAuthStatus());
  });

  // One-time claim/setup for first Platform Super Admin (locks once claimed or env set)
  app.post(
    '/api/superadmin/auth/claim',
    authRateLimiterMiddleware,
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload setup Super Admin tidak valid.' });
        return;
      }
      const result = claimFirstPlatformAdmin({
        name: String(body.name ?? ''),
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
      });
      if (!result.ok || !result.bundle) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }
      res.status(201).json(result.bundle);
    }
  );

  // Separate Platform Super Admin login (never accepts tenant credentials)
  app.post(
    '/api/superadmin/auth/login',
    authRateLimiterMiddleware,
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload login tidak valid.' });
        return;
      }
      const result = loginPlatformAdmin({
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
      });
      if (!result.ok || !result.bundle) {
        res.status(result.status ?? 401).json({ error: result.error });
        return;
      }
      res.json(result.bundle);
    }
  );

  app.post(
    '/api/superadmin/auth/logout',
    authenticatePlatformAdmin,
    (req, res) => {
      logoutPlatformSession(req.platformAuth!.session);
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/superadmin/auth/me',
    authenticatePlatformAdmin,
    (req, res) => {
      res.json(resolvePlatformSessionInfo(req.platformAuth!.session));
    }
  );

  app.get(
    '/api/superadmin/overview',
    authenticatePlatformAdmin,
    (req, res) => {
      res.json(
        getPlatformOverview(req.platformAuth!.session, req.platformAuth!.actor)
      );
    }
  );

  app.post(
    '/api/superadmin/tenants',
    authenticatePlatformAdmin,
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pembuatan tenant tidak valid.' });
        return;
      }
      const result = createTenantWorkspace(
        {
          name: String(body.name ?? ''),
          slug: typeof body.slug === 'string' ? body.slug : undefined,
          industryPreset:
            typeof body.industryPreset === 'string'
              ? body.industryPreset
              : undefined,
          ownerName: String(body.ownerName ?? ''),
          ownerEmail: String(body.ownerEmail ?? ''),
          city: typeof body.city === 'string' ? body.city : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
          planId: typeof body.planId === 'string' ? body.planId : undefined,
          billingCycle:
            typeof body.billingCycle === 'string'
              ? body.billingCycle
              : undefined,
          subscriptionStatus:
            typeof body.subscriptionStatus === 'string'
              ? body.subscriptionStatus
              : undefined,
          trialDays:
            body.trialDays !== undefined ? Number(body.trialDays) : undefined,
          seedSampleData: Boolean(body.seedSampleData),
        },
        req.platformAuth!.actor
      );

      if (!result.ok || !result.tenant) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      res.status(201).json({
        ok: true,
        tenant: result.tenant,
        overview: getPlatformOverview(
          req.platformAuth!.session,
          req.platformAuth!.actor
        ),
      });
    }
  );

  app.patch(
    '/api/superadmin/tenants/:tenantId',
    authenticatePlatformAdmin,
    (req, res) => {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const body = req.body as Record<string, unknown>;
      if (!tenantId || !body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pembaruan tenant tidak valid.' });
        return;
      }

      const result = updateTenantControl(
        tenantId,
        {
          name: typeof body.name === 'string' ? body.name : undefined,
          ownerName:
            typeof body.ownerName === 'string' ? body.ownerName : undefined,
          ownerEmail:
            typeof body.ownerEmail === 'string' ? body.ownerEmail : undefined,
          city: typeof body.city === 'string' ? body.city : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
          status: typeof body.status === 'string' ? body.status : undefined,
          suspendedReason:
            typeof body.suspendedReason === 'string'
              ? body.suspendedReason
              : undefined,
          planId: typeof body.planId === 'string' ? body.planId : undefined,
          billingCycle:
            typeof body.billingCycle === 'string'
              ? body.billingCycle
              : undefined,
          subscriptionStatus:
            typeof body.subscriptionStatus === 'string'
              ? body.subscriptionStatus
              : undefined,
          extendTrialDays:
            body.extendTrialDays !== undefined
              ? Number(body.extendTrialDays)
              : undefined,
          reason: typeof body.reason === 'string' ? body.reason : undefined,
        },
        req.platformAuth!.actor
      );

      if (!result.ok || !result.tenant) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        tenant: result.tenant,
        overview: getPlatformOverview(
          req.platformAuth!.session,
          req.platformAuth!.actor
        ),
      });
    }
  );

  app.post(
    '/api/superadmin/tenants/:tenantId/impersonate',
    authenticatePlatformAdmin,
    (req, res) => {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = startTenantImpersonation({
        session: req.platformAuth!.session,
        actor: req.platformAuth!.actor,
        tenantId,
        reason: typeof body.reason === 'string' ? body.reason : '',
        ttlMinutes:
          body.ttlMinutes !== undefined ? Number(body.ttlMinutes) : undefined,
      });

      if (!result.ok || !result.impersonation || !result.snapshot) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        impersonation: result.impersonation,
        permissions: result.permissions,
        snapshot: result.snapshot,
      });
    }
  );

  app.post(
    '/api/superadmin/impersonation/stop',
    authenticatePlatformAdmin,
    (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      stopTenantImpersonation({
        session: req.platformAuth!.session,
        actor: req.platformAuth!.actor,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      });

      res.json({
        ok: true,
        impersonation: null,
        overview: getPlatformOverview(
          req.platformAuth!.session,
          req.platformAuth!.actor
        ),
      });
    }
  );
}
