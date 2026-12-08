import type { Express } from 'express';
import type {
  ColdForecastMethod,
  IndustryPresetId,
} from '../../src/types/pettycash.ts';
import { getSnapshot } from '../db.ts';
import {
  authenticateRequest,
  requirePermission,
} from '../middleware/authMiddleware.ts';
import {
  applyIndustryPreset,
  dispatchWhatsAppNotification,
  updateBusinessProfileConfig,
  updateForecastModuleConfig,
  updateFraudGuardConfig,
  updateTaxModuleConfig,
  updateWhatsAppModuleConfig,
} from '../services/modulesService.ts';
import { assertFeatureAllowed } from '../services/subscriptionService.ts';
import { broadcastSnapshot } from '../sse.ts';

export function registerModuleRoutes(app: Express): void {
  app.patch(
    '/api/business-profile',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload profil bisnis tidak valid.' });
        return;
      }
      if (body.assetTrackingEnabled === true) {
        const gate = assertFeatureAllowed('asset_tracking');
        if (!gate.ok) {
          res.status(403).json({ error: gate.error, code: gate.code });
          return;
        }
      }
      const result = updateBusinessProfileConfig({
        companyName:
          typeof body.companyName === 'string' ? body.companyName : undefined,
        industryPreset:
          typeof body.industryPreset === 'string'
            ? (body.industryPreset as IndustryPresetId)
            : undefined,
        unitLabel:
          typeof body.unitLabel === 'string' ? body.unitLabel : undefined,
        assetTrackingEnabled:
          typeof body.assetTrackingEnabled === 'boolean'
            ? body.assetTrackingEnabled
            : undefined,
        assetLabel:
          typeof body.assetLabel === 'string' ? body.assetLabel : undefined,
        assetCodeLabel:
          typeof body.assetCodeLabel === 'string'
            ? body.assetCodeLabel
            : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        businessProfile: result.businessProfile,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.post(
    '/api/business-profile/apply-preset',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object' || typeof body.industryPreset !== 'string') {
        res.status(400).json({ error: 'Pilih preset industri yang valid.' });
        return;
      }
      const result = applyIndustryPreset({
        industryPreset: body.industryPreset as IndustryPresetId,
        companyName:
          typeof body.companyName === 'string' ? body.companyName : undefined,
        seedCategories: Boolean(body.seedCategories),
        seedDepartments: Boolean(body.seedDepartments),
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        businessProfile: result.businessProfile,
        addedCategoriesCount: result.addedCategoriesCount ?? 0,
        addedDepartmentsCount: result.addedDepartmentsCount ?? 0,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.patch(
    '/api/modules/tax',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pengaturan modul tidak valid.' });
        return;
      }
      if (body.enabled === true) {
        const gate = assertFeatureAllowed('tax_module');
        if (!gate.ok) {
          res.status(403).json({ error: gate.error, code: gate.code });
          return;
        }
      }
      const result = updateTaxModuleConfig({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        enablePpn:
          typeof body.enablePpn === 'boolean' ? body.enablePpn : undefined,
        enablePph23:
          typeof body.enablePph23 === 'boolean' ? body.enablePph23 : undefined,
        enablePph21:
          typeof body.enablePph21 === 'boolean' ? body.enablePph21 : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        taxModule: result.taxModule,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.patch(
    '/api/modules/forecast',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pengaturan modul forecast tidak valid.' });
        return;
      }
      if (body.enabled === true) {
        const gate = assertFeatureAllowed('forecast_module');
        if (!gate.ok) {
          res.status(403).json({ error: gate.error, code: gate.code });
          return;
        }
      }
      const result = updateForecastModuleConfig({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        coldStartMethod:
          typeof body.coldStartMethod === 'string'
            ? (body.coldStartMethod as ColdForecastMethod)
            : undefined,
        budgetUtilizationAssumptionPct:
          body.budgetUtilizationAssumptionPct !== undefined
            ? Number(body.budgetUtilizationAssumptionPct)
            : undefined,
        horizonDays:
          body.horizonDays !== undefined ? Number(body.horizonDays) : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        forecastModule: result.forecastModule,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.patch(
    '/api/modules/fraud-guard',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pengaturan guard tidak valid.' });
        return;
      }
      if (body.enabled === true) {
        const gate = assertFeatureAllowed('fraud_guard');
        if (!gate.ok) {
          res.status(403).json({ error: gate.error, code: gate.code });
          return;
        }
      }
      const result = updateFraudGuardConfig({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        requireReceiptImage:
          typeof body.requireReceiptImage === 'boolean'
            ? body.requireReceiptImage
            : undefined,
        receiptRequiredMinAmount:
          body.receiptRequiredMinAmount !== undefined
            ? Number(body.receiptRequiredMinAmount)
            : undefined,
        blockDuplicateReceiptRef:
          typeof body.blockDuplicateReceiptRef === 'boolean'
            ? body.blockDuplicateReceiptRef
            : undefined,
        preventSelfApproval:
          typeof body.preventSelfApproval === 'boolean'
            ? body.preventSelfApproval
            : undefined,
        detectDuplicateClaimWindowHours:
          body.detectDuplicateClaimWindowHours !== undefined
            ? Number(body.detectDuplicateClaimWindowHours)
            : undefined,
        highValueAlertAmount:
          body.highValueAlertAmount !== undefined
            ? Number(body.highValueAlertAmount)
            : undefined,
        maxSingleRequestAmount:
          body.maxSingleRequestAmount !== undefined
            ? Number(body.maxSingleRequestAmount)
            : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        fraudGuard: result.fraudGuard,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.patch(
    '/api/modules/whatsapp',
    authenticateRequest,
    requirePermission('modules:manage'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload pengaturan WhatsApp tidak valid.' });
        return;
      }
      if (body.enabled === true) {
        const gate = assertFeatureAllowed('whatsapp_module');
        if (!gate.ok) {
          res.status(403).json({ error: gate.error, code: gate.code });
          return;
        }
      }
      const result = updateWhatsAppModuleConfig({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        directorPhone:
          typeof body.directorPhone === 'string' ? body.directorPhone : undefined,
        autoSendOnNewRequest:
          typeof body.autoSendOnNewRequest === 'boolean'
            ? body.autoSendOnNewRequest
            : undefined,
        autoSendOnDecision:
          typeof body.autoSendOnDecision === 'boolean'
            ? body.autoSendOnDecision
            : undefined,
        lowBalanceReminder:
          typeof body.lowBalanceReminder === 'boolean'
            ? body.lowBalanceReminder
            : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        whatsappModule: result.whatsappModule,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.post(
    '/api/whatsapp/dispatch',
    authenticateRequest,
    requirePermission('whatsapp:dispatch'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Payload kirim WhatsApp tidak valid.' });
        return;
      }
      const rawEvent = String(body.eventType ?? 'manual_test');
      const eventType = (
        ['new_request', 'decision', 'low_balance', 'manual_test'].includes(rawEvent)
          ? rawEvent
          : 'manual_test'
      ) as 'new_request' | 'decision' | 'low_balance' | 'manual_test';

      const result = dispatchWhatsAppNotification({
        eventType,
        referenceNumber: String(body.referenceNumber ?? 'TEST-WA'),
        messagePreview: String(body.messagePreview ?? ''),
        recipientPhone:
          typeof body.recipientPhone === 'string' ? body.recipientPhone : undefined,
        status: body.status === 'queued' ? 'queued' : 'sent',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.status(201).json({
        log: result.log,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );
}
