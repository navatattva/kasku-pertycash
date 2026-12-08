import crypto from 'node:crypto';
import type {
  AppStateSnapshot,
  BillingCycle,
  ImpersonationSessionInfo,
  IndustryPresetId,
  PermissionKey,
  PlatformAuditActionType,
  PlatformAuditLogEntry,
  PlatformOverviewResponse,
  PlatformTenantSummary,
  SubscriptionPlanId,
  SubscriptionStatus,
  SubscriptionUsageSummary,
  TenantStatus,
} from '../../src/types/pettycash.ts';
import {
  isValidEmailFormat,
  isValidIndustryPresetId,
  normalizeEmailAddress,
  resolveBusinessProfile,
} from '../../src/utils/pettycashLogic.ts';
import { getIndustryPreset } from '../../src/utils/logic/industryPresets.ts';
import {
  addDaysIso,
  createDefaultTrialSubscription,
  evaluateSubscriptionState,
  getPlanDefinition,
  isValidBillingCycle,
  isValidPlanId,
  resolveSubscription,
} from '../../src/utils/subscriptionPlans.ts';
import { verifyActivityLogsIntegrity } from '../activityLogUtils.ts';
import {
  type PlatformTenantRecord,
  type TenantWorkspaceData,
  getSnapshot,
  memoryDb,
  toPublicAuthUser,
  writeDbAtomically,
} from '../db.ts';
import { createSeedDatabase } from '../seed.ts';

export interface PlatformActor {
  id: string;
  name: string;
  email: string;
}

export interface ImpersonationSessionHolder {
  impersonatingTenantId?: string;
  impersonatedAt?: string;
  impersonationExpiresAt?: string;
  impersonationReason?: string;
}

export const PRIMARY_TENANT_ID = 'tenant-primary';
export const DEFAULT_IMPERSONATION_TTL_MINUTES = 60;
export const MAX_IMPERSONATION_TTL_MINUTES = 120;

const VALID_TENANT_STATUSES: ReadonlySet<TenantStatus> = new Set([
  'active',
  'suspended',
  'archived',
]);

const VALID_SUBSCRIPTION_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  'trialing',
  'active',
  'grace',
  'expired',
  'canceled',
]);

/**
 * Strict view-only permission list enforced during Super Admin impersonation.
 * Every mutating permission (*:create, *:decide, *:edit, *:manage, *:topup, etc.) is excluded.
 */
export const IMPERSONATION_READ_ONLY_PERMISSIONS: readonly PermissionKey[] = [
  'dashboard:view',
  'approvals:view',
  'down_payments:view',
  'departments:view',
  'closing:view',
  'reports:view',
  'reports:export',
  'activity_log:view',
  'activity_log:export',
  'master:view',
  'modules:view',
  'wiki:view',
  'rbac:view',
];

function sanitizeTenantSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `tenant-${crypto.randomBytes(3).toString('hex')}`;
}

