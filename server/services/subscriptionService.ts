import crypto from 'node:crypto';
import type {
  BillingCycle,
  PaymentMethodId,
  SubscriptionFeatureKey,
  SubscriptionInvoice,
  SubscriptionPlanId,
  SubscriptionQuotaKey,
  WorkspaceSubscription,
} from '../../src/types/pettycash.ts';
import {
  addDaysIso,
  ANNUAL_DISCOUNT_PCT,
  buildFeatureLockedMessage,
  calculateInvoiceAmount,
  checkQuotaAllowance,
  evaluateSubscriptionState,
  getPlanDefinition,
  GRACE_PERIOD_DAYS,
  hasPlanFeature,
  isValidBillingCycle,
  isValidPaymentMethod,
  isValidPlanId,
  MANUAL_PAYMENT_INFO,
  resolveSubscription,
  SAAS_PLANS,
  TRIAL_DURATION_DAYS,
} from '../../src/utils/subscriptionPlans.ts';
import {
  computeSubscriptionUsage,
  memoryDb,
  writeDbAtomically,
} from '../db.ts';
import { appendAuditTrailLog } from './activityLogService.ts';

export interface SubscriptionActor {
  name: string;
  roleLabel: string;
}

export function getPublicPlansPayload() {
  return {
    trialDays: TRIAL_DURATION_DAYS,
    graceDays: GRACE_PERIOD_DAYS,
    annualDiscountPct: ANNUAL_DISCOUNT_PCT,
    plans: SAAS_PLANS,
    paymentInfo: MANUAL_PAYMENT_INFO,
  };
}

export function getWorkspaceSubscription(): WorkspaceSubscription {
  memoryDb.subscription = resolveSubscription(memoryDb.subscription);
  return memoryDb.subscription;
}

export function getSubscriptionOverview() {
  const nowIso = new Date().toISOString();
  const subscription = resolveSubscription(memoryDb.subscription, nowIso);
  memoryDb.subscription = subscription;
  const evaluated = evaluateSubscriptionState(subscription, nowIso);
  const usage = computeSubscriptionUsage(nowIso);
  return {
    subscription,
    evaluated,
    usage,
    plans: SAAS_PLANS,
    paymentInfo: MANUAL_PAYMENT_INFO,
  };
}

export function assertFeatureAllowed(
  feature: SubscriptionFeatureKey
): { ok: true } | { ok: false; error: string; code: 'PLAN_FEATURE_LOCKED' } {
  const sub = getWorkspaceSubscription();
  if (hasPlanFeature(sub, feature)) {
    return { ok: true };
  }
  return {
    ok: false,
    error: buildFeatureLockedMessage(feature),
    code: 'PLAN_FEATURE_LOCKED',
  };
}

export function assertQuotaAllowed(
  quotaKey: SubscriptionQuotaKey,
  addCount = 1
): { ok: true } | { ok: false; error: string; code: 'PLAN_QUOTA_EXCEEDED' } {
  const nowIso = new Date().toISOString();
  const sub = getWorkspaceSubscription();
  const usage = computeSubscriptionUsage(nowIso);
  const currentMap: Record<SubscriptionQuotaKey, number> = {
    users: usage.activeUsers,
    departments: usage.activeDepartments,
    monthly_requests: usage.monthlyRequests,
    vendors: usage.activeVendors,
    recurring_templates: usage.activeRecurringTemplates,
  };
  const check = checkQuotaAllowance(
    sub,
    quotaKey,
    currentMap[quotaKey],
    addCount,
    nowIso
  );
  if (check.allowed) return { ok: true };
  return {
    ok: false,
    error:
      check.message ||
      'Kuota paket Anda sudah penuh. Silakan upgrade paket di menu Langganan & Paket.',
    code: 'PLAN_QUOTA_EXCEEDED',
  };
}

