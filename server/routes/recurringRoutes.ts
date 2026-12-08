import type { Express } from 'express';
import type { RecurringFrequency } from '../../src/types/pettycash.ts';
import { getSnapshot } from '../db.ts';
import {
  authenticateRequest,
  requirePermission,
} from '../middleware/authMiddleware.ts';
import {
  createRecurringExpense,
  deleteRecurringExpense,
  triggerRecurringExpense,
  updateRecurringExpense,
} from '../services/recurringService.ts';
import {
  assertFeatureAllowed,
  assertQuotaAllowed,
} from '../services/subscriptionService.ts';
import { broadcastSnapshot } from '../sse.ts';

export function registerRecurringRoutes(app: Express): void {
  app.post(
    '/api/recurring',
    authenticateRequest,
    requirePermission('requests:create'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      const featureGate = assertFeatureAllowed('recurring_expenses');
      if (!featureGate.ok) {
        res.status(403).json({ error: featureGate.error, code: featureGate.code });
        return;
      }
      const quotaGate = assertQuotaAllowed('recurring_templates', 1);
      if (!quotaGate.ok) {
        res.status(403).json({ error: quotaGate.error, code: quotaGate.code });
        return;
      }
      const result = createRecurringExpense({
        title: String(body?.title ?? ''),
        departmentId: String(body?.departmentId ?? ''),
        employeeId:
          typeof body?.employeeId === 'string' && body.employeeId.trim()
            ? body.employeeId.trim()
            : undefined,
        requesterName:
          typeof body?.requesterName === 'string' && body.requesterName.trim()
            ? body.requesterName.trim()
            : req.auth!.user.name,
        category: String(body?.category ?? ''),
        vendorId:
          typeof body?.vendorId === 'string' && body.vendorId.trim()
            ? body.vendorId.trim()
            : undefined,
        amount: Number(body?.amount),
        frequency: String(body?.frequency ?? 'monthly') as RecurringFrequency,
        nextDueDate: String(body?.nextDueDate ?? ''),
        notes: typeof body?.notes === 'string' ? body.notes : '',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.status(201).json({
        template: result.template,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.patch(
    '/api/recurring/:id',
    authenticateRequest,
    requirePermission('requests:create'),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      const result = updateRecurringExpense({
        templateId: String(req.params.id),
        title: typeof body?.title === 'string' ? body.title : undefined,
        departmentId:
          typeof body?.departmentId === 'string' ? body.departmentId : undefined,
        employeeId:
          typeof body?.employeeId === 'string' ? body.employeeId : undefined,
        requesterName:
          typeof body?.requesterName === 'string'
            ? body.requesterName
            : undefined,
        category: typeof body?.category === 'string' ? body.category : undefined,
        vendorId: typeof body?.vendorId === 'string' ? body.vendorId : undefined,
        amount:
          body?.amount !== undefined ? Number(body.amount) : undefined,
        frequency:
          typeof body?.frequency === 'string'
            ? (body.frequency as RecurringFrequency)
            : undefined,
        nextDueDate:
          typeof body?.nextDueDate === 'string' ? body.nextDueDate : undefined,
        notes: typeof body?.notes === 'string' ? body.notes : undefined,
        active: typeof body?.active === 'boolean' ? body.active : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({
        template: result.template,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );

  app.delete(
    '/api/recurring/:id',
    authenticateRequest,
    requirePermission('requests:create'),
    (req, res) => {
      const result = deleteRecurringExpense(String(req.params.id));
      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.json({ state: getSnapshot(req.auth!.permissions) });
    }
  );

  app.post(
    '/api/recurring/:id/trigger',
    authenticateRequest,
    requirePermission('requests:create'),
    (req, res) => {
      const body = (req.body && typeof req.body === 'object'
        ? req.body
        : {}) as Record<string, unknown>;
      const result = triggerRecurringExpense({
        templateId: String(req.params.id),
        createdByUserId: req.auth!.user.id,
        amountOverride:
          body.amount !== undefined && body.amount !== ''
            ? Number(body.amount)
            : undefined,
        receiptRef:
          typeof body.receiptRef === 'string' ? body.receiptRef : undefined,
        receiptImageUrl:
          typeof body.receiptImageUrl === 'string'
            ? body.receiptImageUrl
            : undefined,
        receiptImageName:
          typeof body.receiptImageName === 'string'
            ? body.receiptImageName
            : undefined,
        notesOverride: typeof body.notes === 'string' ? body.notes : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      broadcastSnapshot();
      res.status(201).json({
        request: result.request,
        template: result.template,
        state: getSnapshot(req.auth!.permissions),
      });
    }
  );
}