function generateTenantCode(existingCodes: Set<string>, indexHint: number): string {
  let counter = Math.max(1, indexHint);
  while (counter < 10_000) {
    const candidate = `TNT-${String(counter).padStart(3, '0')}`;
    if (!existingCodes.has(candidate)) return candidate;
    counter += 1;
  }
  return `TNT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function ensureTenantRegistry(): PlatformTenantRecord[] {
  if (!Array.isArray(memoryDb.tenants)) {
    memoryDb.tenants = [];
  }
  if (!Array.isArray(memoryDb.platformAuditLogs)) {
    memoryDb.platformAuditLogs = [];
  }

  const profile = resolveBusinessProfile(memoryDb.businessProfile);
  const firstAdmin =
    memoryDb.authUsers.find((u) => u.active && u.roleId === 'role-director') ??
    memoryDb.authUsers[0];
  const nowIso = new Date().toISOString();

  let primary = memoryDb.tenants.find(
    (t) => t.id === PRIMARY_TENANT_ID || t.isPrimary
  );

  if (!primary) {
    primary = {
      id: PRIMARY_TENANT_ID,
      code: 'TNT-001',
      slug: sanitizeTenantSlug(profile.companyName),
      name: profile.companyName,
      status: 'active',
      isPrimary: true,
      ownerName: firstAdmin?.name ?? 'Admin Utama',
      ownerEmail: firstAdmin?.email ?? '-',
      createdAt: firstAdmin?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    memoryDb.tenants = [primary, ...memoryDb.tenants];
  } else {
    // Keep primary tenant display metadata synced with live workspace profile
    primary.name = profile.companyName;
    if (firstAdmin) {
      if (!primary.ownerName || primary.ownerName === 'Admin Utama') {
        primary.ownerName = firstAdmin.name;
      }
      if (!primary.ownerEmail || primary.ownerEmail === '-') {
        primary.ownerEmail = firstAdmin.email;
      }
    }
  }

  return memoryDb.tenants;
}

export function appendPlatformAuditLog(params: {
  actionType: PlatformAuditActionType;
  tenant: Pick<PlatformTenantRecord, 'id' | 'code' | 'name'>;
  actor: PlatformActor;
  summary: string;
  reason?: string;
  metadata?: Record<string, string | number | boolean>;
  timestamp?: string;
}): PlatformAuditLogEntry {
  ensureTenantRegistry();
  const entry: PlatformAuditLogEntry = {
    id: `plat-${crypto.randomUUID().slice(0, 10)}`,
    timestamp: params.timestamp ?? new Date().toISOString(),
    actionType: params.actionType,
    tenantId: params.tenant.id,
    tenantCode: params.tenant.code,
    tenantName: params.tenant.name,
    actorUserId: params.actor.id,
    actorName: params.actor.name,
    actorEmail: params.actor.email,
    summary: params.summary,
    ...(params.reason ? { reason: params.reason } : {}),
    ...(params.metadata ? { metadata: params.metadata } : {}),
  };
  memoryDb.platformAuditLogs = [
    entry,
    ...(memoryDb.platformAuditLogs ?? []),
  ].slice(0, 500);
  return entry;
}

function getWorkspaceSource(tenant: PlatformTenantRecord): TenantWorkspaceData {
  if (tenant.isPrimary || tenant.id === PRIMARY_TENANT_ID || !tenant.workspaceData) {
    return {
      businessProfile: resolveBusinessProfile(memoryDb.businessProfile),
      subscription: resolveSubscription(memoryDb.subscription),
      departments: memoryDb.departments,
      employees: memoryDb.employees,
      categories: memoryDb.categories,
      vehicles: memoryDb.vehicles,
      vendors: Array.isArray(memoryDb.vendors) ? memoryDb.vendors : [],
      requests: memoryDb.requests,
      recurringExpenses: Array.isArray(memoryDb.recurringExpenses)
        ? memoryDb.recurringExpenses
        : [],
      topUps: memoryDb.topUps,
      opnames: memoryDb.opnames,
      downPayments: memoryDb.downPayments,
      dailyClosings: memoryDb.dailyClosings,
      closedPeriods: memoryDb.closedPeriods,
      taxModule: memoryDb.taxModule,
      forecastModule: memoryDb.forecastModule,
      fraudGuard: memoryDb.fraudGuard,
      whatsappModule: memoryDb.whatsappModule,
      whatsappLogs: memoryDb.whatsappLogs,
      activityLogs: memoryDb.activityLogs,
      rbacRoles: memoryDb.rbacRoles,
      authUsers: memoryDb.authUsers,
      securityPolicy: memoryDb.securityPolicy,
    };
  }
  return tenant.workspaceData;
}

function computeTenantUsage(
  ws: TenantWorkspaceData,
  nowIso: string
): SubscriptionUsageSummary {
  const monthKey = nowIso.slice(0, 7);
  return {
    activeUsers: ws.authUsers.filter((u) => u.active).length,
    activeDepartments: ws.departments.filter((d) => d.active !== false).length,
    monthlyRequests: ws.requests.filter((r) =>
      String(r.createdAt || '').startsWith(monthKey)
    ).length,
    activeVendors: ws.vendors.filter((v) => v.active).length,
    activeRecurringTemplates: ws.recurringExpenses.filter((t) => t.active).length,
    monthKey,
  };
}

function computeTotalCashBalance(ws: TenantWorkspaceData): number {
  return ws.departments
    .filter((d) => d.active !== false)
    .reduce((sum, d) => sum + (Number(d.balance) || 0), 0);
}

export function buildTenantSummary(
  tenant: PlatformTenantRecord,
  nowIso: string = new Date().toISOString()
): PlatformTenantSummary {
  const ws = getWorkspaceSource(tenant);
  const profile = resolveBusinessProfile(ws.businessProfile);
  const sub = resolveSubscription(ws.subscription, nowIso);
  const evalSub = evaluateSubscriptionState(sub, nowIso);
  const usage = computeTenantUsage(ws, nowIso);
  const pendingRequests = ws.requests.filter(
    (r) => r.status === 'pending_director'
  ).length;
  const activeKasbonCount = ws.downPayments.filter(
    (dp) => dp.status === 'pending_director' || dp.status === 'open'
  ).length;
  const totalMonthlyBudget = ws.departments
    .filter((d) => d.active !== false)
    .reduce((sum, d) => sum + (Number(d.monthlyBudget) || 0), 0);
  const lastActivityAt =
    ws.activityLogs[0]?.timestamp ??
    ws.requests[0]?.createdAt ??
    tenant.updatedAt;

  return {
    id: tenant.id,
    code: tenant.code,
    slug: tenant.slug,
    name: tenant.isPrimary ? profile.companyName : tenant.name,
    industryPreset: profile.industryPreset,
    status: tenant.status,
    suspendedReason: tenant.suspendedReason,
    isPrimary: tenant.isPrimary,
    ownerName: tenant.ownerName,
    ownerEmail: tenant.ownerEmail,
    city: tenant.city,
    notes: tenant.notes,
    planId: sub.planId,
    effectivePlanId: evalSub.effectivePlanId,
    subscriptionStatus: evalSub.status,
    billingCycle: sub.billingCycle,
    trialEndsAt: sub.trialEndsAt,
    activeUsers: usage.activeUsers,
    activeDepartments: usage.activeDepartments,
    totalRequests: ws.requests.length,
    monthlyRequests: usage.monthlyRequests,
    pendingRequests,
    totalCashBalance: computeTotalCashBalance(ws),
    totalMonthlyBudget,
    activeKasbonCount,
    lastActivityAt,
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
  };
}

export function getActiveImpersonationInfo(
  session: ImpersonationSessionHolder,
  actor: PlatformActor,
  nowMs: number = Date.now()
): ImpersonationSessionInfo | null {
  if (!session.impersonatingTenantId) return null;

  if (
    session.impersonationExpiresAt &&
    new Date(session.impersonationExpiresAt).getTime() <= nowMs
  ) {
    const expiredTenantId = session.impersonatingTenantId;
    const tenants = ensureTenantRegistry();
    const target = tenants.find((t) => t.id === expiredTenantId);
    session.impersonatingTenantId = undefined;
    session.impersonatedAt = undefined;
    session.impersonationExpiresAt = undefined;
    session.impersonationReason = undefined;
    if (target) {
      appendPlatformAuditLog({
        actionType: 'impersonation_stopped',
        tenant: target,
        actor,
        summary: `Sesi impersonate read-only pada ${target.name} berakhir otomatis (TTL habis).`,
        reason: 'TTL impersonasi kedaluwarsa',
        timestamp: new Date(nowMs).toISOString(),
      });
    }
    writeDbAtomically(memoryDb);
    return null;
  }

  const tenants = ensureTenantRegistry();
  const target = tenants.find((t) => t.id === session.impersonatingTenantId);
  if (!target) {
    session.impersonatingTenantId = undefined;
    session.impersonatedAt = undefined;
    session.impersonationExpiresAt = undefined;
    session.impersonationReason = undefined;
    writeDbAtomically(memoryDb);
    return null;
  }

  return {
    active: true,
    readOnly: true,
    tenantId: target.id,
    tenantCode: target.code,
    tenantName: target.name,
    tenantSlug: target.slug,
    tenantStatus: target.status,
    startedAt: session.impersonatedAt ?? new Date(nowMs).toISOString(),
    expiresAt:
      session.impersonationExpiresAt ??
      new Date(nowMs + DEFAULT_IMPERSONATION_TTL_MINUTES * 60_000).toISOString(),
    reason: session.impersonationReason,
    actorUserId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
  };
}

export function getPlatformOverview(
  session: ImpersonationSessionHolder,
  actor: PlatformActor
): PlatformOverviewResponse {
  const nowIso = new Date().toISOString();
  const tenants = ensureTenantRegistry();
  const summaries = tenants.map((t) => buildTenantSummary(t, nowIso));

  const estimatedMrr = summaries.reduce((sum, t) => {
    if (t.status !== 'active' || t.subscriptionStatus !== 'active') return sum;
    const def = getPlanDefinition(t.planId);
    const monthlyEquivalent =
      t.billingCycle === 'annual' ? def.annualMonthlyPrice : def.monthlyPrice;
    return sum + monthlyEquivalent;
  }, 0);

  return {
    kpis: {
      totalTenants: summaries.length,
      activeTenants: summaries.filter((t) => t.status === 'active').length,
      suspendedTenants: summaries.filter((t) => t.status === 'suspended').length,
      trialingTenants: summaries.filter(
        (t) => t.status === 'active' && t.subscriptionStatus === 'trialing'
      ).length,
      paidTenants: summaries.filter(
        (t) =>
          t.status === 'active' &&
          t.subscriptionStatus === 'active' &&
          t.planId !== 'lite'
      ).length,
      totalUsersAcrossTenants: summaries.reduce((s, t) => s + t.activeUsers, 0),
      totalMonthlyRequests: summaries.reduce((s, t) => s + t.monthlyRequests, 0),
      totalManagedBalance: summaries.reduce((s, t) => s + t.totalCashBalance, 0),
      estimatedMrr,
    },
    tenants: summaries,
    auditLogs: (memoryDb.platformAuditLogs ?? []).slice(0, 200),
    impersonation: getActiveImpersonationInfo(session, actor),
    serverTime: nowIso,
  };
}

function buildIsolatedTenantWorkspace(params: {
  companyName: string;
  industryPreset: IndustryPresetId;
  planId: SubscriptionPlanId;
  billingCycle: BillingCycle;
  subscriptionStatus: SubscriptionStatus;
  trialDays: number;
  seedSampleData: boolean;
  nowIso: string;
}): TenantWorkspaceData {
  const baseSeed = createSeedDatabase();
  const preset = getIndustryPreset(params.industryPreset);

  const businessProfile = {
    companyName: params.companyName,
    industryPreset: preset.id,
    unitLabel: preset.unitLabel,
    assetTrackingEnabled: preset.assetTrackingEnabled,
    assetLabel: preset.assetLabel,
    assetCodeLabel: preset.assetCodeLabel,
    updatedAt: params.nowIso,
  };

  const trialSub = createDefaultTrialSubscription(params.nowIso);
  const trialEndsAt = addDaysIso(params.nowIso, params.trialDays);
  const subscription = {
    ...trialSub,
    planId: params.planId,
    billingCycle: params.billingCycle,
    status: params.subscriptionStatus,
    trialStartedAt: params.nowIso,
    trialEndsAt,
    trialDays: params.trialDays,
    ...(params.subscriptionStatus === 'active'
      ? {
          currentPeriodStart: params.nowIso,
          currentPeriodEnd: addDaysIso(
            params.nowIso,
            params.billingCycle === 'annual' ? 365 : 30
          ),
        }
      : {}),
    invoices: [],
    updatedAt: params.nowIso,
  };

  if (!params.seedSampleData) {
    const cleanDepts = preset.starterDepartments.map((d, idx) => ({
      id: `dept-${idx + 1}`,
      code: d.code,
      name: d.name,
      picName: d.picName,
      monthlyBudget: d.monthlyBudget,
      balance: Math.round(d.monthlyBudget * 0.5),
      lowBalanceThreshold: d.lowBalanceThreshold,
      active: true,
      updatedAt: params.nowIso,
    }));
    const cleanCats = preset.starterCategories.map((c, idx) => ({
      id: `cat-${idx + 1}`,
      code: c.code,
      name: c.name,
      requiresVehicle: false,
      coaCode: `6-10-${c.code.toUpperCase()}`,
      coaName: `Beban ${c.name}`,
      active: true,
      updatedAt: params.nowIso,
    }));
    return {
      businessProfile,
      subscription,
      departments: cleanDepts,
      employees: [],
      categories: cleanCats,
      vehicles: [],
      vendors: [],
      requests: [],
      recurringExpenses: [],
      topUps: [],
      opnames: [],
      downPayments: [],
      dailyClosings: [],
      closedPeriods: [],
      taxModule: { ...baseSeed.taxModule, updatedAt: params.nowIso },
      forecastModule: { ...baseSeed.forecastModule, updatedAt: params.nowIso },
      fraudGuard: { ...baseSeed.fraudGuard, updatedAt: params.nowIso },
      whatsappModule: { ...baseSeed.whatsappModule, updatedAt: params.nowIso },
      whatsappLogs: [],
      activityLogs: [],
      rbacRoles: baseSeed.rbacRoles,
      authUsers: [],
      securityPolicy: baseSeed.securityPolicy,
    };
  }

  return {
    businessProfile,
    subscription,
    departments: baseSeed.departments,
    employees: baseSeed.employees,
    categories: baseSeed.categories,
    vehicles: baseSeed.vehicles,
    vendors: baseSeed.vendors,
    requests: baseSeed.requests,
    recurringExpenses: baseSeed.recurringExpenses,
    topUps: baseSeed.topUps,
    opnames: baseSeed.opnames,
    downPayments: baseSeed.downPayments,
    dailyClosings: baseSeed.dailyClosings,
    closedPeriods: baseSeed.closedPeriods,
    taxModule: baseSeed.taxModule,
    forecastModule: baseSeed.forecastModule,
    fraudGuard: baseSeed.fraudGuard,
    whatsappModule: baseSeed.whatsappModule,
    whatsappLogs: baseSeed.whatsappLogs,
    activityLogs: baseSeed.activityLogs,
    rbacRoles: baseSeed.rbacRoles,
    authUsers: [],
    securityPolicy: baseSeed.securityPolicy,
  };
}

export function createTenantWorkspace(
  params: {
    name: string;
    slug?: string;
    industryPreset?: string;
    ownerName: string;
    ownerEmail: string;
    city?: string;
    notes?: string;
    planId?: string;
    billingCycle?: string;
    subscriptionStatus?: string;
    trialDays?: number;
    seedSampleData?: boolean;
  },
  actor: PlatformActor
): { ok: boolean; status?: number; error?: string; tenant?: PlatformTenantSummary } {
  const tenants = ensureTenantRegistry();

  const name = String(params.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      status: 400,
      error: 'Nama tenant / perusahaan wajib diisi (2–80 karakter).',
    };
  }

  const ownerName = String(params.ownerName ?? '').trim();
  if (ownerName.length < 2 || ownerName.length > 80) {
    return {
      ok: false,
      status: 400,
      error: 'Nama PIC / owner tenant wajib diisi (2–80 karakter).',
    };
  }

  const ownerEmail = normalizeEmailAddress(String(params.ownerEmail ?? ''));
  if (!isValidEmailFormat(ownerEmail)) {
    return {
      ok: false,
      status: 400,
      error: 'Format email PIC / owner tenant tidak valid.',
    };
  }

  const industryPreset: IndustryPresetId = isValidIndustryPresetId(
    params.industryPreset
  )
    ? params.industryPreset
    : 'general';

  const planId: SubscriptionPlanId =
    typeof params.planId === 'string' && isValidPlanId(params.planId)
      ? params.planId
      : 'pro';

  const billingCycle: BillingCycle =
    typeof params.billingCycle === 'string' &&
    isValidBillingCycle(params.billingCycle)
      ? params.billingCycle
      : 'monthly';

  const subscriptionStatus: SubscriptionStatus =
    typeof params.subscriptionStatus === 'string' &&
    VALID_SUBSCRIPTION_STATUSES.has(
      params.subscriptionStatus as SubscriptionStatus
    )
      ? (params.subscriptionStatus as SubscriptionStatus)
      : 'trialing';

  const rawTrialDays = Number(params.trialDays ?? 14);
  const trialDays = Number.isFinite(rawTrialDays)
    ? Math.min(90, Math.max(1, Math.round(rawTrialDays)))
    : 14;

  const baseSlug = sanitizeTenantSlug(params.slug?.trim() || name);
  const existingSlugs = new Set(tenants.map((t) => t.slug.toLowerCase()));
  let slug = baseSlug;
  let suffix = 2;
  while (existingSlugs.has(slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const existingCodes = new Set(tenants.map((t) => t.code));
  const code = generateTenantCode(existingCodes, tenants.length + 1);
  const nowIso = new Date().toISOString();

  const workspaceData = buildIsolatedTenantWorkspace({
    companyName: name,
    industryPreset,
    planId,
    billingCycle,
    subscriptionStatus,
    trialDays,
    seedSampleData: Boolean(params.seedSampleData),
    nowIso,
  });

  const record: PlatformTenantRecord = {
    id: `tnt-${crypto.randomUUID().slice(0, 8)}`,
    code,
    slug,
    name,
    status: 'active',
    isPrimary: false,
    ownerName,
    ownerEmail,
    city: params.city ? String(params.city).trim().slice(0, 60) : undefined,
    notes: params.notes ? String(params.notes).trim().slice(0, 300) : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
    workspaceData,
  };

  memoryDb.tenants = [...tenants, record];

  appendPlatformAuditLog({
    actionType: 'tenant_created',
    tenant: record,
    actor,
    summary: `Tenant baru ${record.code} (${record.name}) dibuat dengan paket ${planId.toUpperCase()} (${subscriptionStatus}).`,
    metadata: {
      industryPreset,
      planId,
      billingCycle,
      subscriptionStatus,
      trialDays,
      seedSampleData: Boolean(params.seedSampleData),
    },
    timestamp: nowIso,
  });

  writeDbAtomically(memoryDb);
  return { ok: true, tenant: buildTenantSummary(record, nowIso) };
}

export function updateTenantControl(
  tenantId: string,
  patch: {
    name?: string;
    ownerName?: string;
    ownerEmail?: string;
    city?: string;
    notes?: string;
    status?: string;
    suspendedReason?: string;
    planId?: string;
    billingCycle?: string;
    subscriptionStatus?: string;
    extendTrialDays?: number;
    reason?: string;
  },
  actor: PlatformActor
): { ok: boolean; status?: number; error?: string; tenant?: PlatformTenantSummary } {
  const tenants = ensureTenantRegistry();
  const target = tenants.find((t) => t.id === tenantId);
  if (!target) {
    return { ok: false, status: 404, error: 'Tenant tidak ditemukan.' };
  }

  const nowIso = new Date().toISOString();
  const reason =
    typeof patch.reason === 'string' && patch.reason.trim()
      ? patch.reason.trim().slice(0, 240)
      : undefined;
  const changes: string[] = [];
  let primaryAction: PlatformAuditActionType = 'tenant_updated';

  if (typeof patch.name === 'string') {
    const trimmed = patch.name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      return {
        ok: false,
        status: 400,
        error: 'Nama tenant harus 2–80 karakter.',
      };
    }
    if (trimmed !== target.name) {
      target.name = trimmed;
      if (target.isPrimary) {
        memoryDb.businessProfile = {
          ...resolveBusinessProfile(memoryDb.businessProfile),
          companyName: trimmed,
          updatedAt: nowIso,
        };
      } else if (target.workspaceData) {
        target.workspaceData.businessProfile = {
          ...resolveBusinessProfile(target.workspaceData.businessProfile),
          companyName: trimmed,
          updatedAt: nowIso,
        };
      }
      changes.push(`nama → ${trimmed}`);
    }
  }

  if (typeof patch.ownerName === 'string' && patch.ownerName.trim()) {
    const trimmed = patch.ownerName.trim().slice(0, 80);
    if (trimmed !== target.ownerName) {
      target.ownerName = trimmed;
      changes.push(`owner → ${trimmed}`);
    }
  }

  if (typeof patch.ownerEmail === 'string' && patch.ownerEmail.trim()) {
    const normalized = normalizeEmailAddress(patch.ownerEmail);
    if (!isValidEmailFormat(normalized)) {
      return { ok: false, status: 400, error: 'Format email PIC tidak valid.' };
    }
    if (normalized !== target.ownerEmail) {
      target.ownerEmail = normalized;
      changes.push(`email → ${normalized}`);
    }
  }

  if (typeof patch.city === 'string') {
    target.city = patch.city.trim().slice(0, 60) || undefined;
  }

  if (typeof patch.notes === 'string') {
    target.notes = patch.notes.trim().slice(0, 300) || undefined;
  }

  if (typeof patch.status === 'string') {
    if (!VALID_TENANT_STATUSES.has(patch.status as TenantStatus)) {
      return {
        ok: false,
        status: 400,
        error: 'Status tenant tidak valid (active, suspended, atau archived).',
      };
    }
    const nextStatus = patch.status as TenantStatus;
    if (target.isPrimary && nextStatus !== 'active') {
      return {
        ok: false,
        status: 400,
        error:
          'Tenant utama (platform host) tidak dapat di-suspend atau diarsipkan agar akses Super Admin tetap aman.',
      };
    }
    if (nextStatus !== target.status) {
      if (nextStatus === 'suspended') {
        const suspReason = String(patch.suspendedReason ?? reason ?? '').trim();
        if (suspReason.length < 3) {
          return {
            ok: false,
            status: 400,
            error: 'Alasan suspend tenant wajib diisi minimal 3 karakter.',
          };
        }
        target.suspendedReason = suspReason.slice(0, 240);
        primaryAction = 'tenant_suspended';
        changes.push(`status → suspended (${target.suspendedReason})`);
      } else if (nextStatus === 'active') {
        target.suspendedReason = undefined;
        primaryAction = 'tenant_reactivated';
        changes.push('status → active');
      } else {
        primaryAction = 'tenant_archived';
        changes.push('status → archived');
      }
      target.status = nextStatus;
    }
  }

  const targetSub = target.isPrimary
    ? resolveSubscription(memoryDb.subscription, nowIso)
    : resolveSubscription(target.workspaceData?.subscription, nowIso);
  let subChanged = false;

  if (typeof patch.planId === 'string') {
    if (!isValidPlanId(patch.planId)) {
      return { ok: false, status: 400, error: 'Paket langganan tidak valid.' };
    }
    if (patch.planId !== targetSub.planId) {
      targetSub.planId = patch.planId;
      subChanged = true;
      primaryAction = 'tenant_plan_overridden';
      changes.push(`paket → ${patch.planId.toUpperCase()}`);
    }
  }

  if (typeof patch.billingCycle === 'string') {
    if (!isValidBillingCycle(patch.billingCycle)) {
      return { ok: false, status: 400, error: 'Siklus tagihan tidak valid.' };
    }
    if (patch.billingCycle !== targetSub.billingCycle) {
      targetSub.billingCycle = patch.billingCycle;
      subChanged = true;
      changes.push(`siklus → ${patch.billingCycle}`);
    }
  }

  if (typeof patch.subscriptionStatus === 'string') {
    if (
      !VALID_SUBSCRIPTION_STATUSES.has(
        patch.subscriptionStatus as SubscriptionStatus
      )
    ) {
      return { ok: false, status: 400, error: 'Status langganan tidak valid.' };
    }
    if (patch.subscriptionStatus !== targetSub.status) {
      targetSub.status = patch.subscriptionStatus as SubscriptionStatus;
      if (targetSub.status === 'active') {
        targetSub.currentPeriodStart = nowIso;
        targetSub.currentPeriodEnd = addDaysIso(
          nowIso,
          targetSub.billingCycle === 'annual' ? 365 : 30
        );
      }
      subChanged = true;
      primaryAction = 'tenant_plan_overridden';
      changes.push(`langganan → ${targetSub.status}`);
    }
  }

  if (patch.extendTrialDays !== undefined) {
    const days = Number(patch.extendTrialDays);
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      return {
        ok: false,
        status: 400,
        error: 'Perpanjangan trial harus antara 1 sampai 90 hari.',
      };
    }
    const baseMs = Math.max(
      Date.now(),
      new Date(targetSub.trialEndsAt || nowIso).getTime()
    );
    targetSub.trialEndsAt = addDaysIso(new Date(baseMs).toISOString(), Math.round(days));
    targetSub.trialDays = (targetSub.trialDays || 14) + Math.round(days);
    targetSub.status = 'trialing';
    subChanged = true;
    primaryAction = 'tenant_trial_extended';
    changes.push(`trial +${Math.round(days)} hari`);
  }

  if (subChanged) {
    targetSub.updatedAt = nowIso;
    if (target.isPrimary) {
      memoryDb.subscription = targetSub;
    } else if (target.workspaceData) {
      target.workspaceData.subscription = targetSub;
    }
  }

  target.updatedAt = nowIso;

  appendPlatformAuditLog({
    actionType: primaryAction,
    tenant: target,
    actor,
    summary:
      changes.length > 0
        ? `Pembaruan tenant ${target.code} (${target.name}): ${changes.join(', ')}.`
        : `Metadata tenant ${target.code} (${target.name}) diperbarui.`,
    reason: reason ?? target.suspendedReason,
    timestamp: nowIso,
  });

  writeDbAtomically(memoryDb);
  return { ok: true, tenant: buildTenantSummary(target, nowIso) };
}

export function startTenantImpersonation(params: {
  session: ImpersonationSessionHolder;
  actor: PlatformActor;
  tenantId: string;
  reason?: string;
  ttlMinutes?: number;
}): {
  ok: boolean;
  status?: number;
  error?: string;
  impersonation?: ImpersonationSessionInfo;
  snapshot?: AppStateSnapshot;
  permissions?: PermissionKey[];
} {
  const tenants = ensureTenantRegistry();
  const target = tenants.find((t) => t.id === params.tenantId);
  if (!target) {
    return { ok: false, status: 404, error: 'Tenant target tidak ditemukan.' };
  }

  const reason = String(params.reason ?? '').trim();
  if (reason.length < 3) {
    return {
      ok: false,
      status: 400,
      error:
        'Alasan impersonate (read-only) wajib diisi minimal 3 karakter untuk kebutuhan audit.',
    };
  }

  const rawTtl = Number(params.ttlMinutes ?? DEFAULT_IMPERSONATION_TTL_MINUTES);
  const ttlMinutes = Number.isFinite(rawTtl)
    ? Math.min(MAX_IMPERSONATION_TTL_MINUTES, Math.max(5, Math.round(rawTtl)))
    : DEFAULT_IMPERSONATION_TTL_MINUTES;

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + ttlMinutes * 60_000).toISOString();

  params.session.impersonatingTenantId = target.id;
  params.session.impersonatedAt = nowIso;
  params.session.impersonationExpiresAt = expiresAtIso;
  params.session.impersonationReason = reason.slice(0, 240);

  const info: ImpersonationSessionInfo = {
    active: true,
    readOnly: true,
    tenantId: target.id,
    tenantCode: target.code,
    tenantName: target.name,
    tenantSlug: target.slug,
    tenantStatus: target.status,
    startedAt: nowIso,
    expiresAt: expiresAtIso,
    reason: params.session.impersonationReason,
    actorUserId: params.actor.id,
    actorName: params.actor.name,
    actorEmail: params.actor.email,
  };

  appendPlatformAuditLog({
    actionType: 'impersonation_started',
    tenant: target,
    actor: params.actor,
    summary: `Memulai impersonate READ-ONLY pada ${target.code} (${target.name}) selama ${ttlMinutes} menit.`,
    reason: info.reason,
    metadata: { ttlMinutes, readOnly: true },
    timestamp: nowIso,
  });

  writeDbAtomically(memoryDb);

  const snapshot = getSnapshotForTenant(target.id, IMPERSONATION_READ_ONLY_PERMISSIONS, info);
  return {
    ok: true,
    impersonation: info,
    snapshot,
    permissions: [...IMPERSONATION_READ_ONLY_PERMISSIONS],
  };
}

export function stopTenantImpersonation(params: {
  session: ImpersonationSessionHolder;
  actor: PlatformActor;
  reason?: string;
}): { ok: boolean; stoppedTenantId?: string } {
  const activeTenantId = params.session.impersonatingTenantId;
  params.session.impersonatingTenantId = undefined;
  params.session.impersonatedAt = undefined;
  params.session.impersonationExpiresAt = undefined;
  params.session.impersonationReason = undefined;

  if (activeTenantId) {
    const tenants = ensureTenantRegistry();
    const target = tenants.find((t) => t.id === activeTenantId);
    if (target) {
      appendPlatformAuditLog({
        actionType: 'impersonation_stopped',
        tenant: target,
        actor: params.actor,
        summary: `Keluar dari mode impersonate READ-ONLY pada ${target.code} (${target.name}).`,
        reason: params.reason?.trim() || 'Dihentikan manual oleh Super Admin',
      });
    }
    writeDbAtomically(memoryDb);
  }

  return { ok: true, stoppedTenantId: activeTenantId };
}

export function recordBlockedImpersonationWrite(params: {
  impersonation: ImpersonationSessionInfo;
  actor: PlatformActor;
  method: string;
  path: string;
}): void {
  appendPlatformAuditLog({
    actionType: 'impersonation_write_blocked',
    tenant: {
      id: params.impersonation.tenantId,
      code: params.impersonation.tenantCode,
      name: params.impersonation.tenantName,
    },
    actor: params.actor,
    summary: `Aksi tulis ${params.method} ${params.path} diblokir otomatis oleh guard READ-ONLY impersonate.`,
    metadata: {
      method: params.method,
      path: params.path,
    },
  });
  writeDbAtomically(memoryDb);
}

export function getSnapshotForTenant(
  tenantId: string,
  viewerPermissions: readonly PermissionKey[],
  impersonation: ImpersonationSessionInfo | null
): AppStateSnapshot {
  const tenants = ensureTenantRegistry();
  const target = tenants.find((t) => t.id === tenantId);

  if (!target || target.isPrimary || target.id === PRIMARY_TENANT_ID || !target.workspaceData) {
    const primary = tenants.find((t) => t.isPrimary || t.id === PRIMARY_TENANT_ID);
    const snap = getSnapshot(viewerPermissions);
    return {
      ...snap,
      impersonation,
      activeTenant: primary
        ? {
            id: primary.id,
            code: primary.code,
            name: primary.name,
            slug: primary.slug,
            status: primary.status,
            isPrimary: true,
          }
        : undefined,
    };
  }

  const ws = target.workspaceData;
  const nowIso = new Date().toISOString();

  return {
    businessProfile: resolveBusinessProfile(ws.businessProfile),
    subscription: resolveSubscription(ws.subscription, nowIso),
    subscriptionUsage: computeTenantUsage(ws, nowIso),
    departments: ws.departments,
    employees: ws.employees,
    categories: ws.categories,
    vehicles: ws.vehicles,
    vendors: Array.isArray(ws.vendors) ? ws.vendors : [],
    requests: ws.requests,
    recurringExpenses: Array.isArray(ws.recurringExpenses)
      ? ws.recurringExpenses
      : [],
    topUps: ws.topUps,
    opnames: ws.opnames,
    downPayments: ws.downPayments,
    dailyClosings: ws.dailyClosings,
    closedPeriods: ws.closedPeriods,
    taxModule: ws.taxModule,
    forecastModule: ws.forecastModule,
    fraudGuard: ws.fraudGuard,
    whatsappModule: ws.whatsappModule,
    whatsappLogs: ws.whatsappLogs,
    activityLogs: ws.activityLogs,
    activityLogIntegrity: verifyActivityLogsIntegrity(ws.activityLogs),
    rbacRoles: ws.rbacRoles,
    authUsers: ws.authUsers.map((u) => toPublicAuthUser(u, ws.rbacRoles)),
    authSessions: [],
    securityPolicy: ws.securityPolicy,
    impersonation,
    activeTenant: {
      id: target.id,
      code: target.code,
      name: target.name,
      slug: target.slug,
      status: target.status,
      isPrimary: false,
    },
    serverTime: nowIso,
  };
}