function nextInvoiceNumber(
  existingInvoices: readonly SubscriptionInvoice[],
  nowIso: string
): string {
  const ym = nowIso.slice(0, 7).replace('-', '');
  const prefix = `INV-${ym}-`;
  let maxSeq = 0;
  for (const inv of existingInvoices) {
    if (inv.invoiceNumber.startsWith(prefix)) {
      const tail = Number.parseInt(inv.invoiceNumber.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function logSubscriptionEvent(params: {
  entityId: string;
  referenceNumber: string;
  title: string;
  amount?: number;
  decision?: 'approve' | 'reject' | 'info' | 'warning';
  actor: SubscriptionActor;
  note: string;
  timestamp: string;
}): void {
  appendAuditTrailLog({
    actionType: 'security_policy_updated',
    entityType: 'rbac_policy',
    entityId: params.entityId,
    referenceNumber: params.referenceNumber,
    title: params.title,
    departmentId: 'SYSTEM',
    departmentName: 'Langganan SaaS',
    requesterName: params.actor.name,
    amount: params.amount ?? 0,
    decision: params.decision ?? 'info',
    actorName: params.actor.name,
    actorRole: params.actor.roleLabel,
    note: params.note,
    timestamp: params.timestamp,
  });
}

export function updateBillingProfile(input: {
  billingEmail?: string;
  billingContactName?: string;
  paymentMethod?: string;
  actor: SubscriptionActor;
}):
  | { ok: true; subscription: WorkspaceSubscription }
  | { ok: false; error: string } {
  const sub = getWorkspaceSubscription();
  const nowIso = new Date().toISOString();

  if (input.billingEmail !== undefined) {
    const trimmed = input.billingEmail.trim().toLowerCase();
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return { ok: false, error: 'Format email penagihan tidak valid.' };
    }
    sub.billingEmail = trimmed || undefined;
  }

  if (input.billingContactName !== undefined) {
    sub.billingContactName =
      input.billingContactName.trim().slice(0, 80) || undefined;
  }

  if (input.paymentMethod !== undefined) {
    if (!isValidPaymentMethod(input.paymentMethod)) {
      return { ok: false, error: 'Metode pembayaran tidak valid.' };
    }
    sub.paymentMethod = input.paymentMethod;
  }

  sub.updatedAt = nowIso;
  memoryDb.subscription = sub;

  logSubscriptionEvent({
    entityId: `sub-${sub.planId}`,
    referenceNumber: `SUB-${sub.planId.toUpperCase()}`,
    title: 'Perbarui Kontak Penagihan SaaS',
    actor: input.actor,
    note: `Email invoice: ${sub.billingEmail || 'tidak diatur'}.`,
    timestamp: nowIso,
  });

  writeDbAtomically();
  return { ok: true, subscription: sub };
}

export function createPlanCheckout(input: {
  planId: string;
  billingCycle: string;
  paymentMethod?: string;
  payerName?: string;
  notes?: string;
  actor: SubscriptionActor;
}):
  | {
      ok: true;
      mode: 'switched_free' | 'invoice_created';
      subscription: WorkspaceSubscription;
      invoice?: SubscriptionInvoice;
    }
  | { ok: false; error: string } {
  if (!isValidPlanId(input.planId)) {
    return { ok: false, error: 'Paket langganan tidak ditemukan.' };
  }
  const billingCycle: BillingCycle = isValidBillingCycle(input.billingCycle)
    ? input.billingCycle
    : 'monthly';
  const paymentMethod: PaymentMethodId =
    input.paymentMethod && isValidPaymentMethod(input.paymentMethod)
      ? input.paymentMethod
      : 'bank_transfer';

  const plan = getPlanDefinition(input.planId as SubscriptionPlanId);
  const sub = getWorkspaceSubscription();
  const nowIso = new Date().toISOString();

  // Downgrade / switch directly to free Lite plan
  if (plan.id === 'lite') {
    sub.planId = 'lite';
    sub.status = 'active';
    sub.billingCycle = 'monthly';
    sub.currentPeriodStart = nowIso;
    sub.currentPeriodEnd = undefined;
    sub.cancelAtPeriodEnd = false;
    sub.updatedAt = nowIso;
    memoryDb.subscription = sub;

    logSubscriptionEvent({
      entityId: 'sub-lite',
      referenceNumber: 'SUB-LITE',
      title: 'Beralih ke Paket Lite (Gratis)',
      actor: input.actor,
      note: 'Data transaksi dan master tetap aman.',
      timestamp: nowIso,
    });

    writeDbAtomically();
    return { ok: true, mode: 'switched_free', subscription: sub };
  }

  // Limit open pending invoices to avoid spam clutter
  const openPendingCount = sub.invoices.filter(
    (inv) => inv.status === 'pending_payment'
  ).length;
  if (openPendingCount >= 5) {
    return {
      ok: false,
      error:
        'Masih ada 5 invoice menunggu pembayaran. Konfirmasi atau batalkan salah satu terlebih dahulu.',
    };
  }

  const pricing = calculateInvoiceAmount(plan.id, billingCycle);
  const periodStart = nowIso;
  const periodEnd = addDaysIso(nowIso, pricing.periodDays);
  const dueAt = addDaysIso(nowIso, 3);

  const invoice: SubscriptionInvoice = {
    id: `inv-${crypto.randomUUID().slice(0, 8)}`,
    invoiceNumber: nextInvoiceNumber(sub.invoices, nowIso),
    planId: plan.id,
    planName: plan.name,
    billingCycle,
    amount: pricing.amount,
    paymentMethod,
    status: 'pending_payment',
    issuedAt: nowIso,
    dueAt,
    payerName: input.payerName?.trim().slice(0, 80) || input.actor.name,
    notes: input.notes?.trim().slice(0, 240) || undefined,
    periodStart,
    periodEnd,
  };

  sub.paymentMethod = paymentMethod;
  sub.invoices = [invoice, ...sub.invoices];
  sub.updatedAt = nowIso;
  memoryDb.subscription = sub;

  logSubscriptionEvent({
    entityId: invoice.id,
    referenceNumber: invoice.invoiceNumber,
    title: `Invoice Paket ${plan.name} (${billingCycle === 'annual' ? 'Tahunan' : 'Bulanan'})`,
    amount: invoice.amount,
    actor: input.actor,
    note: `Metode: ${paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'}.`,
    timestamp: nowIso,
  });

  writeDbAtomically();
  return { ok: true, mode: 'invoice_created', subscription: sub, invoice };
}

export function confirmInvoicePayment(input: {
  invoiceId: string;
  paymentReference?: string;
  actor: SubscriptionActor;
}):
  | {
      ok: true;
      subscription: WorkspaceSubscription;
      invoice: SubscriptionInvoice;
    }
  | { ok: false; error: string; status?: number } {
  const sub = getWorkspaceSubscription();
  const invoice = sub.invoices.find((inv) => inv.id === input.invoiceId);
  if (!invoice) {
    return { ok: false, error: 'Invoice tidak ditemukan.', status: 404 };
  }
  if (invoice.status === 'paid') {
    return { ok: false, error: 'Invoice ini sudah lunas.' };
  }
  if (invoice.status === 'canceled') {
    return {
      ok: false,
      error: 'Invoice sudah dibatalkan dan tidak dapat dikonfirmasi.',
    };
  }

  const nowIso = new Date().toISOString();
  const pricing = calculateInvoiceAmount(invoice.planId, invoice.billingCycle);
  const periodStart = nowIso;
  const periodEnd = addDaysIso(nowIso, pricing.periodDays || 30);

  invoice.status = 'paid';
  invoice.paidAt = nowIso;
  invoice.periodStart = periodStart;
  invoice.periodEnd = periodEnd;
  invoice.paymentReference =
    input.paymentReference?.trim().slice(0, 80) ||
    `MANUAL-${invoice.invoiceNumber}`;

  sub.planId = invoice.planId;
  sub.billingCycle = invoice.billingCycle;
  sub.status = 'active';
  sub.currentPeriodStart = periodStart;
  sub.currentPeriodEnd = periodEnd;
  sub.graceEndsAt = addDaysIso(periodEnd, GRACE_PERIOD_DAYS);
  sub.cancelAtPeriodEnd = false;
  sub.paymentMethod = invoice.paymentMethod;
  sub.updatedAt = nowIso;
  memoryDb.subscription = sub;

  logSubscriptionEvent({
    entityId: invoice.id,
    referenceNumber: invoice.invoiceNumber,
    title: `Aktivasi Paket ${invoice.planName}`,
    amount: invoice.amount,
    decision: 'approve',
    actor: input.actor,
    note: `Pembayaran dikonfirmasi (${invoice.paymentReference}). Aktif hingga ${periodEnd.slice(0, 10)}.`,
    timestamp: nowIso,
  });

  writeDbAtomically();
  return { ok: true, subscription: sub, invoice };
}

export function cancelSubscriptionInvoice(input: {
  invoiceId: string;
  actor: SubscriptionActor;
}):
  | {
      ok: true;
      subscription: WorkspaceSubscription;
      invoice: SubscriptionInvoice;
    }
  | { ok: false; error: string; status?: number } {
  const sub = getWorkspaceSubscription();
  const invoice = sub.invoices.find((inv) => inv.id === input.invoiceId);
  if (!invoice) {
    return { ok: false, error: 'Invoice tidak ditemukan.', status: 404 };
  }
  if (invoice.status !== 'pending_payment') {
    return {
      ok: false,
      error: 'Hanya invoice yang menunggu pembayaran yang dapat dibatalkan.',
    };
  }

  const nowIso = new Date().toISOString();
  invoice.status = 'canceled';
  invoice.canceledAt = nowIso;
  sub.updatedAt = nowIso;
  memoryDb.subscription = sub;

  logSubscriptionEvent({
    entityId: invoice.id,
    referenceNumber: invoice.invoiceNumber,
    title: `Pembatalan Invoice ${invoice.invoiceNumber}`,
    amount: invoice.amount,
    decision: 'warning',
    actor: input.actor,
    note: `Invoice paket ${invoice.planName} dibatalkan.`,
    timestamp: nowIso,
  });

  writeDbAtomically();
  return { ok: true, subscription: sub, invoice };
}
