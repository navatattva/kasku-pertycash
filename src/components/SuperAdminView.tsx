import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  History,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { ApiError, pettycashApi } from '../api/pettycashApi.ts';
import type {
  AppStateSnapshot,
  BillingCycle,
  ImpersonationSessionInfo,
  IndustryPresetId,
  PermissionKey,
  PlatformAuditActionType,
  PlatformOverviewResponse,
  PlatformTenantSummary,
  SubscriptionPlanId,
  SubscriptionStatus,
  TenantStatus,
} from '../types/pettycash.ts';
import { formatDateTime, formatIDR } from '../utils/formatters.ts';
import { INDUSTRY_PRESETS } from '../utils/logic/industryPresets.ts';
import { SAAS_PLANS } from '../utils/subscriptionPlans.ts';
import { TablePagination } from './ui/TablePagination.tsx';

interface SuperAdminViewProps {
  activeImpersonation: ImpersonationSessionInfo | null;
  onImpersonationStarted: (payload: {
    impersonation: ImpersonationSessionInfo;
    permissions: PermissionKey[];
    snapshot: AppStateSnapshot;
  }) => void;
  onStopImpersonation: () => Promise<void>;
}

const TENANT_STATUS_META: Record<
  TenantStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Aktif',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  suspended: {
    label: 'Suspended',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  archived: {
    label: 'Diarsipkan',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const SUB_STATUS_META: Record<SubscriptionStatus, string> = {
  trialing: 'Trial',
  active: 'Aktif',
  grace: 'Masa Tenggang',
  expired: 'Kedaluwarsa',
  canceled: 'Dibatalkan',
};

const AUDIT_ACTION_META: Record<
  PlatformAuditActionType,
  { label: string; className: string }
> = {
  tenant_created: {
    label: 'Tenant Baru',
    className: 'bg-[#f6f9ff] text-[#1434cb] border-[#1434cb]/25',
  },
  tenant_updated: {
    label: 'Ubah Tenant',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  tenant_suspended: {
    label: 'Suspend',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  tenant_reactivated: {
    label: 'Aktifkan',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  tenant_archived: {
    label: 'Arsip',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  tenant_plan_overridden: {
    label: 'Override Paket',
    className: 'bg-[#f6f9ff] text-[#1434cb] border-[#1434cb]/25',
  },
  tenant_trial_extended: {
    label: 'Extend Trial',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  impersonation_started: {
    label: 'Impersonate',
    className: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  impersonation_stopped: {
    label: 'Selesai Audit',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  impersonation_write_blocked: {
    label: 'Tulis Diblokir',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function SuperAdminView({
  activeImpersonation,
  onImpersonationStarted,
  onStopImpersonation,
}: SuperAdminViewProps) {
  const [overview, setOverview] = useState<PlatformOverviewResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [subTab, setSubTab] = useState<'tenants' | 'audit'>('tenants');

  // Tenant table filters & pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TenantStatus>('all');
  const [planFilter, setPlanFilter] = useState<'all' | SubscriptionPlanId>(
    'all'
  );
  const [tenantPage, setTenantPage] = useState(1);
  const [tenantPageSize, setTenantPageSize] = useState(10);

  // Audit table filters & pagination
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<
    'all' | PlatformAuditActionType
  >('all');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(15);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [manageTarget, setManageTarget] =
    useState<PlatformTenantSummary | null>(null);
  const [impersonateTarget, setImpersonateTarget] =
    useState<PlatformTenantSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Create form state
  const [newName, setNewName] = useState('');
  const [newIndustry, setNewIndustry] = useState<IndustryPresetId>('general');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newPlan, setNewPlan] = useState<SubscriptionPlanId>('pro');
  const [newCycle, setNewCycle] = useState<BillingCycle>('monthly');
  const [newSubStatus, setNewSubStatus] =
    useState<SubscriptionStatus>('trialing');
  const [newTrialDays, setNewTrialDays] = useState(14);
  const [newSeedSample, setNewSeedSample] = useState(false);
  const [newNotes, setNewNotes] = useState('');

  // Manage form state
  const [editName, setEditName] = useState('');
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerEmail, setEditOwnerEmail] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPlan, setEditPlan] = useState<SubscriptionPlanId>('pro');
  const [editCycle, setEditCycle] = useState<BillingCycle>('monthly');
  const [editSubStatus, setEditSubStatus] =
    useState<SubscriptionStatus>('trialing');
  const [editStatus, setEditStatus] = useState<TenantStatus>('active');
  const [editSuspendReason, setEditSuspendReason] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  // Impersonate form state
  const [impReason, setImpReason] = useState('');
  const [impTtl, setImpTtl] = useState(60);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await pettycashApi.superadmin.getOverview();
      setOverview(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memuat data konsol Super Admin.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const openManageModal = (t: PlatformTenantSummary) => {
    setManageTarget(t);
    setEditName(t.name);
    setEditOwnerName(t.ownerName);
    setEditOwnerEmail(t.ownerEmail === '-' ? '' : t.ownerEmail);
    setEditCity(t.city ?? '');
    setEditPlan(t.planId);
    setEditCycle(t.billingCycle);
    setEditSubStatus(t.subscriptionStatus);
    setEditStatus(t.status);
    setEditSuspendReason(t.suspendedReason ?? '');
    setEditNotes(t.notes ?? '');
    setEditReason('');
    setModalError('');
  };

  const openImpersonateModal = (t: PlatformTenantSummary) => {
    setImpersonateTarget(t);
    setImpReason('');
    setImpTtl(60);
    setModalError('');
  };

  const resetCreateForm = () => {
    setNewName('');
    setNewIndustry('general');
    setNewOwnerName('');
    setNewOwnerEmail('');
    setNewCity('');
    setNewPlan('pro');
    setNewCycle('monthly');
    setNewSubStatus('trialing');
    setNewTrialDays(14);
    setNewSeedSample(false);
    setNewNotes('');
    setModalError('');
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError('');
    try {
      const res = await pettycashApi.superadmin.createTenant({
        name: newName,
        industryPreset: newIndustry,
        ownerName: newOwnerName,
        ownerEmail: newOwnerEmail,
        city: newCity || undefined,
        planId: newPlan,
        billingCycle: newCycle,
        subscriptionStatus: newSubStatus,
        trialDays: newTrialDays,
        seedSampleData: newSeedSample,
        notes: newNotes || undefined,
      });
      setOverview(res.overview);
      setCreateOpen(false);
      resetCreateForm();
      setNotice(`Tenant ${res.tenant.code} (${res.tenant.name}) berhasil dibuat.`);
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Gagal membuat tenant baru.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveManage = async (
    e: React.FormEvent,
    extendTrialDays?: number
  ) => {
    e.preventDefault();
    if (!manageTarget) return;
    setSubmitting(true);
    setModalError('');
    try {
      const res = await pettycashApi.superadmin.updateTenant(manageTarget.id, {
        name: editName,
        ownerName: editOwnerName,
        ownerEmail: editOwnerEmail || undefined,
        city: editCity,
        notes: editNotes,
        status: editStatus,
        suspendedReason:
          editStatus === 'suspended' ? editSuspendReason : undefined,
        planId: editPlan,
        billingCycle: editCycle,
        subscriptionStatus: editSubStatus,
        ...(extendTrialDays ? { extendTrialDays } : {}),
        reason: editReason || undefined,
      });
      setOverview(res.overview);
      setManageTarget(null);
      setNotice(
        extendTrialDays
          ? `Trial tenant ${res.tenant.name} diperpanjang +${extendTrialDays} hari.`
          : `Pengaturan tenant ${res.tenant.name} berhasil disimpan.`
      );
    } catch (err) {
      setModalError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memperbarui pengaturan tenant.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impersonateTarget) return;
    setSubmitting(true);
    setModalError('');
    try {
      const res = await pettycashApi.superadmin.startImpersonation(
        impersonateTarget.id,
        { reason: impReason, ttlMinutes: impTtl }
      );
      setImpersonateTarget(null);
      onImpersonationStarted({
        impersonation: res.impersonation,
        permissions: res.permissions,
        snapshot: res.snapshot,
      });
    } catch (err) {
      setModalError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memulai impersonate read-only.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTenants = useMemo(() => {
    const list = overview?.tenants ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (planFilter !== 'all' && t.planId !== planFilter) return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        (t.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [overview?.tenants, search, statusFilter, planFilter]);

  const safeTenantPage = Math.min(
    tenantPage,
    Math.max(1, Math.ceil(filteredTenants.length / tenantPageSize))
  );
  const paginatedTenants = useMemo(() => {
    const start = (safeTenantPage - 1) * tenantPageSize;
    return filteredTenants.slice(start, start + tenantPageSize);
  }, [filteredTenants, safeTenantPage, tenantPageSize]);

  const filteredAuditLogs = useMemo(() => {
    const list = overview?.auditLogs ?? [];
    const q = auditSearch.trim().toLowerCase();
    return list.filter((log) => {
      if (auditActionFilter !== 'all' && log.actionType !== auditActionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.tenantCode.toLowerCase().includes(q) ||
        log.tenantName.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        (log.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [overview?.auditLogs, auditSearch, auditActionFilter]);

  const safeAuditPage = Math.min(
    auditPage,
    Math.max(1, Math.ceil(filteredAuditLogs.length / auditPageSize))
  );
  const paginatedAuditLogs = useMemo(() => {
    const start = (safeAuditPage - 1) * auditPageSize;
    return filteredAuditLogs.slice(start, start + auditPageSize);
  }, [filteredAuditLogs, safeAuditPage, auditPageSize]);

  const presetLabelMap = useMemo(
    () => new Map(INDUSTRY_PRESETS.map((p) => [p.id, p.shortLabel])),
    []
  );

  if (loading && !overview) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Memuat konsol Platform Super Admin...
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
        <AlertTriangle className="h-8 w-8 text-red-600 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-900">{error}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[#1434cb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173be8]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Coba Lagi
        </button>
      </div>
    );
  }

  const kpis = overview!.kpis;
  const isImpersonating = Boolean(activeImpersonation);

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1434cb] mb-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Platform Control Center
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            Super Admin — Kontrol Multi-Tenant &amp; Impersonate Read-Only
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pantau seluruh workspace bisnis, atur status aktif/suspend, override
            paket langganan, dan audit tenant secara aman dalam mode baca-saja.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          <button
            type="button"
            disabled={isImpersonating}
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
            title={
              isImpersonating
                ? 'Keluar dari mode impersonate terlebih dahulu untuk membuat tenant baru'
                : 'Tambah workspace tenant baru'
            }
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1434cb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Tenant Baru
          </button>
        </div>
      </div>

      {isImpersonating && activeImpersonation && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <Lock className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
            <p>
              Anda sedang dalam mode{' '}
              <strong>Impersonate Read-Only</strong> pada tenant{' '}
              <strong>
                {activeImpersonation.tenantCode} ·{' '}
                {activeImpersonation.tenantName}
              </strong>
              . Kontrol ubah/buat tenant dikunci sementara sampai Anda keluar
              dari sesi impersonate.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onStopImpersonation()}
            className="shrink-0 rounded-[6px] bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Keluar Impersonate
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Tutup notifikasi"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Tenant</span>
            <Building2 className="h-4 w-4 text-[#1434cb]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {kpis.totalTenants}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            <span className="text-emerald-700 font-semibold">
              {kpis.activeTenants} aktif
            </span>
            {kpis.suspendedTenants > 0 && (
              <>
                {' · '}
                <span className="text-red-600 font-semibold">
                  {kpis.suspendedTenants} suspended
                </span>
              </>
            )}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Estimasi MRR</span>
            <Wallet className="h-4 w-4 text-[#1434cb]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatIDR(kpis.estimatedMrr)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {kpis.paidTenants} berbayar · {kpis.trialingTenants} trial aktif
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Kas Dikelola</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatIDR(kpis.totalManagedBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Akumulasi saldo brankas lintas tenant
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Aktivitas Bulan Ini</span>
            <History className="h-4 w-4 text-[#1434cb]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {kpis.totalMonthlyRequests.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            pengajuan · {kpis.totalUsersAcrossTenants} user aktif
          </p>
        </div>
      </div>

      {/* Sub-tab switcher */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab('tenants')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            subTab === 'tenants'
              ? 'border-[#1434cb] text-[#1434cb]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Daftar Tenant ({overview!.tenants.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            subTab === 'audit'
              ? 'border-[#1434cb] text-[#1434cb]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Audit Log Platform ({overview!.auditLogs.length})
        </button>
      </div>

      {subTab === 'tenants' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setTenantPage(1);
                }}
                placeholder="Cari kode, nama tenant, PIC, email, atau kota..."
                className="w-full rounded-[6px] border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:border-[#1434cb] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | TenantStatus);
                  setTenantPage(1);
                }}
                aria-label="Filter status tenant"
                className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="suspended">Suspended</option>
                <option value="archived">Diarsipkan</option>
              </select>
              <select
                value={planFilter}
                onChange={(e) => {
                  setPlanFilter(e.target.value as 'all' | SubscriptionPlanId);
                  setTenantPage(1);
                }}
                aria-label="Filter paket langganan"
                className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
              >
                <option value="all">Semua Paket</option>
                {SAAS_PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredTenants.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Tidak ada tenant yang cocok dengan filter pencarian.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-3 whitespace-nowrap">Kode</th>
                    <th className="py-3 px-3 whitespace-nowrap">Nama Tenant</th>
                    <th className="py-3 px-3 whitespace-nowrap">Industri</th>
                    <th className="py-3 px-3 whitespace-nowrap">Owner / PIC</th>
                    <th className="py-3 px-3 whitespace-nowrap">Paket</th>
                    <th className="py-3 px-3 whitespace-nowrap">Langganan</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      User
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Klaim/Bln
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Saldo Kas
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedTenants.map((t) => {
                    const st = TENANT_STATUS_META[t.status];
                    const isCurrentImp =
                      activeImpersonation?.tenantId === t.id;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                          {t.code}
                        </td>
                        <td
                          className="py-3 px-3 font-medium text-slate-900 max-w-[200px] truncate"
                          title={`${t.name} (${t.slug})${t.city ? ` · ${t.city}` : ''}${t.isPrimary ? ' — Tenant Utama' : ''}`}
                        >
                          {t.name}
                          {t.isPrimary && (
                            <span className="ml-1.5 inline-block rounded-[4px] border border-[#1434cb]/25 bg-[#f6f9ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#1434cb] align-middle">
                              UTAMA
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {presetLabelMap.get(t.industryPreset) ??
                            t.industryPreset}
                        </td>
                        <td
                          className="py-3 px-3 text-xs text-slate-700 max-w-[160px] truncate"
                          title={`${t.ownerName} (${t.ownerEmail})`}
                        >
                          {t.ownerName}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold uppercase text-slate-800 whitespace-nowrap">
                          {t.planId}
                        </td>
                        <td
                          className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap"
                          title={`Siklus: ${t.billingCycle === 'annual' ? 'Tahunan' : 'Bulanan'} · Trial s/d ${t.trialEndsAt.slice(0, 10)}`}
                        >
                          {SUB_STATUS_META[t.subscriptionStatus]}
                        </td>
                        <td className="py-3 px-3 text-right text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {t.activeUsers}
                        </td>
                        <td
                          className="py-3 px-3 text-right text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap"
                          title={`Total klaim: ${t.totalRequests} · Pending: ${t.pendingRequests} · Kasbon aktif: ${t.activeKasbonCount}`}
                        >
                          {t.monthlyRequests}
                        </td>
                        <td className="py-3 px-3 text-right text-xs font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatIDR(t.totalCashBalance)}
                        </td>
                        <td
                          className="py-3 px-3 whitespace-nowrap"
                          title={t.suspendedReason || undefined}
                        >
                          <span
                            className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${st.className}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isCurrentImp ? (
                              <button
                                type="button"
                                onClick={() => void onStopImpersonation()}
                                className="inline-flex items-center gap-1 rounded-[6px] bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                              >
                                <X className="h-3.5 w-3.5" />
                                Keluar
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isImpersonating}
                                onClick={() => openImpersonateModal(t)}
                                title="Masuk melihat dashboard tenant ini dalam mode baca-saja (read-only)"
                                className="inline-flex items-center gap-1 rounded-[6px] border border-[#1434cb]/40 bg-[#f6f9ff] px-2.5 py-1.5 text-xs font-semibold text-[#1434cb] hover:bg-[#1434cb] hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Impersonate
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isImpersonating}
                              onClick={() => openManageModal(t)}
                              title="Kelola status, paket, dan trial tenant"
                              className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Settings2 className="h-3.5 w-3.5" />
                              Kelola
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <TablePagination
            totalItems={filteredTenants.length}
            page={safeTenantPage}
            pageSize={tenantPageSize}
            onPageChange={setTenantPage}
            onPageSizeChange={setTenantPageSize}
            itemLabel="tenant"
          />
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(1);
                }}
                placeholder="Cari tenant, aktor, ringkasan, atau alasan..."
                className="w-full rounded-[6px] border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:border-[#1434cb] focus:outline-none"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => {
                setAuditActionFilter(
                  e.target.value as 'all' | PlatformAuditActionType
                );
                setAuditPage(1);
              }}
              aria-label="Filter jenis aksi audit platform"
              className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua Aksi</option>
              {(
                Object.keys(AUDIT_ACTION_META) as PlatformAuditActionType[]
              ).map((key) => (
                <option key={key} value={key}>
                  {AUDIT_ACTION_META[key].label}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            {filteredAuditLogs.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Belum ada catatan audit platform yang cocok.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-3 whitespace-nowrap">Waktu</th>
                    <th className="py-3 px-3 whitespace-nowrap">Aksi</th>
                    <th className="py-3 px-3 whitespace-nowrap">Tenant</th>
                    <th className="py-3 px-3 whitespace-nowrap">Super Admin</th>
                    <th className="py-3 px-3 whitespace-nowrap">Ringkasan</th>
                    <th className="py-3 px-3 whitespace-nowrap">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAuditLogs.map((log) => {
                    const meta = AUDIT_ACTION_META[log.actionType];
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td
                          className="py-3 px-3 text-xs tabular-nums text-slate-600 whitespace-nowrap"
                          title={log.timestamp}
                        >
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td
                          className="py-3 px-3 text-xs font-medium text-slate-900 max-w-[160px] truncate whitespace-nowrap"
                          title={`${log.tenantCode} · ${log.tenantName}`}
                        >
                          <span className="font-mono text-[#1434cb] mr-1">
                            {log.tenantCode}
                          </span>
                          {log.tenantName}
                        </td>
                        <td
                          className="py-3 px-3 text-xs text-slate-700 max-w-[140px] truncate whitespace-nowrap"
                          title={`${log.actorName} (${log.actorEmail})`}
                        >
                          {log.actorName}
                        </td>
                        <td
                          className="py-3 px-3 text-xs text-slate-700 max-w-[280px] truncate"
                          title={log.summary}
                        >
                          {log.summary}
                        </td>
                        <td
                          className="py-3 px-3 text-xs text-slate-500 max-w-[180px] truncate"
                          title={log.reason || '-'}
                        >
                          {log.reason || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <TablePagination
            totalItems={filteredAuditLogs.length}
            page={safeAuditPage}
            pageSize={auditPageSize}
            pageSizeOptions={[10, 15, 25, 50]}
            onPageChange={setAuditPage}
            onPageSizeChange={setAuditPageSize}
            itemLabel="log audit"
          />
        </section>
      )}

      {/* Modal: Create Tenant */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-tenant-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3
                id="create-tenant-title"
                className="text-base font-bold text-slate-900"
              >
                Buat Tenant Workspace Baru
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup modal"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTenant} className="p-5 space-y-4">
              {modalError && (
                <div className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Perusahaan / Tenant *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: CV Kopi Nusantara Jaya"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Owner / PIC *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                    placeholder="Budi Santoso"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Owner / PIC *
                  </label>
                  <input
                    type="email"
                    required
                    value={newOwnerEmail}
                    onChange={(e) => setNewOwnerEmail(e.target.value)}
                    placeholder="owner@perusahaan.co.id"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Industri Preset
                  </label>
                  <select
                    value={newIndustry}
                    onChange={(e) =>
                      setNewIndustry(e.target.value as IndustryPresetId)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    {INDUSTRY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kota (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="Jakarta Selatan"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Paket Awal
                  </label>
                  <select
                    value={newPlan}
                    onChange={(e) =>
                      setNewPlan(e.target.value as SubscriptionPlanId)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    {SAAS_PLANS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Langganan
                  </label>
                  <select
                    value={newSubStatus}
                    onChange={(e) =>
                      setNewSubStatus(e.target.value as SubscriptionStatus)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    <option value="trialing">Trial</option>
                    <option value="active">Aktif (Berbayar)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Siklus Tagihan
                  </label>
                  <select
                    value={newCycle}
                    onChange={(e) =>
                      setNewCycle(e.target.value as BillingCycle)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    <option value="monthly">Bulanan</option>
                    <option value="annual">Tahunan (Hemat 20%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Durasi Trial (Hari)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={newTrialDays}
                    onChange={(e) => setNewTrialDays(Number(e.target.value))}
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSeedSample}
                      onChange={(e) => setNewSeedSample(e.target.checked)}
                      className="rounded border-slate-300 accent-[#1434cb]"
                    />
                    <span>
                      Isi starter data contoh (divisi, kategori, &amp; transaksi
                      sandbox untuk demo/uji impersonate)
                    </span>
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan Internal Platform
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Contoh: Onboarding batch Q4, PIC sales Rina"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-[6px] border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] disabled:opacity-50"
                >
                  {submitting ? 'Membuat...' : 'Simpan Tenant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage / Override Tenant */}
      {manageTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-tenant-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3
                  id="manage-tenant-title"
                  className="text-base font-bold text-slate-900"
                >
                  Kelola Tenant · {manageTarget.code}
                </h3>
                <p className="text-xs text-slate-500">{manageTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setManageTarget(null)}
                aria-label="Tutup modal"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleSaveManage(e)}
              className="p-5 space-y-4 overflow-y-auto"
            >
              {modalError && (
                <div className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Tenant
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner / PIC
                  </label>
                  <input
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email PIC
                  </label>
                  <input
                    type="email"
                    value={editOwnerEmail}
                    onChange={(e) => setEditOwnerEmail(e.target.value)}
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Override Paket
                  </label>
                  <select
                    value={editPlan}
                    onChange={(e) =>
                      setEditPlan(e.target.value as SubscriptionPlanId)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    {SAAS_PLANS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Langganan
                  </label>
                  <select
                    value={editSubStatus}
                    onChange={(e) =>
                      setEditSubStatus(e.target.value as SubscriptionStatus)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    <option value="trialing">Trial</option>
                    <option value="active">Aktif</option>
                    <option value="grace">Masa Tenggang</option>
                    <option value="expired">Kedaluwarsa</option>
                    <option value="canceled">Dibatalkan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Siklus Tagihan
                  </label>
                  <select
                    value={editCycle}
                    onChange={(e) =>
                      setEditCycle(e.target.value as BillingCycle)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                  >
                    <option value="monthly">Bulanan</option>
                    <option value="annual">Tahunan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Tenant
                  </label>
                  <select
                    value={editStatus}
                    disabled={manageTarget.isPrimary}
                    onChange={(e) =>
                      setEditStatus(e.target.value as TenantStatus)
                    }
                    className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="active">Aktif</option>
                    <option value="suspended">Suspended</option>
                    <option value="archived">Diarsipkan</option>
                  </select>
                  {manageTarget.isPrimary && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tenant utama tidak dapat di-suspend.
                    </p>
                  )}
                </div>
              </div>

              {editStatus === 'suspended' && !manageTarget.isPrimary && (
                <div>
                  <label className="block text-xs font-semibold text-red-700 mb-1">
                    Alasan Suspend Tenant *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={240}
                    value={editSuspendReason}
                    onChange={(e) => setEditSuspendReason(e.target.value)}
                    placeholder="Contoh: Tagihan lewat jatuh tempo > 14 hari"
                    className="w-full rounded-[6px] border border-red-300 bg-red-50/40 px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                  />
                </div>
              )}

              {/* Quick trial extend buttons */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-800 mb-1.5">
                  Perpanjang Trial Cepat
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {[7, 14, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      disabled={submitting}
                      onClick={(e) =>
                        void handleSaveManage(
                          e as unknown as React.FormEvent,
                          days
                        )
                      }
                      className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#1434cb] hover:bg-[#f6f9ff] disabled:opacity-50"
                    >
                      +{days} Hari Trial
                    </button>
                  ))}
                  <span className="text-[11px] text-slate-500">
                    Saat ini s/d {manageTarget.trialEndsAt.slice(0, 10)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kota
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Internal
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Perubahan (untuk Audit Log)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Contoh: Tiket support #412 — aktivasi manual transfer BCA"
                  className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                {!manageTarget.isPrimary ? (
                  manageTarget.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => setEditStatus('suspended')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Tandai Suspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditStatus('active')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      Aktifkan Kembali
                    </button>
                  )
                ) : (
                  <span />
                )}
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setManageTarget(null)}
                    className="rounded-[6px] border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Start Read-Only Impersonation */}
      {impersonateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="impersonate-tenant-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-amber-50/70">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-amber-800" />
                <h3
                  id="impersonate-tenant-title"
                  className="text-base font-bold text-slate-900"
                >
                  Impersonate Read-Only
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImpersonateTarget(null)}
                aria-label="Tutup modal"
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleStartImpersonate} className="p-5 space-y-4">
              {modalError && (
                <div className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <p className="font-mono text-[#1434cb] font-semibold">
                  {impersonateTarget.code}
                </p>
                <p className="font-bold text-slate-900 text-sm">
                  {impersonateTarget.name}
                </p>
                <p className="text-slate-500 mt-0.5">
                  Owner: {impersonateTarget.ownerName} (
                  {impersonateTarget.ownerEmail})
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-amber-700" />
                  Proteksi Baca-Saja (Server-Enforced)
                </p>
                <p className="text-amber-900 leading-relaxed">
                  Selama sesi berlangsung, Anda hanya dapat melihat data,
                  laporan, dan log tenant. Seluruh aksi ubah, setujui, tolak,
                  top-up, dan hapus diblokir di UI maupun di server, dan sesi
                  ini dicatat ke Audit Log Platform.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Audit / Tiket Support *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={240}
                  value={impReason}
                  onChange={(e) => setImpReason(e.target.value)}
                  placeholder="Contoh: Investigasi selisih opname kas tiket #208"
                  className="w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Batas Waktu Sesi (Auto-Expire)
                </label>
                <select
                  value={impTtl}
                  onChange={(e) => setImpTtl(Number(e.target.value))}
                  className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1434cb] focus:outline-none"
                >
                  <option value={15}>15 menit</option>
                  <option value={30}>30 menit</option>
                  <option value={60}>60 menit (Default)</option>
                  <option value={120}>120 menit (Maksimum)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setImpersonateTarget(null)}
                  className="rounded-[6px] border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {submitting ? 'Masuk...' : 'Masuk Mode Read-Only'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
