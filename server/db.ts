import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLogEntry,
  AppStateSnapshot,
  AuthSecurityPolicy,
  AuthSessionPublic,
  AuthUserPublic,
  BusinessProfileConfig,
  CashOpnameRecord,
  ClosedPeriodRecord,
  DailyClosingRecord,
  Department,
  DownPaymentRecord,
  ForecastModuleConfig,
  FraudGuardConfig,
  MasterCategory,
  MasterEmployee,
  MasterVehicle,
  MasterVendor,
  PermissionKey,
  PettyCashRequest,
  PlatformAuditLogEntry,
  RbacRole,
  RecurringExpenseTemplate,
  SubscriptionUsageSummary,
  TaxModuleConfig,
  TenantStatus,
  TopUpRecord,
  WhatsAppDispatchLog,
  WhatsAppModuleConfig,
  WorkspaceSubscription,
} from '../src/types/pettycash.ts';
import {
  hasPermission,
  isPeriodClosed,
  resolveBusinessProfile,
} from '../src/utils/pettycashLogic.ts';
import { resolveSubscription } from '../src/utils/subscriptionPlans.ts';
import { verifyActivityLogsIntegrity } from './activityLogUtils.ts';
import {
  checkPostgresHealth,
  closePostgresPool,
  flushPostgresWrites,
  getPostgresConnectionConfig,
  initPostgresDatabase,
  schedulePostgresPersist,
} from './postgresStore.ts';
import { createSeedDatabase, CURRENT_SCHEMA_VERSION } from './seed.ts';

export interface AuthUserRecord {
  id: string;
  email: string;
  name: string;
  roleId: string;
  passwordSalt: string;
  passwordHash: string;
  active: boolean;
  isPlatformSuperAdmin?: boolean;
  lastVisitedTab: string;
  failedLoginCount: number;
  lockedUntil?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  issuedAt: string;
  expiresAt: string;
  lastRefreshedAt?: string;
  refreshCount: number;
  revoked: boolean;
  revokedReason?: string;
  impersonatingTenantId?: string;
  impersonatedAt?: string;
  impersonationExpiresAt?: string;
  impersonationReason?: string;
}

export interface TenantWorkspaceData {
  businessProfile: BusinessProfileConfig;
  subscription: WorkspaceSubscription;
  departments: Department[];
  employees: MasterEmployee[];
  categories: MasterCategory[];
  vehicles: MasterVehicle[];
  vendors: MasterVendor[];
  requests: PettyCashRequest[];
  recurringExpenses: RecurringExpenseTemplate[];
  topUps: TopUpRecord[];
  opnames: CashOpnameRecord[];
  downPayments: DownPaymentRecord[];
  dailyClosings: DailyClosingRecord[];
  closedPeriods: ClosedPeriodRecord[];
  taxModule: TaxModuleConfig;
  forecastModule: ForecastModuleConfig;
  fraudGuard: FraudGuardConfig;
  whatsappModule: WhatsAppModuleConfig;
  whatsappLogs: WhatsAppDispatchLog[];
  activityLogs: ActivityLogEntry[];
  rbacRoles: RbacRole[];
  authUsers: AuthUserRecord[];
  securityPolicy: AuthSecurityPolicy;
}

export interface PlatformTenantRecord {
  id: string;
  code: string;
  slug: string;
  name: string;
  status: TenantStatus;
  suspendedReason?: string;
  isPrimary: boolean;
  ownerName: string;
  ownerEmail: string;
  city?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  workspaceData?: TenantWorkspaceData;
}

