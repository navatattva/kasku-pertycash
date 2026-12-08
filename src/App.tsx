import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  LogOut,
  Menu,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { pettycashApi, setAuthTokensInMemory } from './api/pettycashApi.ts';
import type {
  ActivityLogIntegrityReport,
  AppStateSnapshot,
  AuthUserPublic,
  Department,
  FraudGuardConfig,
  ImpersonationSessionInfo,
  PermissionKey,
  PettyCashRequest,
  PlatformAuthBundle,
  RbacRole,
  TaxModuleConfig,
} from './types/pettycash.ts';
import { useAuthSession } from './hooks/useAuthSession.ts';
import { usePettyCashStore } from './hooks/usePettyCashStore.ts';
import {
  canAccessTab,
  DEFAULT_BUSINESS_NAME,
  getFirstPermittedTab,
  getRecurringDueStatus,
  hasPermission,
  resolveBusinessProfile,
} from './utils/pettycashLogic.ts';
import { parseKasbonVerificationParams } from './utils/qrVerification.ts';
import {
  evaluateSubscriptionState,
  resolveSubscription,
} from './utils/subscriptionPlans.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { BillingView } from './components/BillingView.tsx';
import { Sidebar, type NavTab } from './components/Sidebar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ApprovalsView } from './components/ApprovalsView.tsx';
import { DownPaymentsView } from './components/DownPaymentsView.tsx';
import { RecurringExpensesView } from './components/RecurringExpensesView.tsx';
import { DepartmentsView } from './components/DepartmentsView.tsx';
import { ClosingView } from './components/ClosingView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { ActivityLogView } from './components/ActivityLogView.tsx';
import { MasterDataView } from './components/MasterDataView.tsx';
import { ModulesView } from './components/ModulesView.tsx';
import { RbacManagementView } from './components/RbacManagementView.tsx';
import { SuperAdminAuthScreen } from './components/SuperAdminAuthScreen.tsx';
import { SuperAdminView } from './components/SuperAdminView.tsx';
import { WikiView } from './components/WikiView.tsx';
import { ForecastView } from './components/ForecastView.tsx';
import { TaxModuleView } from './components/TaxModuleView.tsx';
import { FraudGuardView } from './components/FraudGuardView.tsx';
import { WhatsAppView } from './components/WhatsAppView.tsx';
import {
  DecisionModal,
  NewRequestModal,
  ReceiptPreviewModal,
  TopUpModal,
} from './components/ActionModals.tsx';

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Dashboard Real-Time',
  approvals: 'Approval Direktur',
  'down-payments': 'Kasbon & Realisasi Struk',
  recurring: 'Pengeluaran Rutin (Recurring)',
  departments: 'Saldo & Anggaran Unit',
  closing: 'Tutup Kas Harian & Kunci Periode',
  reports: 'Laporan Pengeluaran Bulanan',
  'activity-log': 'Log Aktivitas & Audit Persetujuan',
  master: 'Data Master Operasional',
  modules: 'Pusat Modul',
  billing: 'Langganan & Paket UMKM',
  rbac: 'Role, Permission & Aksi',
  superadmin: 'Super Admin — Kontrol Multi-Tenant',
  wiki: 'Panduan & Wiki Fitur',
  'fraud-guard': 'Guard Anti-Fraud',
  forecast: 'Forecast & Ketahanan Kas',
  tax: 'Pajak Indonesia',
  whatsapp: 'Notifikasi WhatsApp',
};

const DEFAULT_TAX_MODULE: TaxModuleConfig = {
  enabled: false,
  enablePpn: true,
  enablePph23: true,
  enablePph21: true,
  updatedAt: '',
};

const DEFAULT_FRAUD_GUARD: FraudGuardConfig = {
  enabled: true,
  requireReceiptImage: true,
  receiptRequiredMinAmount: 0,
  blockDuplicateReceiptRef: true,
  preventSelfApproval: true,
  detectDuplicateClaimWindowHours: 48,
  highValueAlertAmount: 1_500_000,
  maxSingleRequestAmount: 3_000_000,
  updatedAt: '',
};

