import type {
  BillingCycle,
  PaymentMethodId,
  SubscriptionFeatureKey,
  SubscriptionPlanId,
  SubscriptionQuotaKey,
  SubscriptionStatus,
  WorkspaceSubscription,
} from '../types/pettycash.ts';

export const TRIAL_DURATION_DAYS = 14;
export const GRACE_PERIOD_DAYS = 3;
export const ANNUAL_DISCOUNT_PCT = 20;

export interface PlanQuotaLimits {
  users: number | null;
  departments: number | null;
  monthly_requests: number | null;
  vendors: number | null;
  recurring_templates: number | null;
}

export interface PlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  tagline: string;
  recommended?: boolean;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  annualTotalPrice: number;
  limits: PlanQuotaLimits;
  features: readonly SubscriptionFeatureKey[];
  highlights: readonly string[];
}

export interface PaymentBankAccount {
  bank: string;
  accountNumber: string;
  accountHolder: string;
}

export const MANUAL_PAYMENT_INFO: {
  bankAccounts: readonly PaymentBankAccount[];
  qrisMerchantName: string;
  whatsappConfirm: string;
  note: string;
} = {
  bankAccounts: [
    {
      bank: 'Bank BCA',
      accountNumber: '5270-8812-49',
      accountHolder: 'PT KasKu Digital Nusantara',
    },
    {
      bank: 'Bank Mandiri',
      accountNumber: '124-00-0982145-7',
      accountHolder: 'PT KasKu Digital Nusantara',
    },
  ],
  qrisMerchantName: 'KasKu UMKM · ID202600881249',
  whatsappConfirm: '+62 812-0000-4920',
  note: 'Cantumkan nomor invoice pada berita transfer. Aktivasi manual atau otomatis siap dihubungkan ke Midtrans / Xendit / Duitku.',
};

