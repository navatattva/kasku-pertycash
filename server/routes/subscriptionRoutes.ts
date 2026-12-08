import type { Express } from 'express';
import { getSnapshot } from '../db.ts';
import {
  authenticateRequest,
  requirePermission,
} from '../middleware/authMiddleware.ts';
import {
  cancelSubscriptionInvoice,
  confirmInvoicePayment,
  createPlanCheckout,
  getPublicPlansPayload,
  getSubscriptionOverview,
  updateBillingProfile,
} from '../services/subscriptionService.ts';
import { broadcastSnapshot } from '../sse.ts';

export function registerSubscriptionRoutes(app: Express): void {
  // Public pricing catalog (accessible from AuthScreen before login)
  app.get('/api/subscription/plans', (_req, res) => {
    res.json(getPublicPlansPayload());
  });

  app.get('/api/subscription', authenticateRequest, (_req, res) => {
    res.json(getSubscriptionOverview());
  });

  app.patch(
    '/api/subscription/profile',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload profil penagihan tidak valid.' });
        return;
      }
      const result = updateBillingProfile({
        billingEmail:
          typeof body.billingEmail === 'string' ? body.billingEmail : undefined,
        billingContactName:
          typeof body.billingContactName === 'string'
            ? body.billingContactName
            : undefined,
        paymentMethod:
          typeof body.paymentMethod === 'string'
            ? body.paymentMethod
            : undefined,
        actor: {
          name: req.auth!.user.name,
          roleLabel: req.auth!.role.name,
        },
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        subscription: result.subscription,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.post(
    '/api/subscription/checkout',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload checkout paket tidak valid.' });
        return;
      }
      const result = createPlanCheckout({
        planId: String(body.planId ?? ''),
        billingCycle: String(body.billingCycle ?? 'monthly'),
        paymentMethod:
          typeof body.paymentMethod === 'string'
            ? body.paymentMethod
            : undefined,
        payerName:
          typeof body.payerName === 'string' ? body.payerName : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        actor: {
          name: req.auth!.user.name,
          roleLabel: req.auth!.role.name,
        },
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.status(result.mode === 'invoice_created' ? 201 : 200).json({
        mode: result.mode,
        subscription: result.subscription,
        invoice: result.invoice,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.post(
    '/api/subscription/invoices/:id/confirm',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = (req.body as Record<string, unknown> | undefined) ?? {};
      const result = confirmInvoicePayment({
        invoiceId: String(req.params.id ?? ''),
        paymentReference:
          typeof body.paymentReference === 'string'
            ? body.paymentReference
            : undefined,
        actor: {
          name: req.auth!.user.name,
          roleLabel: req.auth!.role.name,
        },
      });
      if (!result.ok) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        subscription: result.subscription,
        invoice: result.invoice,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.post(
    '/api/subscription/invoices/:id/cancel',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const result = cancelSubscriptionInvoice({
        invoiceId: String(req.params.id ?? ''),
        actor: {
          name: req.auth!.user.name,
          roleLabel: req.auth!.role.name,
        },
      });
      if (!result.ok) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        subscription: result.subscription,
        invoice: result.invoice,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );
}