export interface PlatformAdminRecord {
  id: string;
  email: string;
  name: string;
  passwordSalt: string;
  passwordHash: string;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSessionRecord {
  id: string;
  adminId: string;
  adminEmail: string;
  adminName: string;
  source: 'database' | 'env';
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  revokedReason?: string;
  impersonatingTenantId?: string;
  impersonatedAt?: string;
  impersonationExpiresAt?: string;
  impersonationReason?: string;
}

export interface PersistedDatabase {
  schemaVersion: number;
  businessProfile: BusinessProfileConfig;
  subscription: WorkspaceSubscription;
  departments: Department[];
  employees: MasterEmployee[];
  categories: MasterCategory[];
  vehicles: MasterVehicle[];
  vendors: MasterVendor[];
  requests: PettyCashRequest[];
  recurringExpenses: RecurringExpenseTemplate[];
  topUps: TopUpRecord[];
  opnames: CashOpnameRecord[];
  downPayments: DownPaymentRecord[];
  dailyClosings: DailyClosingRecord[];
  closedPeriods: ClosedPeriodRecord[];
  taxModule: TaxModuleConfig;
  forecastModule: ForecastModuleConfig;
  fraudGuard: FraudGuardConfig;
  whatsappModule: WhatsAppModuleConfig;
  whatsappLogs: WhatsAppDispatchLog[];
  activityLogs: ActivityLogEntry[];
  rbacRoles: RbacRole[];
  authUsers: AuthUserRecord[];
  authSessions: AuthSessionRecord[];
  securityPolicy: AuthSecurityPolicy;
  tenants?: PlatformTenantRecord[];
  platformAuditLogs?: PlatformAuditLogEntry[];
  platformAdmins?: PlatformAdminRecord[];
  platformSessions?: PlatformSessionRecord[];
  sequenceCounter: number;
  opnameCounter: number;
  dpCounter: number;
  closingCounter: number;
}

export const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const DB_FILE = path.join(DATA_DIR, 'pettycash-db.json');

export function isPostgresStorageEnabled(): boolean {
  return getPostgresConnectionConfig().enabled;
}

export function writeDbAtomically(db: PersistedDatabase = memoryDb): void {
  if (isPostgresStorageEnabled()) {
    schedulePostgresPersist(db);
    return;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function readLocalFileDatabase(): PersistedDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedDatabase();
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(seed, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistedDatabase;
    if (
      parsed.schemaVersion !== CURRENT_SCHEMA_VERSION ||
      !Array.isArray(parsed.departments) ||
      !Array.isArray(parsed.employees) ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.vehicles) ||
      !Array.isArray(parsed.requests) ||
      !Array.isArray(parsed.opnames) ||
      !Array.isArray(parsed.downPayments) ||
      !Array.isArray(parsed.dailyClosings) ||
      !Array.isArray(parsed.closedPeriods) ||
      !parsed.taxModule ||
      typeof parsed.taxModule.enabled !== 'boolean' ||
      !parsed.forecastModule ||
      typeof parsed.forecastModule.enabled !== 'boolean' ||
      !parsed.fraudGuard ||
      typeof parsed.fraudGuard.enabled !== 'boolean' ||
      !parsed.whatsappModule ||
      typeof parsed.whatsappModule.enabled !== 'boolean' ||
      !Array.isArray(parsed.whatsappLogs) ||
      !Array.isArray(parsed.activityLogs) ||
      !Array.isArray(parsed.rbacRoles) ||
      !Array.isArray(parsed.authUsers) ||
      !Array.isArray(parsed.authSessions) ||
      !parsed.securityPolicy
    ) {
      throw new Error('Schema version mismatch');
    }
    parsed.businessProfile = resolveBusinessProfile(parsed.businessProfile);
    parsed.subscription = resolveSubscription(parsed.subscription);
    parsed.vendors = Array.isArray(parsed.vendors) ? parsed.vendors : [];
    parsed.recurringExpenses = Array.isArray(parsed.recurringExpenses)
      ? parsed.recurringExpenses
      : [];
    parsed.tenants = Array.isArray(parsed.tenants) ? parsed.tenants : [];
    parsed.platformAuditLogs = Array.isArray(parsed.platformAuditLogs)
      ? parsed.platformAuditLogs
      : [];
    parsed.platformAdmins = Array.isArray(parsed.platformAdmins)
      ? parsed.platformAdmins
      : [];
    parsed.platformSessions = Array.isArray(parsed.platformSessions)
      ? parsed.platformSessions
      : [];
    return parsed;
  } catch {
    const seed = createSeedDatabase();
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(seed, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
    return seed;
  }
}

function ensureDbLoaded(): PersistedDatabase {
  if (isPostgresStorageEnabled()) {
    return createSeedDatabase();
  }
  return readLocalFileDatabase();
}

export const memoryDb: PersistedDatabase = ensureDbLoaded();

export async function initDatabase(): Promise<'postgres' | 'file'> {
  if (isPostgresStorageEnabled()) {
    const loaded = await initPostgresDatabase();
    loaded.businessProfile = resolveBusinessProfile(loaded.businessProfile);
    loaded.subscription = resolveSubscription(loaded.subscription);
    loaded.recurringExpenses = Array.isArray(loaded.recurringExpenses)
      ? loaded.recurringExpenses
      : [];
    loaded.vendors = Array.isArray(loaded.vendors) ? loaded.vendors : [];
    loaded.tenants = Array.isArray(loaded.tenants) ? loaded.tenants : [];
    loaded.platformAuditLogs = Array.isArray(loaded.platformAuditLogs)
      ? loaded.platformAuditLogs
      : [];
    loaded.platformAdmins = Array.isArray(loaded.platformAdmins)
      ? loaded.platformAdmins
      : [];
    loaded.platformSessions = Array.isArray(loaded.platformSessions)
      ? loaded.platformSessions
      : [];
    Object.assign(memoryDb, loaded);
    return 'postgres';
  }
  const localDb = readLocalFileDatabase();
  localDb.businessProfile = resolveBusinessProfile(localDb.businessProfile);
  localDb.subscription = resolveSubscription(localDb.subscription);
  localDb.recurringExpenses = Array.isArray(localDb.recurringExpenses)
    ? localDb.recurringExpenses
    : [];
  localDb.vendors = Array.isArray(localDb.vendors) ? localDb.vendors : [];
  localDb.tenants = Array.isArray(localDb.tenants) ? localDb.tenants : [];
  localDb.platformAuditLogs = Array.isArray(localDb.platformAuditLogs)
    ? localDb.platformAuditLogs
    : [];
  localDb.platformAdmins = Array.isArray(localDb.platformAdmins)
    ? localDb.platformAdmins
    : [];
  localDb.platformSessions = Array.isArray(localDb.platformSessions)
    ? localDb.platformSessions
    : [];
  Object.assign(memoryDb, localDb);
  return 'file';
}

export async function flushDatabaseWrites(): Promise<void> {
  if (isPostgresStorageEnabled()) {
    await flushPostgresWrites();
  }
}

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  storage: 'postgres' | 'file';
}> {
  if (isPostgresStorageEnabled()) {
    const status = await checkPostgresHealth();
    return { ok: status.ok, storage: 'postgres' };
  }
  return { ok: true, storage: 'file' };
}

export async function closeDatabaseConnections(): Promise<void> {
  if (isPostgresStorageEnabled()) {
    await closePostgresPool();
  }
}

export function checkLockedPeriodError(dateOrMonthIso: string): string | null {
  const locked = isPeriodClosed(dateOrMonthIso, memoryDb.closedPeriods);
  if (!locked) return null;
  return `Periode ${locked.monthKey} sudah berstatus Terkunci (Tutup Buku). Buka kunci periode oleh Direktur terlebih dahulu jika diperlukan penyesuaian.`;
}

export function isValidActiveCategory(categoryName: string): boolean {
  return memoryDb.categories.some(
    (c) => c.active && c.name === categoryName
  );
}

export function isPlatformSuperAdminUser(_user: AuthUserRecord): boolean {
  // Platform Super Admin accounts are strictly isolated in memoryDb.platformAdmins
  // and authenticated via dedicated platform_access tokens (never tenant user accounts).
  return false;
}

export function toPublicAuthUser(
  user: AuthUserRecord,
  rolesSource: RbacRole[] = memoryDb.rbacRoles
): AuthUserPublic {
  const role = rolesSource.find((r) => r.id === user.roleId);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roleId: user.roleId,
    roleName: role?.name ?? user.roleId,
    active: user.active,
    isPlatformSuperAdmin: isPlatformSuperAdminUser(user),
    lastVisitedTab: user.lastVisitedTab || 'dashboard',
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function toPublicAuthSession(
  session: AuthSessionRecord
): AuthSessionPublic {
  const user = memoryDb.authUsers.find((u) => u.id === session.userId);
  const role = user
    ? memoryDb.rbacRoles.find((r) => r.id === user.roleId)
    : undefined;
  return {
    id: session.id,
    userId: session.userId,
    userName: user?.name ?? 'Pengguna Dihapus',
    userEmail: user?.email ?? '-',
    roleName: role?.name ?? user?.roleId ?? '-',
    issuedAt: session.issuedAt,
    expiresAt: session.expiresAt,
    lastRefreshedAt: session.lastRefreshedAt,
    refreshCount: session.refreshCount,
    revoked: session.revoked,
  };
}

export function computeSubscriptionUsage(
  nowIso: string = new Date().toISOString()
): SubscriptionUsageSummary {
  const monthKey = nowIso.slice(0, 7);
  const activeUsers = memoryDb.authUsers.filter((u) => u.active).length;
  const activeDepartments = memoryDb.departments.filter(
    (d) => d.active !== false
  ).length;
  const monthlyRequests = memoryDb.requests.filter((r) => {
    const refDate = String(r.createdAt || '');
    return refDate.startsWith(monthKey);
  }).length;
  const activeVendors = Array.isArray(memoryDb.vendors)
    ? memoryDb.vendors.filter((v) => v.active).length
    : 0;
  const activeRecurringTemplates = Array.isArray(memoryDb.recurringExpenses)
    ? memoryDb.recurringExpenses.filter((t) => t.active).length
    : 0;
  return {
    activeUsers,
    activeDepartments,
    monthlyRequests,
    activeVendors,
    activeRecurringTemplates,
    monthKey,
  };
}

export function getSnapshot(
  viewerPermissions?: readonly PermissionKey[]
): AppStateSnapshot {
  const includeRbacDetails = hasPermission(viewerPermissions, 'rbac:view');
  const includeAuditLogs = hasPermission(
    viewerPermissions,
    'activity_log:view'
  );
  const nowIso = new Date().toISOString();

  return {
    businessProfile: resolveBusinessProfile(memoryDb.businessProfile),
    subscription: resolveSubscription(memoryDb.subscription, nowIso),
    subscriptionUsage: computeSubscriptionUsage(nowIso),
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
    activityLogs: includeAuditLogs ? memoryDb.activityLogs : [],
    activityLogIntegrity: includeAuditLogs
      ? verifyActivityLogsIntegrity(memoryDb.activityLogs)
      : {
          valid: true,
          totalEntries: 0,
          lastSequence: 0,
          lastHash: 'GENESIS',
          verifiedAt: new Date().toISOString(),
          issues: [],
        },
    rbacRoles: memoryDb.rbacRoles,
    ...(includeRbacDetails
      ? {
          authUsers: memoryDb.authUsers.map((u) => toPublicAuthUser(u)),
          authSessions: memoryDb.authSessions
            .slice(0, 50)
            .map(toPublicAuthSession),
          securityPolicy: memoryDb.securityPolicy,
        }
      : {}),
    serverTime: new Date().toISOString(),
  };
}