export const SAAS_PLANS: readonly PlanDefinition[] = [
  {
    id: 'lite',
    name: 'Lite',
    tagline: 'Untuk usaha mikro yang baru mulai merapikan kas kecil.',
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    annualTotalPrice: 0,
    limits: {
      users: 2,
      departments: 1,
      monthly_requests: 25,
      vendors: 10,
      recurring_templates: 0,
    },
    features: [],
    highlights: [
      'Maks. 2 user aktif & 1 divisi/cabang',
      '25 transaksi kas kecil per bulan',
      '10 data Master Vendor / Supplier',
      'Approval 2 tahap, foto struk & kasbon (DP)',
      'Opname kas, tutup buku & ekspor CSV dasar',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Pas untuk toko, kafe, atau tim kecil dengan 1–2 cabang.',
    monthlyPrice: 29_000,
    annualMonthlyPrice: 23_000,
    annualTotalPrice: 276_000,
    limits: {
      users: 5,
      departments: 2,
      monthly_requests: 150,
      vendors: 25,
      recurring_templates: 5,
    },
    features: ['multi_item_split', 'recurring_expenses'],
    highlights: [
      'Maks. 5 user aktif & 2 divisi/cabang',
      '150 transaksi kas kecil per bulan',
      '25 data Master Vendor / Supplier',
      'Multi-item split kategori dalam 1 struk',
      '5 template pengeluaran rutin (recurring)',
    ],
  },
  {
    id: 'bisnis',
    name: 'Bisnis',
    tagline: 'Kontrol anti-fraud & export jurnal akuntansi untuk UMKM berkembang.',
    recommended: true,
    monthlyPrice: 79_000,
    annualMonthlyPrice: 63_000,
    annualTotalPrice: 756_000,
    limits: {
      users: 15,
      departments: 5,
      monthly_requests: 600,
      vendors: null,
      recurring_templates: null,
    },
    features: [
      'multi_item_split',
      'recurring_expenses',
      'accounting_journal_export',
      'fraud_guard',
      'asset_tracking',
      'custom_rbac',
    ],
    highlights: [
      'Maks. 15 user aktif & 5 divisi/cabang',
      '600 transaksi per bulan · Vendor & Rutin unlimited',
      'Export Jurnal (Accurate, Jurnal.id, Odoo, ERPNext, SAP B1, NetSuite, Xero)',
      'Fraud Guard (anti-duplikat struk & batas klaim)',
      'Tracking aset/armada & custom role RBAC',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Otomasi pajak, forecast kas & notifikasi WhatsApp multi-cabang.',
    monthlyPrice: 149_000,
    annualMonthlyPrice: 119_000,
    annualTotalPrice: 1_428_000,
    limits: {
      users: 50,
      departments: null,
      monthly_requests: null,
      vendors: null,
      recurring_templates: null,
    },
    features: [
      'multi_item_split',
      'recurring_expenses',
      'accounting_journal_export',
      'fraud_guard',
      'asset_tracking',
      'custom_rbac',
      'tax_module',
      'forecast_module',
      'whatsapp_module',
      'audit_integrity',
    ],
    highlights: [
      'Hingga 50 user · Divisi & transaksi unlimited',
      'Semua fitur paket Bisnis tanpa batas',
      'Modul Pajak Indonesia (PPN, PPh 21/23)',
      'Cashflow Forecast & estimasi ketahanan kas',
      'Notifikasi WhatsApp & verifikasi integritas audit log',
    ],
  },
];

export const FEATURE_LABELS: Record<SubscriptionFeatureKey, string> = {
  multi_item_split: 'Multi-Item Split Kategori',
  recurring_expenses: 'Pengeluaran Rutin (Recurring)',
  accounting_journal_export: 'Export Jurnal Akuntansi & Mapping COA',
  fraud_guard: 'Fraud Guard (Anti-Duplikat & Batas Klaim)',
  asset_tracking: 'Tracking Aset / Armada',
  custom_rbac: 'Custom Role RBAC',
  tax_module: 'Modul Pajak (PPN, PPh 21/23)',
  forecast_module: 'Cashflow Forecast',
  whatsapp_module: 'Notifikasi WhatsApp',
  audit_integrity: 'Verifikasi Integritas Audit Log',
};

export const QUOTA_LABELS: Record<SubscriptionQuotaKey, string> = {
  users: 'User Aktif',
  departments: 'Divisi / Cabang Aktif',
  monthly_requests: 'Transaksi Bulan Ini',
  vendors: 'Master Vendor Aktif',
  recurring_templates: 'Template Pengeluaran Rutin',
};

export const PLAN_ORDER: readonly SubscriptionPlanId[] = [
  'lite',
  'starter',
  'bisnis',
  'pro',
];

export function isValidPlanId(value: string): value is SubscriptionPlanId {
  return (PLAN_ORDER as readonly string[]).includes(value);
}

export function isValidBillingCycle(value: string): value is BillingCycle {
  return value === 'monthly' || value === 'annual';
}

export function isValidPaymentMethod(value: string): value is PaymentMethodId {
  return value === 'bank_transfer' || value === 'qris';
}

export function getPlanDefinition(planId: SubscriptionPlanId): PlanDefinition {
  return SAAS_PLANS.find((p) => p.id === planId) ?? SAAS_PLANS[0];
}

export function getMinimumPlanForFeature(
  feature: SubscriptionFeatureKey
): PlanDefinition {
  return (
    SAAS_PLANS.find((p) => p.features.includes(feature)) ??
    SAAS_PLANS[SAAS_PLANS.length - 1]
  );
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function addDaysIso(baseIso: string, days: number): string {
  const baseMs = Date.parse(baseIso);
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(safeMs + days * MS_PER_DAY).toISOString();
}

export function diffDaysCeil(targetIso: string, nowIso: string): number {
  const targetMs = Date.parse(targetIso);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return 0;
  const diff = targetMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / MS_PER_DAY);
}

export function createDefaultTrialSubscription(
  nowIso: string = new Date().toISOString()
): WorkspaceSubscription {
  const trialEndsAt = addDaysIso(nowIso, TRIAL_DURATION_DAYS);
  const graceEndsAt = addDaysIso(trialEndsAt, GRACE_PERIOD_DAYS);
  return {
    planId: 'pro',
    status: 'trialing',
    billingCycle: 'monthly',
    trialStartedAt: nowIso,
    trialEndsAt,
    trialDays: TRIAL_DURATION_DAYS,
    graceEndsAt,
    paymentMethod: 'bank_transfer',
    invoices: [],
    updatedAt: nowIso,
  };
}

export function resolveSubscription(
  raw: Partial<WorkspaceSubscription> | undefined | null,
  nowIso: string = new Date().toISOString()
): WorkspaceSubscription {
  if (!raw || typeof raw !== 'object') {
    return createDefaultTrialSubscription(nowIso);
  }
  const fallback = createDefaultTrialSubscription(nowIso);
  const planId =
    typeof raw.planId === 'string' && isValidPlanId(raw.planId)
      ? raw.planId
      : fallback.planId;
  const billingCycle =
    typeof raw.billingCycle === 'string' && isValidBillingCycle(raw.billingCycle)
      ? raw.billingCycle
      : 'monthly';
  const status: SubscriptionStatus =
    raw.status === 'trialing' ||
    raw.status === 'active' ||
    raw.status === 'grace' ||
    raw.status === 'expired' ||
    raw.status === 'canceled'
      ? raw.status
      : 'trialing';

  const trialStartedAt =
    typeof raw.trialStartedAt === 'string' &&
    Number.isFinite(Date.parse(raw.trialStartedAt))
      ? raw.trialStartedAt
      : fallback.trialStartedAt;
  const trialDays =
    typeof raw.trialDays === 'number' && raw.trialDays >= 1 && raw.trialDays <= 90
      ? Math.round(raw.trialDays)
      : TRIAL_DURATION_DAYS;
  const trialEndsAt =
    typeof raw.trialEndsAt === 'string' &&
    Number.isFinite(Date.parse(raw.trialEndsAt))
      ? raw.trialEndsAt
      : addDaysIso(trialStartedAt, trialDays);

  return {
    planId,
    status,
    billingCycle,
    trialStartedAt,
    trialEndsAt,
    trialDays,
    graceEndsAt:
      typeof raw.graceEndsAt === 'string' &&
      Number.isFinite(Date.parse(raw.graceEndsAt))
        ? raw.graceEndsAt
        : addDaysIso(trialEndsAt, GRACE_PERIOD_DAYS),
    currentPeriodStart:
      typeof raw.currentPeriodStart === 'string'
        ? raw.currentPeriodStart
        : undefined,
    currentPeriodEnd:
      typeof raw.currentPeriodEnd === 'string'
        ? raw.currentPeriodEnd
        : undefined,
    cancelAtPeriodEnd: Boolean(raw.cancelAtPeriodEnd),
    billingEmail:
      typeof raw.billingEmail === 'string' ? raw.billingEmail : undefined,
    billingContactName:
      typeof raw.billingContactName === 'string'
        ? raw.billingContactName
        : undefined,
    paymentMethod:
      typeof raw.paymentMethod === 'string' &&
      isValidPaymentMethod(raw.paymentMethod)
        ? raw.paymentMethod
        : 'bank_transfer',
    invoices: Array.isArray(raw.invoices) ? raw.invoices : [],
    updatedAt:
      typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
  };
}

export interface EvaluatedSubscription {
  status: SubscriptionStatus;
  subscribedPlanId: SubscriptionPlanId;
  effectivePlanId: SubscriptionPlanId;
  effectivePlan: PlanDefinition;
  daysLeftInTrial: number;
  daysLeftInGrace: number;
  daysLeftInPeriod: number;
  isTrialActive: boolean;
  isGraceActive: boolean;
  isExpiredFallback: boolean;
  statusLabel: string;
}

export function evaluateSubscriptionState(
  rawSub: WorkspaceSubscription | undefined | null,
  nowIso: string = new Date().toISOString()
): EvaluatedSubscription {
  const sub = resolveSubscription(rawSub, nowIso);
  const nowMs = Date.parse(nowIso);

  if (sub.status === 'trialing') {
    const trialEndMs = Date.parse(sub.trialEndsAt);
    const graceEndIso =
      sub.graceEndsAt || addDaysIso(sub.trialEndsAt, GRACE_PERIOD_DAYS);
    const graceEndMs = Date.parse(graceEndIso);

    if (nowMs <= trialEndMs) {
      const daysLeft = diffDaysCeil(sub.trialEndsAt, nowIso);
      return {
        status: 'trialing',
        subscribedPlanId: sub.planId,
        effectivePlanId: 'pro',
        effectivePlan: getPlanDefinition('pro'),
        daysLeftInTrial: daysLeft,
        daysLeftInGrace: 0,
        daysLeftInPeriod: 0,
        isTrialActive: true,
        isGraceActive: false,
        isExpiredFallback: false,
        statusLabel: `Free Trial Pro · Sisa ${daysLeft} hari`,
      };
    }

    if (nowMs <= graceEndMs) {
      const daysLeftGrace = diffDaysCeil(graceEndIso, nowIso);
      return {
        status: 'grace',
        subscribedPlanId: sub.planId,
        effectivePlanId: 'pro',
        effectivePlan: getPlanDefinition('pro'),
        daysLeftInTrial: 0,
        daysLeftInGrace: daysLeftGrace,
        daysLeftInPeriod: 0,
        isTrialActive: false,
        isGraceActive: true,
        isExpiredFallback: false,
        statusLabel: `Masa Tenggang · Sisa ${daysLeftGrace} hari`,
      };
    }

    return {
      status: 'expired',
      subscribedPlanId: sub.planId,
      effectivePlanId: 'lite',
      effectivePlan: getPlanDefinition('lite'),
      daysLeftInTrial: 0,
      daysLeftInGrace: 0,
      daysLeftInPeriod: 0,
      isTrialActive: false,
      isGraceActive: false,
      isExpiredFallback: true,
      statusLabel: 'Trial Berakhir · Mode Lite (Gratis)',
    };
  }

  if (sub.status === 'active') {
    if (sub.planId === 'lite') {
      return {
        status: 'active',
        subscribedPlanId: 'lite',
        effectivePlanId: 'lite',
        effectivePlan: getPlanDefinition('lite'),
        daysLeftInTrial: 0,
        daysLeftInGrace: 0,
        daysLeftInPeriod: 0,
        isTrialActive: false,
        isGraceActive: false,
        isExpiredFallback: false,
        statusLabel: 'Aktif · Paket Lite (Gratis)',
      };
    }

    if (sub.currentPeriodEnd && Number.isFinite(Date.parse(sub.currentPeriodEnd))) {
      const periodEndMs = Date.parse(sub.currentPeriodEnd);
      const graceEndIso = addDaysIso(sub.currentPeriodEnd, GRACE_PERIOD_DAYS);
      const graceEndMs = Date.parse(graceEndIso);

      if (nowMs > graceEndMs) {
        return {
          status: 'expired',
          subscribedPlanId: sub.planId,
          effectivePlanId: 'lite',
          effectivePlan: getPlanDefinition('lite'),
          daysLeftInTrial: 0,
          daysLeftInGrace: 0,
          daysLeftInPeriod: 0,
          isTrialActive: false,
          isGraceActive: false,
          isExpiredFallback: true,
          statusLabel: 'Langganan Berakhir · Mode Lite (Gratis)',
        };
      }

      if (nowMs > periodEndMs) {
        const daysLeftGrace = diffDaysCeil(graceEndIso, nowIso);
        const plan = getPlanDefinition(sub.planId);
        return {
          status: 'grace',
          subscribedPlanId: sub.planId,
          effectivePlanId: sub.planId,
          effectivePlan: plan,
          daysLeftInTrial: 0,
          daysLeftInGrace: daysLeftGrace,
          daysLeftInPeriod: 0,
          isTrialActive: false,
          isGraceActive: true,
          isExpiredFallback: false,
          statusLabel: `Masa Tenggang ${plan.name} · Sisa ${daysLeftGrace} hari`,
        };
      }

      const daysLeftPeriod = diffDaysCeil(sub.currentPeriodEnd, nowIso);
      const plan = getPlanDefinition(sub.planId);
      return {
        status: 'active',
        subscribedPlanId: sub.planId,
        effectivePlanId: sub.planId,
        effectivePlan: plan,
        daysLeftInTrial: 0,
        daysLeftInGrace: 0,
        daysLeftInPeriod: daysLeftPeriod,
        isTrialActive: false,
        isGraceActive: false,
        isExpiredFallback: false,
        statusLabel: `Aktif · Paket ${plan.name}`,
      };
    }

    const plan = getPlanDefinition(sub.planId);
    return {
      status: 'active',
      subscribedPlanId: sub.planId,
      effectivePlanId: sub.planId,
      effectivePlan: plan,
      daysLeftInTrial: 0,
      daysLeftInGrace: 0,
      daysLeftInPeriod: 30,
      isTrialActive: false,
      isGraceActive: false,
      isExpiredFallback: false,
      statusLabel: `Aktif · Paket ${plan.name}`,
    };
  }

  return {
    status: sub.status,
    subscribedPlanId: sub.planId,
    effectivePlanId: 'lite',
    effectivePlan: getPlanDefinition('lite'),
    daysLeftInTrial: 0,
    daysLeftInGrace: 0,
    daysLeftInPeriod: 0,
    isTrialActive: false,
    isGraceActive: false,
    isExpiredFallback: true,
    statusLabel:
      sub.status === 'canceled'
        ? 'Dibatalkan · Mode Lite (Gratis)'
        : 'Berakhir · Mode Lite (Gratis)',
  };
}

export function hasPlanFeature(
  sub: WorkspaceSubscription | undefined | null,
  feature: SubscriptionFeatureKey,
  nowIso?: string
): boolean {
  const evaluated = evaluateSubscriptionState(sub, nowIso);
  return evaluated.effectivePlan.features.includes(feature);
}

export function buildFeatureLockedMessage(
  feature: SubscriptionFeatureKey
): string {
  const minPlan = getMinimumPlanForFeature(feature);
  return `Fitur ${FEATURE_LABELS[feature]} tersedia mulai paket ${minPlan.name} (Rp ${minPlan.monthlyPrice.toLocaleString('id-ID')}/bln). Upgrade paket Anda di menu Langganan & Paket.`;
}

export interface QuotaCheckResult {
  allowed: boolean;
  limit: number | null;
  current: number;
  projected: number;
  remaining: number | null;
  usagePct: number;
  message?: string;
}

export function checkQuotaAllowance(
  sub: WorkspaceSubscription | undefined | null,
  quotaKey: SubscriptionQuotaKey,
  currentCount: number,
  addCount = 1,
  nowIso?: string
): QuotaCheckResult {
  const evaluated = evaluateSubscriptionState(sub, nowIso);
  const limit = evaluated.effectivePlan.limits[quotaKey];
  const safeCurrent = Math.max(0, Math.floor(currentCount));
  const projected = safeCurrent + Math.max(0, Math.floor(addCount));

  if (limit === null) {
    return {
      allowed: true,
      limit: null,
      current: safeCurrent,
      projected,
      remaining: null,
      usagePct: 0,
    };
  }

  const remaining = Math.max(0, limit - safeCurrent);
  const usagePct =
    limit === 0
      ? safeCurrent > 0
        ? 100
        : 0
      : Math.min(100, Math.round((safeCurrent / limit) * 100));

  if (projected > limit) {
    const label = QUOTA_LABELS[quotaKey];
    const message =
      limit === 0
        ? `${label} tidak tersedia pada paket ${evaluated.effectivePlan.name}. Upgrade ke paket Starter atau lebih tinggi di menu Langganan & Paket.`
        : `Kuota ${label} pada paket ${evaluated.effectivePlan.name} sudah penuh (${safeCurrent}/${limit}). Upgrade paket Anda di menu Langganan & Paket.`;
    return {
      allowed: false,
      limit,
      current: safeCurrent,
      projected,
      remaining,
      usagePct: 100,
      message,
    };
  }

  return {
    allowed: true,
    limit,
    current: safeCurrent,
    projected,
    remaining,
    usagePct,
  };
}

export function calculateInvoiceAmount(
  planId: SubscriptionPlanId,
  billingCycle: BillingCycle
): {
  amount: number;
  monthlyEquivalent: number;
  annualSavings: number;
  periodDays: number;
} {
  const plan = getPlanDefinition(planId);
  if (plan.id === 'lite') {
    return {
      amount: 0,
      monthlyEquivalent: 0,
      annualSavings: 0,
      periodDays: 0,
    };
  }
  if (billingCycle === 'annual') {
    const fullYear = plan.monthlyPrice * 12;
    return {
      amount: plan.annualTotalPrice,
      monthlyEquivalent: plan.annualMonthlyPrice,
      annualSavings: Math.max(0, fullYear - plan.annualTotalPrice),
      periodDays: 365,
    };
  }
  return {
    amount: plan.monthlyPrice,
    monthlyEquivalent: plan.monthlyPrice,
    annualSavings: 0,
    periodDays: 30,
  };
}