const DEFAULT_ACTIVITY_INTEGRITY: ActivityLogIntegrityReport = {
  valid: true,
  totalEntries: 0,
  lastSequence: 0,
  lastHash: 'GENESIS',
  verifiedAt: '',
  issues: [],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publicView, setPublicView] = useState<'landing' | 'auth' | 'superadmin'>(() => {
    if (typeof window === 'undefined') return 'landing';
    const hash = window.location.hash;
    if (hash === '#superadmin') return 'superadmin';
    const hasVerify = Boolean(
      parseKasbonVerificationParams(window.location.search).verifyKasbonId
    );
    if (hash === '#login' || hash === '#setup' || hasVerify) {
      return 'auth';
    }
    return 'landing';
  });
  const [platformBundle, setPlatformBundle] =
    useState<PlatformAuthBundle | null>(null);
  const [platformImpersonationPerms, setPlatformImpersonationPerms] = useState<
    PermissionKey[]
  >([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      if (window.location.hash === '#superadmin') {
        setPublicView('superadmin');
      } else if (
        window.location.hash === '#login' ||
        window.location.hash === '#setup'
      ) {
        setPublicView('auth');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [preferredAuthMode, setPreferredAuthMode] = useState<
    'login' | 'setup' | null
  >(() => {
    if (typeof window === 'undefined') return null;
    if (window.location.hash === '#login') return 'login';
    if (window.location.hash === '#setup') return 'setup';
    return null;
  });

  const [newReqModalOpen, setNewReqModalOpen] = useState(false);
  const [topUpDept, setTopUpDept] = useState<Department | null>(null);
  const [previewReceiptReq, setPreviewReceiptReq] =
    useState<PettyCashRequest | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    request: PettyCashRequest;
    decision: 'approve' | 'reject';
  } | null>(null);

  const [pendingVerifyKasbonId, setPendingVerifyKasbonId] = useState<string | null>(
    () => {
      if (typeof window === 'undefined') return null;
      return parseKasbonVerificationParams(window.location.search)
        .verifyKasbonId;
    }
  );
  const pendingVerifyRef = useRef<string | null>(pendingVerifyKasbonId);
  pendingVerifyRef.current = pendingVerifyKasbonId;

  const lastSyncedTabRef = useRef<string>('');

  const handleLoginSuccessRestoreTab = useCallback(
    (lastVisitedTab: string, permissions: Parameters<typeof getFirstPermittedTab>[0]) => {
      const requestedTab =
        pendingVerifyRef.current && canAccessTab(permissions, 'down-payments')
          ? 'down-payments'
          : (lastVisitedTab as NavTab);
      const target = getFirstPermittedTab(permissions, requestedTab);
      lastSyncedTabRef.current = target;
      setActiveTab(target);
      setNewReqModalOpen(false);
      setTopUpDept(null);
      setPreviewReceiptReq(null);
      setDecisionTarget(null);
    },
    []
  );

  const {
    checkingStatus,
    authStatus,
    statusError,
    reloadAuthStatus,
    sessionBundle,
    isAuthenticated,
    expiredNotice,
    remainingAccessSeconds,
    remainingSessionSeconds,
    isRefreshing,
    bootstrapAdmin,
    login,
    refreshNow,
    logout,
    syncLastVisitedTab,
    syncLiveRolesFromSnapshot,
  } = useAuthSession({
    onLoginSuccessRestoreTab: handleLoginSuccessRestoreTab,
  });

  const activeImpersonation = platformBundle?.impersonation ?? null;
  const isPlatformImpersonating = Boolean(
    platformBundle && platformBundle.impersonation
  );
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);

  const syntheticPlatformUser: AuthUserPublic | null = platformBundle
    ? {
        id: platformBundle.admin.id,
        email: platformBundle.admin.email,
        name: platformBundle.admin.name,
        roleId: 'platform-readonly',
        roleName: 'Platform Super Admin (Read-Only)',
        active: true,
        isPlatformSuperAdmin: true,
        lastVisitedTab: 'dashboard',
        createdAt: platformBundle.admin.createdAt,
        updatedAt: platformBundle.admin.createdAt,
      }
    : null;

  const syntheticPlatformRole: RbacRole | null = platformBundle
    ? {
        id: 'platform-readonly',
        name: 'Platform Super Admin (Read-Only)',
        slug: 'platform-readonly',
        description: 'Mode audit baca-saja lintas tenant.',
        permissions: platformImpersonationPerms,
        isSystem: true,
        updatedAt: platformBundle.admin.createdAt,
      }
    : null;

  const currentUser = isPlatformImpersonating
    ? syntheticPlatformUser
    : (sessionBundle?.user ?? null);
  const currentRole = isPlatformImpersonating
    ? syntheticPlatformRole
    : (sessionBundle?.role ?? null);
  const userPermissions = isPlatformImpersonating
    ? platformImpersonationPerms
    : (sessionBundle?.permissions ?? []);
  const workspaceAuthenticated = isPlatformImpersonating || isAuthenticated;
  const workspaceAccessToken = isPlatformImpersonating
    ? (platformBundle?.accessToken ?? null)
    : (sessionBundle?.accessToken ?? null);

  const handleRedirectToModules = useCallback(() => {
    setActiveTab(getFirstPermittedTab(userPermissions, 'modules'));
  }, [userPermissions]);

  const handleSessionRevoked = useCallback(
    (reason: string) => {
      if (isPlatformImpersonating) {
        setPlatformBundle(null);
        setPlatformImpersonationPerms([]);
        setAuthTokensInMemory(null, null);
        return;
      }
      logout('expired', reason, true);
    },
    [isPlatformImpersonating, logout]
  );

  const {
    state,
    loading,
    loadError,
    sseConnected,
    toast,
    showToast,
    clearToast,
    fetchInitialState,
    replaceStateSnapshot,
    currentMonthKey,
    departmentMetrics,
    pendingCounts,
    activeKasbonCount,
    actions,
  } = usePettyCashStore({
    isAuthenticated: workspaceAuthenticated,
    accessToken: workspaceAccessToken,
    userPermissions,
    activeTab,
    isImpersonating: isPlatformImpersonating,
    onRedirectToModules: handleRedirectToModules,
    onSyncRoles: syncLiveRolesFromSnapshot,
    onSessionRevoked: handleSessionRevoked,
  });

  const handlePlatformAuthenticated = useCallback(
    (bundle: PlatformAuthBundle) => {
      setAuthTokensInMemory(bundle.accessToken, null);
      setPlatformBundle(bundle);
      setPlatformImpersonationPerms([]);
      setPublicView('superadmin');
      if (typeof window !== 'undefined') {
        const base = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, '', `${base}#superadmin`);
      }
    },
    []
  );

  const handlePlatformLogout = useCallback(async () => {
    try {
      await pettycashApi.superadmin.logout();
    } catch {
      // Best-effort server revoke
    }
    setPlatformBundle(null);
    setPlatformImpersonationPerms([]);
    setAuthTokensInMemory(null, null);
    setPublicView('superadmin');
  }, []);

  const handleImpersonationStarted = useCallback(
    (payload: {
      impersonation: ImpersonationSessionInfo;
      permissions: PermissionKey[];
      snapshot: AppStateSnapshot;
    }) => {
      setPlatformBundle((prev) =>
        prev ? { ...prev, impersonation: payload.impersonation } : prev
      );
      setPlatformImpersonationPerms(payload.permissions);
      replaceStateSnapshot(payload.snapshot);
      setNewReqModalOpen(false);
      setTopUpDept(null);
      setPreviewReceiptReq(null);
      setDecisionTarget(null);
      setActiveTab('dashboard');
      showToast(
        `Masuk mode Impersonate Read-Only pada tenant ${payload.impersonation.tenantCode} (${payload.impersonation.tenantName}).`
      );
    },
    [replaceStateSnapshot, showToast]
  );

  const handleStopImpersonation = useCallback(async () => {
    if (stoppingImpersonation) return;
    setStoppingImpersonation(true);
    try {
      await pettycashApi.superadmin.stopImpersonation();
      setPlatformBundle((prev) =>
        prev ? { ...prev, impersonation: null } : prev
      );
      setPlatformImpersonationPerms([]);
      setMobileMenuOpen(false);
      showToast('Kembali ke Console Platform Super Admin.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari mode impersonate.'
      );
    } finally {
      setStoppingImpersonation(false);
    }
  }, [stoppingImpersonation, showToast]);

  // Reset transient modals on logout / session expiry
  useEffect(() => {
    if (!isAuthenticated) {
      setNewReqModalOpen(false);
      setTopUpDept(null);
      setPreviewReceiptReq(null);
      setDecisionTarget(null);
      setMobileMenuOpen(false);
    }
  }, [isAuthenticated]);

  // Keep activeTab valid against live RBAC permissions & enabled optional modules
  useEffect(() => {
    if (!workspaceAuthenticated || !state) return;
    if (
      pendingVerifyKasbonId &&
      canAccessTab(userPermissions, 'down-payments') &&
      activeTab !== 'down-payments'
    ) {
      setActiveTab('down-payments');
      return;
    }
    if (activeTab === 'superadmin') {
      setActiveTab(getFirstPermittedTab(userPermissions, 'dashboard'));
      return;
    }
    const validTab = getFirstPermittedTab(userPermissions, activeTab, {
      fraudGuard: state.fraudGuard.enabled,
      forecastModule: state.forecastModule.enabled,
      taxModule: state.taxModule.enabled,
      whatsappModule: state.whatsappModule.enabled,
    });
    if (validTab !== activeTab) {
      setActiveTab(validTab);
    }
  }, [
    workspaceAuthenticated,
    state,
    userPermissions,
    activeTab,
    pendingVerifyKasbonId,
  ]);

  // Persist user's last visited tab to server whenever it changes post-login (skip during platform impersonation)
  useEffect(() => {
    if (!isAuthenticated || isPlatformImpersonating || !state) return;
    if (lastSyncedTabRef.current === activeTab) return;
    lastSyncedTabRef.current = activeTab;
    syncLastVisitedTab(activeTab);
  }, [
    isAuthenticated,
    isPlatformImpersonating,
    state,
    activeTab,
    syncLastVisitedTab,
  ]);

  const handleConsumeVerifyKasbon = useCallback(() => {
    setPendingVerifyKasbonId(null);
    if (typeof window !== 'undefined' && window.location.search) {
      const url = new URL(window.location.href);
      url.searchParams.delete('tab');
      url.searchParams.delete('verifyKasbon');
      url.searchParams.delete('ref');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: NavTab) => {
      const moduleFlags = state
        ? {
            fraudGuard: state.fraudGuard.enabled,
            forecastModule: state.forecastModule.enabled,
            taxModule: state.taxModule.enabled,
            whatsappModule: state.whatsappModule.enabled,
          }
        : undefined;
      const safeTab = getFirstPermittedTab(
        userPermissions,
        nextTab,
        moduleFlags
      );
      setActiveTab(safeTab);
    },
    [state, userPermissions]
  );

  const handleEnterAuth = (mode: 'login' | 'setup') => {
    setPreferredAuthMode(mode);
    setPublicView('auth');
    if (typeof window !== 'undefined') {
      const base = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', `${base}#${mode}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToLanding = () => {
    setPublicView('landing');
    if (typeof window !== 'undefined') {
      const base = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', base);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenPlatformPortal = () => {
    setPublicView('superadmin');
    if (typeof window !== 'undefined') {
      const base = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', `${base}#superadmin`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Standalone Platform Super Admin Console (completely separate from tenant workspace)
  if (platformBundle && !platformBundle.impersonation) {
    return (
      <div className="min-h-screen bg-[#f5f6f8] flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-slate-950 text-white border-b-2 border-[#fcc015] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-[6px] bg-[#fcc015] text-slate-950 flex items-center justify-center shrink-0">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight truncate">
                  KasKu Platform Console
                </span>
                <span className="hidden sm:inline-block rounded-[4px] bg-white/10 border border-white/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#fcc015]">
                  Platform Owner
                </span>
              </div>
              <p className="text-[11px] text-white/60 truncate">
                {platformBundle.admin.name} · {platformBundle.admin.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handlePlatformLogout()}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/25 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 transition-colors shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </header>
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <SuperAdminView
            activeImpersonation={null}
            onImpersonationStarted={handleImpersonationStarted}
            onStopImpersonation={handleStopImpersonation}
          />
        </main>
      </div>
    );
  }

  if (!workspaceAuthenticated || !currentUser || !currentRole) {
    if (publicView === 'superadmin') {
      return (
        <SuperAdminAuthScreen
          onAuthenticated={handlePlatformAuthenticated}
          onBackToTenantLogin={() => handleEnterAuth('login')}
          onBackToLanding={handleBackToLanding}
        />
      );
    }

    const forceAuth =
      publicView === 'auth' ||
      Boolean(expiredNotice) ||
      Boolean(pendingVerifyKasbonId);
    if (!forceAuth) {
      return (
        <LandingPage
          brandTitle={authStatus?.companyName || DEFAULT_BUSINESS_NAME}
          needsInitialSetup={Boolean(authStatus?.needsInitialSetup)}
          onEnterApp={handleEnterAuth}
        />
      );
    }
    return (
      <AuthScreen
        authStatus={authStatus}
        checkingStatus={checkingStatus}
        statusError={statusError}
        expiredNotice={expiredNotice}
        onRetryStatus={reloadAuthStatus}
        onLogin={login}
        onBootstrap={bootstrapAdmin}
        initialMode={preferredAuthMode}
        onBackToLanding={handleBackToLanding}
        onOpenPlatformPortal={handleOpenPlatformPortal}
      />
    );
  }

  const businessProfile = resolveBusinessProfile(state?.businessProfile);
  const todayIsoDate = (state?.serverTime || new Date().toISOString()).slice(
    0,
    10
  );
  const dueRecurringCount = (state?.recurringExpenses ?? []).filter((tpl) => {
    const due = getRecurringDueStatus(tpl, todayIsoDate);
    return due.status === 'overdue' || due.status === 'due_today';
  }).length;
  const canCreateRequest = hasPermission(userPermissions, 'requests:create');
  const canDecideRequest = hasPermission(userPermissions, 'requests:decide');
  const canTopUp = hasPermission(userPermissions, 'departments:topup');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        companyName={businessProfile.companyName}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        currentRole={currentRole}
        userPermissions={userPermissions}
        remainingSessionSeconds={remainingSessionSeconds}
        isRefreshingSession={isRefreshing}
        onRefreshSession={() => {
          void refreshNow();
        }}
        onLogout={() => {
          if (isPlatformImpersonating) {
            void handleStopImpersonation();
          } else {
            void logout('manual');
          }
        }}
        pendingForRoleCount={pendingCounts.forRole}
        totalPendingCount={pendingCounts.total}
        activeKasbonCount={activeKasbonCount}
        dueRecurringCount={dueRecurringCount}
        taxModuleEnabled={state?.taxModule.enabled ?? false}
        forecastModuleEnabled={state?.forecastModule?.enabled ?? false}
        fraudGuardEnabled={state?.fraudGuard?.enabled ?? true}
        whatsappModuleEnabled={state?.whatsappModule?.enabled ?? false}
        assetTrackingEnabled={businessProfile.assetTrackingEnabled}
        unitLabel={businessProfile.unitLabel}
        sseConnected={sseConnected}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Visa Nova alternate-palette header with paired white foreground & gold rule */}
        <header className="v-surface v-alternate visa-gold-rule sticky top-0 z-10 h-16 bg-[#1434cb] text-white px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-[6px] text-white/85 hover:text-white hover:bg-white/10 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-white/75 whitespace-nowrap">
                {businessProfile.companyName}
              </span>
              <span
                aria-hidden="true"
                className="hidden sm:inline text-[#fcc015]"
              >
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          {canCreateRequest && (
            <button
              type="button"
              onClick={() => setNewReqModalOpen(true)}
              aria-label="Ajukan Petty Cash"
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-white px-3 sm:px-4 py-2 text-xs font-semibold text-[#1434cb] hover:bg-[#f6f9ff] active:bg-[#e5edff] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span className="sm:hidden">Ajukan</span>
              <span className="hidden sm:inline">Ajukan Petty Cash</span>
            </button>
          )}
        </header>

        {activeImpersonation && (
          <div
            role="alert"
            className="no-print sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#fcc015] bg-slate-950 px-4 py-2.5 text-xs text-white sm:px-6 lg:px-8"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#fcc015] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-950 shrink-0">
                <Eye className="h-3 w-3" />
                Impersonate Read-Only
              </span>
              <span className="truncate">
                Melihat tenant{' '}
                <strong className="font-semibold text-[#fcc015]">
                  {activeImpersonation.tenantCode} ·{' '}
                  {activeImpersonation.tenantName}
                </strong>
                {activeImpersonation.reason && (
                  <span className="hidden md:inline text-white/70">
                    {' '}
                    — {activeImpersonation.reason}
                  </span>
                )}
              </span>
              <span className="hidden sm:inline text-[11px] text-white/60">
                (Semua aksi ubah/simpan diblokir server)
              </span>
            </div>
            <button
              type="button"
              disabled={stoppingImpersonation}
              onClick={() => void handleStopImpersonation()}
              className="shrink-0 rounded-[6px] bg-white px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-[#fcc015] transition-colors disabled:opacity-50"
            >
              {stoppingImpersonation
                ? 'Menutup sesi...'
                : 'Keluar ke Super Admin'}
            </button>
          </div>
        )}

        {state?.subscription &&
          activeTab !== 'billing' &&
          (() => {
            const ev = evaluateSubscriptionState(state.subscription);
            if (!ev.isTrialActive && !ev.isGraceActive && !ev.isExpiredFallback) {
              return null;
            }
            const tone = ev.isExpiredFallback
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : ev.isGraceActive
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-[#1434cb]/15 bg-[#f6f9ff] text-black';
            return (
              <div
                className={`no-print flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs sm:px-6 lg:px-8 ${tone}`}
              >
                <span>
                  <strong className="font-semibold text-[#1434cb]">{ev.statusLabel}</strong>
                  <span aria-hidden="true"> · </span>
                  {ev.isTrialActive
                    ? 'Semua fitur Pro aktif tanpa batas. Paket UMKM mulai Rp 29.000/bln.'
                    : ev.isGraceActive
                      ? 'Segera konfirmasi pembayaran agar modul tetap aktif.'
                      : 'Data Anda tetap aman. Upgrade kapan saja untuk membuka fitur premium.'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectTab('billing')}
                  className="font-semibold text-[#1434cb] underline underline-offset-4 hover:text-[#173be8]"
                >
                  Kelola Paket →
                </button>
              </div>
            );
          })()}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {toast && (
            <div
              role="status"
              className="no-print mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-medium">{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={clearToast}
                aria-label="Tutup pemberitahuan"
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6" aria-busy="true">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
            </div>
          ) : loadError || !state ? (
            <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-rose-700">
                {loadError || 'Data tidak tersedia.'}
              </p>
              <button
                type="button"
                onClick={fetchInitialState}
                className="mt-4 rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595]"
              >
                Muat Ulang Data
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' &&
                canAccessTab(userPermissions, 'dashboard') && (
                  <DashboardView
                    metrics={departmentMetrics}
                    requests={state.requests}
                    downPayments={state.downPayments ?? []}
                    departments={state.departments}
                    categories={state.categories}
                    opnames={state.opnames ?? []}
                    fraudGuard={state.fraudGuard}
                    forecastModuleEnabled={state.forecastModule.enabled}
                    userPermissions={userPermissions}
                    currentMonthKey={currentMonthKey}
                    onOpenNewRequest={() => setNewReqModalOpen(true)}
                    onOpenTopUp={(dept) => setTopUpDept(dept)}
                    onNavigateApprovals={() => handleSelectTab('approvals')}
                    onNavigateDownPayments={() =>
                      handleSelectTab('down-payments')
                    }
                    onNavigateDepartments={() => handleSelectTab('departments')}
                    onNavigateReports={() => handleSelectTab('reports')}
                    onNavigateModules={() => handleSelectTab('modules')}
                    onNavigateForecast={() => handleSelectTab('forecast')}
                    onQuickDecision={(request, decision) =>
                      setDecisionTarget({ request, decision })
                    }
                    onPreviewReceipt={(request) =>
                      setPreviewReceiptReq(request)
                    }
                  />
                )}

              {activeTab === 'approvals' &&
                canAccessTab(userPermissions, 'approvals') && (
                  <ApprovalsView
                    requests={state.requests}
                    departments={state.departments}
                    categories={state.categories}
                    fraudGuard={state.fraudGuard}
                    userPermissions={userPermissions}
                    currentRoleName={currentRole.name}
                    onDecision={(request, decision) =>
                      setDecisionTarget({ request, decision })
                    }
                    onOpenNewRequest={() => setNewReqModalOpen(true)}
                    onPreviewReceipt={(request) =>
                      setPreviewReceiptReq(request)
                    }
                  />
                )}

              {activeTab === 'down-payments' &&
                canAccessTab(userPermissions, 'down-payments') && (
                  <DownPaymentsView
                    downPayments={state.downPayments ?? []}
                    metrics={departmentMetrics}
                    employees={state.employees}
                    categories={state.categories}
                    vehicles={state.vehicles}
                    requests={state.requests}
                    closedPeriods={state.closedPeriods ?? []}
                    fraudGuard={state.fraudGuard}
                    userPermissions={userPermissions}
                    currentUser={currentUser}
                    currentRoleName={currentRole.name}
                    serverTime={state.serverTime}
                    assetTrackingEnabled={businessProfile.assetTrackingEnabled}
                    assetLabel={businessProfile.assetLabel}
                    initialVerifyDpId={pendingVerifyKasbonId}
                    onConsumeVerifyDp={handleConsumeVerifyKasbon}
                    onCreateDownPayment={actions.createDownPayment}
                    onDecideDownPayment={actions.decideDownPayment}
                    onSettleDownPayment={actions.settleDownPayment}
                  />
                )}

              {activeTab === 'recurring' &&
                canAccessTab(userPermissions, 'recurring') && (
                  <RecurringExpensesView
                    templates={state.recurringExpenses ?? []}
                    departments={state.departments}
                    employees={state.employees}
                    categories={state.categories}
                    vendors={state.vendors ?? []}
                    fraudGuard={state.fraudGuard}
                    userPermissions={userPermissions}
                    serverTime={state.serverTime}
                    unitLabel={businessProfile.unitLabel}
                    onCreateRecurring={actions.createRecurring}
                    onUpdateRecurring={actions.updateRecurring}
                    onDeleteRecurring={actions.deleteRecurring}
                    onTriggerRecurring={actions.triggerRecurring}
                  />
                )}

              {activeTab === 'departments' &&
                canAccessTab(userPermissions, 'departments') && (
                  <DepartmentsView
                    metrics={departmentMetrics}
                    requests={state.requests}
                    topUps={state.topUps}
                    opnames={state.opnames ?? []}
                    downPayments={state.downPayments ?? []}
                    userPermissions={userPermissions}
                    currentUser={currentUser}
                    currentRoleName={currentRole.name}
                    onOpenTopUp={(dept) => setTopUpDept(dept)}
                    onUpdateDepartment={actions.updateDepartment}
                    onCreateOpname={actions.createOpname}
                    onPreviewReceipt={(request) =>
                      setPreviewReceiptReq(request)
                    }
                  />
                )}

              {activeTab === 'closing' &&
                canAccessTab(userPermissions, 'closing') && (
                  <ClosingView
                    departments={state.departments}
                    requests={state.requests}
                    topUps={state.topUps}
                    opnames={state.opnames ?? []}
                    downPayments={state.downPayments ?? []}
                    dailyClosings={state.dailyClosings ?? []}
                    closedPeriods={state.closedPeriods ?? []}
                    userPermissions={userPermissions}
                    currentUser={currentUser}
                    currentRoleName={currentRole.name}
                    serverTime={state.serverTime}
                    onCreateDailyClosing={actions.createDailyClosing}
                    onClosePeriod={actions.closePeriod}
                    onReopenPeriod={actions.reopenPeriod}
                    onNavigateTab={setActiveTab}
                  />
                )}

              {activeTab === 'reports' &&
                canAccessTab(userPermissions, 'reports') && (
                  <ReportsView
                    departments={state.departments}
                    categories={state.categories}
                    vendors={state.vendors ?? []}
                    vehicles={state.vehicles}
                    requests={state.requests}
                    topUps={state.topUps}
                    downPayments={state.downPayments ?? []}
                    closedPeriods={state.closedPeriods ?? []}
                    defaultMonthKey={currentMonthKey}
                    taxModuleEnabled={state.taxModule.enabled}
                    assetTrackingEnabled={businessProfile.assetTrackingEnabled}
                    assetLabel={businessProfile.assetLabel}
                    unitLabel={businessProfile.unitLabel}
                    userPermissions={userPermissions}
                    onPreviewReceipt={(request) =>
                      setPreviewReceiptReq(request)
                    }
                  />
                )}

              {activeTab === 'activity-log' &&
                canAccessTab(userPermissions, 'activity-log') && (
                  <ActivityLogView
                    activityLogs={state.activityLogs ?? []}
                    integrity={
                      state.activityLogIntegrity ?? DEFAULT_ACTIVITY_INTEGRITY
                    }
                    userPermissions={userPermissions}
                    roles={state.rbacRoles ?? []}
                  />
                )}

              {activeTab === 'forecast' &&
                canAccessTab(userPermissions, 'forecast') && (
                  <ForecastView
                    departments={state.departments}
                    requests={state.requests}
                    downPayments={state.downPayments ?? []}
                    forecastModule={state.forecastModule}
                    userPermissions={userPermissions}
                    referenceIso={state.serverTime}
                    currentMonthKey={currentMonthKey}
                    onOpenTopUp={(dept) => setTopUpDept(dept)}
                    onEnableForecastModule={() =>
                      actions.updateForecastModule({ enabled: true })
                    }
                    onNavigateModules={() => handleSelectTab('modules')}
                  />
                )}

              {activeTab === 'fraud-guard' &&
                canAccessTab(userPermissions, 'fraud-guard') && (
                  <FraudGuardView
                    fraudGuard={state.fraudGuard}
                    requests={state.requests}
                    departments={state.departments}
                    categories={state.categories}
                    userPermissions={userPermissions}
                    onUpdateFraudGuard={actions.updateFraudGuard}
                    onNavigateApprovals={() => handleSelectTab('approvals')}
                    onNavigateModules={() => handleSelectTab('modules')}
                  />
                )}

              {activeTab === 'tax' && canAccessTab(userPermissions, 'tax') && (
                <TaxModuleView
                  taxModule={state.taxModule}
                  departments={state.departments}
                  requests={state.requests}
                  currentMonthKey={currentMonthKey}
                  userPermissions={userPermissions}
                  onUpdateTaxModule={actions.updateTaxModule}
                  onNavigateModules={() => handleSelectTab('modules')}
                />
              )}

              {activeTab === 'whatsapp' &&
                canAccessTab(userPermissions, 'whatsapp') && (
                  <WhatsAppView
                    whatsappModule={state.whatsappModule}
                    whatsappLogs={state.whatsappLogs ?? []}
                    requests={state.requests}
                    metrics={departmentMetrics}
                    userPermissions={userPermissions}
                    onUpdateWhatsAppModule={actions.updateWhatsAppModule}
                    onDispatchWhatsApp={actions.dispatchWhatsApp}
                    onEnableModule={() =>
                      actions.updateWhatsAppModule({ enabled: true })
                    }
                    onNavigateModules={() => handleSelectTab('modules')}
                  />
                )}

              {activeTab === 'master' &&
                canAccessTab(userPermissions, 'master') && (
                  <MasterDataView
                    departments={state.departments}
                    employees={state.employees}
                    categories={state.categories}
                    vendors={state.vendors ?? []}
                    vehicles={state.vehicles}
                    requests={state.requests}
                    businessProfile={businessProfile}
                    userPermissions={userPermissions}
                    onPreviewReceipt={(request) =>
                      setPreviewReceiptReq(request)
                    }
                    onCreateDepartment={actions.createDepartment}
                    onUpdateDepartment={actions.updateDepartment}
                    onCreateEmployee={actions.createEmployee}
                    onUpdateEmployee={actions.updateEmployee}
                    onCreateCategory={actions.createCategory}
                    onUpdateCategory={actions.updateCategory}
                    onCreateVendor={actions.createVendor}
                    onUpdateVendor={actions.updateVendor}
                    onCreateVehicle={actions.createVehicle}
                    onUpdateVehicle={actions.updateVehicle}
                  />
                )}

              {activeTab === 'modules' &&
                canAccessTab(userPermissions, 'modules') && (
                  <ModulesView
                    businessProfile={businessProfile}
                    subscription={state.subscription}
                    taxModule={state.taxModule}
                    forecastModule={state.forecastModule}
                    fraudGuard={state.fraudGuard}
                    whatsappModule={state.whatsappModule}
                    userPermissions={userPermissions}
                    onUpdateBusinessProfile={actions.updateBusinessProfile}
                    onApplyIndustryPreset={actions.applyIndustryPreset}
                    onUpdateTaxModule={actions.updateTaxModule}
                    onUpdateForecastModule={actions.updateForecastModule}
                    onUpdateFraudGuard={actions.updateFraudGuard}
                    onUpdateWhatsAppModule={actions.updateWhatsAppModule}
                    onNavigateTab={handleSelectTab}
                  />
                )}

              {activeTab === 'billing' &&
                canAccessTab(userPermissions, 'billing') && (
                  <BillingView
                    companyName={businessProfile.companyName}
                    subscription={resolveSubscription(state.subscription)}
                    usage={
                      state.subscriptionUsage ?? {
                        activeUsers: (state.authUsers ?? []).filter((u) => u.active).length || 1,
                        activeDepartments: state.departments.filter(
                          (d) => d.active !== false
                        ).length,
                        monthlyRequests: state.requests.filter((r) =>
                          String(r.createdAt || '').startsWith(currentMonthKey)
                        ).length,
                        activeVendors: (state.vendors ?? []).filter((v) => v.active)
                          .length,
                        activeRecurringTemplates: (
                          state.recurringExpenses ?? []
                        ).filter((t) => t.active).length,
                        monthKey: currentMonthKey,
                      }
                    }
                    userPermissions={userPermissions}
                    currentUserName={currentUser.name}
                    currentUserEmail={currentUser.email}
                    onUpdateBillingProfile={actions.updateBillingProfile}
                    onCheckoutPlan={actions.checkoutPlan}
                    onConfirmInvoice={actions.confirmInvoice}
                    onCancelInvoice={actions.cancelInvoice}
                  />
                )}

              {activeTab === 'rbac' && canAccessTab(userPermissions, 'rbac') && (
                <RbacManagementView
                  currentUserId={currentUser.id}
                  userPermissions={userPermissions}
                  roles={state.rbacRoles ?? []}
                  users={state.authUsers ?? []}
                  sessions={state.authSessions ?? []}
                  securityPolicy={state.securityPolicy}
                  remainingAccessSeconds={remainingAccessSeconds}
                  remainingSessionSeconds={remainingSessionSeconds}
                  onRefreshTokenNow={refreshNow}
                  onCreateRole={actions.createRbacRole}
                  onUpdateRole={actions.updateRbacRole}
                  onDeleteRole={actions.deleteRbacRole}
                  onCreateUser={actions.createUserAccount}
                  onUpdateUser={actions.updateUserAccount}
                  onRevokeSession={actions.revokeSession}
                  onUpdateSecurityPolicy={actions.updateSecurityPolicy}
                />
              )}

              {activeTab === 'wiki' && (
                <WikiView
                  moduleStatus={{
                    fraudGuard: state.fraudGuard.enabled,
                    forecastModule: state.forecastModule.enabled,
                    taxModule: state.taxModule.enabled,
                    whatsappModule: state.whatsappModule.enabled,
                  }}
                  onNavigateTab={handleSelectTab}
                />
              )}
            </>
          )}
        </main>
      </div>

      {canCreateRequest && (
        <NewRequestModal
          open={newReqModalOpen}
          metrics={departmentMetrics}
          employees={state?.employees ?? []}
          categories={state?.categories ?? []}
          vehicles={state?.vehicles ?? []}
          vendors={state?.vendors ?? []}
          existingRequests={state?.requests ?? []}
          taxModule={state?.taxModule ?? DEFAULT_TAX_MODULE}
          fraudGuard={state?.fraudGuard ?? DEFAULT_FRAUD_GUARD}
          assetTrackingEnabled={businessProfile.assetTrackingEnabled}
          assetLabel={businessProfile.assetLabel}
          onClose={() => setNewReqModalOpen(false)}
          onSubmit={actions.createRequest}
        />
      )}

      {canTopUp && (
        <TopUpModal
          key={topUpDept?.id ?? 'none'}
          department={topUpDept}
          currentUser={currentUser}
          currentRoleName={currentRole.name}
          onClose={() => setTopUpDept(null)}
          onSubmit={actions.topUpDepartment}
        />
      )}

      {canDecideRequest && (
        <DecisionModal
          key={`${decisionTarget?.request.id ?? 'none'}-${currentUser.id}-${decisionTarget?.decision ?? 'none'}`}
          target={decisionTarget}
          currentUser={currentUser}
          currentRoleName={currentRole.name}
          fraudGuard={state?.fraudGuard ?? DEFAULT_FRAUD_GUARD}
          existingRequests={state?.requests ?? []}
          categories={state?.categories ?? []}
          onClose={() => setDecisionTarget(null)}
          onConfirm={actions.decideRequest}
        />
      )}

      <ReceiptPreviewModal
        request={previewReceiptReq}
        onClose={() => setPreviewReceiptReq(null)}
      />
    </div>
  );
}
