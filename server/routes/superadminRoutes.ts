import type { Express } from 'express';
import { getSnapshot, toPublicAuthUser } from '../db.ts';
import {
  authenticateRequest,
  requirePlatformSuperAdmin,
} from '../middleware/authMiddleware.ts';
import {
  createTenantWorkspace,
  getPlatformOverview,
  startTenantImpersonation,
  stopTenantImpersonation,
  updateTenantControl,
} from '../services/superadminService.ts';

export function registerSuperadminRoutes(app: Express): void {
  app.get(
    '/api/superadmin/overview',
    authenticateRequest,
    requirePlatformSuperAdmin,
    (req, res) => {
      res.json(getPlatformOverview(req.auth!.session, req.auth!.user));
    }
  );

  app.post(
    '/api/superadmin/tenants',
    authenticateRequest,
    requirePlatformSuperAdmin,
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
        req.auth!.user
      );

      if (!result.ok || !result.tenant) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      res.status(201).json({
        ok: true,
        tenant: result.tenant,
        overview: getPlatformOverview(req.auth!.session, req.auth!.user),
      });
    }
  );

  app.patch(
    '/api/superadmin/tenants/:tenantId',
    authenticateRequest,
    requirePlatformSuperAdmin,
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
        req.auth!.user
      );

      if (!result.ok || !result.tenant) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        tenant: result.tenant,
        overview: getPlatformOverview(req.auth!.session, req.auth!.user),
      });
    }
  );

  app.post(
    '/api/superadmin/tenants/:tenantId/impersonate',
    authenticateRequest,
    requirePlatformSuperAdmin,
    (req, res) => {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = startTenantImpersonation({
        session: req.auth!.session,
        actor: req.auth!.user,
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
        user: toPublicAuthUser(req.auth!.user),
      });
    }
  );

  app.post(
    '/api/superadmin/impersonation/stop',
    authenticateRequest,
    requirePlatformSuperAdmin,
    (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      stopTenantImpersonation({
        session: req.auth!.session,
        actor: req.auth!.user,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      });

      const restoredPermissions = req.auth!.role.permissions;
      res.json({
        ok: true,
        impersonation: null,
        permissions: restoredPermissions,
        snapshot: getSnapshot(restoredPermissions),
        overview: getPlatformOverview(req.auth!.session, req.auth!.user),
      });
    }
  );
}
