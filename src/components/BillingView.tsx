import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  BillingCycle,
  PaymentMethodId,
  PermissionKey,
  SubscriptionInvoice,
  SubscriptionPlanId,
  SubscriptionQuotaKey,
  SubscriptionUsageSummary,
  WorkspaceSubscription,
} from '../types/pettycash.ts';
import { formatDateTime, formatIDR } from '../utils/formatters.ts';
import { hasPermission } from '../utils/pettycashLogic.ts';
import {
  ANNUAL_DISCOUNT_PCT,
  calculateInvoiceAmount,
  checkQuotaAllowance,
  evaluateSubscriptionState,
  FEATURE_LABELS,
  getPlanDefinition,
  MANUAL_PAYMENT_INFO,
  PLAN_ORDER,
  QUOTA_LABELS,
  SAAS_PLANS,
  TRIAL_DURATION_DAYS,
  type PlanDefinition,
} from '../utils/subscriptionPlans.ts';
import { TablePagination } from './ui/TablePagination.tsx';

interface BillingViewProps {
  companyName: string;
  subscription: WorkspaceSubscription;
  usage: SubscriptionUsageSummary;
  userPermissions: readonly PermissionKey[];
  currentUserName: string;
  currentUserEmail: string;
  onUpdateBillingProfile: (payload: {
    billingEmail?: string;
    billingContactName?: string;
    paymentMethod?: PaymentMethodId;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCheckoutPlan: (payload: {
    planId: SubscriptionPlanId;
    billingCycle: BillingCycle;
    paymentMethod?: PaymentMethodId;
    payerName?: string;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string; invoice?: SubscriptionInvoice }>;
  onConfirmInvoice: (payload: {
    invoiceId: string;
    paymentReference?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancelInvoice: (invoiceId: string) => Promise<{ ok: boolean; error?: string }>;
}

const FEATURE_MATRIX_ORDER = [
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
] as const;

function formatShortDateId(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatLimitText(limit: number | null): string {
  return limit === null ? 'Unlimited' : limit.toLocaleString('id-ID');
}

export function BillingView({
  companyName,
  subscription,
  usage,
  userPermissions,
  currentUserName,
  currentUserEmail,
  onUpdateBillingProfile,
  onCheckoutPlan,
  onConfirmInvoice,
  onCancelInvoice,
}: BillingViewProps) {
  const canManage = hasPermission(userPermissions, 'modules:manage');
  const evaluated = useMemo(
    () => evaluateSubscriptionState(subscription),
    [subscription]
  );

  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(
    subscription.billingCycle || 'monthly'
  );
  const [checkoutPlan, setCheckoutPlan] = useState<PlanDefinition | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    subscription.paymentMethod || 'bank_transfer'
  );
  const [payerName, setPayerName] = useState(
    subscription.billingContactName || currentUserName
  );
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Confirm payment modal state
  const [confirmTarget, setConfirmTarget] =
    useState<SubscriptionInvoice | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState('');

  // Printable invoice modal state
  const [previewInvoice, setPreviewInvoice] =
    useState<SubscriptionInvoice | null>(null);
  const [copiedAccount, setCopiedAccount] = useState('');

  // Billing contact form state
  const [editingProfile, setEditingProfile] = useState(false);
  const [billingEmailInput, setBillingEmailInput] = useState(
    subscription.billingEmail || currentUserEmail
  );
  const [billingContactInput, setBillingContactInput] = useState(
    subscription.billingContactName || currentUserName
  );
  const [invSearch, setInvSearch] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState<
    'all' | 'paid' | 'pending_payment' | 'cancelled'
  >('all');
  const [invPage, setInvPage] = useState(1);
  const [invPageSize, setInvPageSize] = useState(10);

  const quotaItems = useMemo(() => {
    const keys: { key: SubscriptionQuotaKey; count: number }[] = [
      { key: 'users', count: usage.activeUsers },
      { key: 'departments', count: usage.activeDepartments },
      { key: 'monthly_requests', count: usage.monthlyRequests },
      { key: 'vendors', count: usage.activeVendors },
      { key: 'recurring_templates', count: usage.activeRecurringTemplates },
    ];
    return keys.map(({ key, count }) => ({
      key,
      label: QUOTA_LABELS[key],
      check: checkQuotaAllowance(subscription, key, count, 0),
    }));
  }, [subscription, usage]);

  const pendingInvoices = useMemo(
    () => subscription.invoices.filter((inv) => inv.status === 'pending_payment'),
    [subscription.invoices]
  );

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return subscription.invoices.filter((inv) => {
      if (invStatusFilter !== 'all' && inv.status !== invStatusFilter) {
        return false;
      }
      if (q) {
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.planName.toLowerCase().includes(q) ||
          (inv.paymentReference ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [subscription.invoices, invStatusFilter, invSearch]);

  const invTotalPages = Math.max(
    1,
    Math.ceil(filteredInvoices.length / invPageSize)
  );
  const safeInvPage = Math.min(invPage, invTotalPages);
  const pagedInvoices = useMemo(
    () =>
      filteredInvoices.slice(
        (safeInvPage - 1) * invPageSize,
        safeInvPage * invPageSize
      ),
    [filteredInvoices, safeInvPage, invPageSize]
  );

  const handleCopy = (text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedAccount(text);
        setTimeout(() => setCopiedAccount(''), 1800);
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusyAction(true);
    const res = await onUpdateBillingProfile({
      billingEmail: billingEmailInput,
      billingContactName: billingContactInput,
      paymentMethod,
    });
    setBusyAction(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal menyimpan profil penagihan.');
      return;
    }
    setEditingProfile(false);
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setErrorMsg('');
    setBusyAction(true);
    const res = await onCheckoutPlan({
      planId: checkoutPlan.id,
      billingCycle: checkoutPlan.id === 'lite' ? 'monthly' : selectedCycle,
      paymentMethod,
      payerName,
      notes: checkoutNotes,
    });
    setBusyAction(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal memproses perubahan paket.');
      return;
    }
    setCheckoutPlan(null);
    setCheckoutNotes('');
    if (res.invoice) {
      setPreviewInvoice(res.invoice);
    }
  };

  const handleConfirmPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    setErrorMsg('');
    setBusyAction(true);
    const res = await onConfirmInvoice({
      invoiceId: confirmTarget.id,
      paymentReference: paymentRefInput,
    });
    setBusyAction(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal mengonfirmasi pembayaran.');
      return;
    }
    setConfirmTarget(null);
    setPaymentRefInput('');
  };

  const handleCancelInvoiceClick = async (invoiceId: string) => {
    setErrorMsg('');
    setBusyAction(true);
    const res = await onCancelInvoice(invoiceId);
    setBusyAction(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal membatalkan invoice.');
    }
  };

  const currentRank = PLAN_ORDER.indexOf(evaluated.effectivePlanId);

  return (
    <div className="space-y-8">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            aria-label="Tutup pesan error"
            className="text-rose-600 hover:text-rose-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Current Subscription Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={`font-semibold ${
                  evaluated.isTrialActive
                    ? 'text-[#1434cb]'
                    : evaluated.isGraceActive
                      ? 'text-amber-700'
                      : evaluated.isExpiredFallback
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                }`}
              >
                {evaluated.statusLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Siklus{' '}
                {subscription.billingCycle === 'annual' ? 'Tahunan' : 'Bulanan'}
              </span>
              {pendingInvoices.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">
                    {pendingInvoices.length} invoice menunggu pembayaran
                  </span>
                </>
              )}
            </div>

            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Paket {evaluated.effectivePlan.name}
              {evaluated.isTrialActive && (
                <>
                  {' '}
                  <span className="text-sm font-medium text-slate-500">
                    (Uji Coba {subscription.trialDays || TRIAL_DURATION_DAYS}{' '}
                    Hari)
                  </span>
                </>
              )}
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-600">
              {evaluated.isTrialActive
                ? `Seluruh fitur Pro aktif hingga ${formatShortDateId(subscription.trialEndsAt)}. Pilih paket berlangganan sebelum masa uji coba berakhir agar modul tetap aktif tanpa jeda.`
                : evaluated.isGraceActive
                  ? `Masa tenggang aktif (${evaluated.daysLeftInGrace} hari tersisa). Segera konfirmasi pembayaran agar tidak turun ke paket Lite (Gratis).`
                  : evaluated.isExpiredFallback
                    ? 'Data lama Anda tetap aman dan dapat diekspor. Upgrade kapan saja untuk membuka kembali kuota & modul premium.'
                    : evaluated.effectivePlanId === 'lite'
                      ? 'Anda menggunakan paket Lite gratis selamanya. Upgrade kapan saja saat transaksi atau cabang bertambah.'
                      : `Berlangganan aktif untuk ${companyName} hingga ${formatShortDateId(subscription.currentPeriodEnd)} (${evaluated.daysLeftInPeriod} hari tersisa).`}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600 lg:items-end lg:border-t-0 lg:pt-0">
            <div className="flex items-center gap-2 text-slate-700">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium">
                {subscription.billingContactName || currentUserName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{subscription.billingEmail || currentUserEmail}</span>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setEditingProfile((prev) => !prev)}
                className="text-xs font-medium text-[#1434cb] underline-offset-4 hover:text-[#173be8] hover:underline"
              >
                {editingProfile
                  ? 'Batal ubah kontak penagihan'
                  : 'Ubah kontak & email invoice'}
              </button>
            )}
          </div>
        </div>

        {editingProfile && canManage && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3"
          >
            <div>
              <label
                htmlFor="billing-contact-name"
                className="block text-xs font-medium text-slate-700"
              >
                Nama PIC Penagihan
              </label>
              <input
                id="billing-contact-name"
                type="text"
                value={billingContactInput}
                onChange={(e) => setBillingContactInput(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1434cb] focus:outline-none"
                placeholder="Nama owner / finance"
              />
            </div>
            <div>
              <label
                htmlFor="billing-email"
                className="block text-xs font-medium text-slate-700"
              >
                Email Penerima Invoice
              </label>
              <input
                id="billing-email"
                type="email"
                value={billingEmailInput}
                onChange={(e) => setBillingEmailInput(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1434cb] focus:outline-none"
                placeholder="finance@perusahaan.id"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={busyAction}
                className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-60"
              >
                {busyAction ? 'Menyimpan...' : 'Simpan Kontak'}
              </button>
            </div>
          </form>
        )}

        {/* Usage Quota Meters */}
        <div className="mt-6 border-t border-slate-200 pt-6">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Pemakaian Kuota ({usage.monthKey})
            </h3>
            <span className="text-xs text-slate-500">
              Mengikuti batas paket {evaluated.effectivePlan.name}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {quotaItems.map(({ key, label, check }) => {
              const isUnlimited = check.limit === null;
              const isFull =
                check.limit !== null &&
                check.limit !== 0 &&
                check.current >= check.limit;
              const isLocked = check.limit === 0;
              const isNear = !isUnlimited && !isFull && check.usagePct >= 80;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700" title={label}>
                      {label}
                    </span>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${
                        isFull || isLocked
                          ? 'text-rose-700'
                          : isNear
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }`}
                    >
                      {check.current.toLocaleString('id-ID')} /{' '}
                      {isUnlimited ? '∞' : check.limit}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isUnlimited
                          ? 'w-1/4 bg-[#1434cb]/35'
                          : isFull || isLocked
                            ? 'bg-rose-600'
                            : isNear
                              ? 'bg-amber-500'
                              : 'bg-[#1434cb]'
                      }`}
                      style={
                        isUnlimited
                          ? undefined
                          : { width: `${Math.max(check.current > 0 ? 6 : 0, check.usagePct)}%` }
                      }
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isUnlimited
                      ? 'Tanpa batas'
                      : isLocked
                        ? 'Mulai paket Starter'
                        : isFull
                          ? 'Kuota penuh · perlu upgrade'
                          : `Sisa ${check.remaining} tersedia`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Plan Comparison Cards */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-bold tracking-tight text-slate-900">
              Pilih Paket UMKM
            </h3>
            <p className="text-xs text-slate-600">
              Harga transparan dalam Rupiah. Bayar tahunan lebih hemat{' '}
              {ANNUAL_DISCOUNT_PCT}% untuk seluruh paket berbayar.
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-200/70 p-1"
            role="group"
            aria-label="Pilih siklus pembayaran"
          >
            <button
              type="button"
              onClick={() => setSelectedCycle('monthly')}
              className={`rounded-[4px] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCycle === 'monthly'
                  ? 'bg-white text-[#1434cb] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setSelectedCycle('annual')}
              className={`rounded-[4px] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCycle === 'annual'
                  ? 'bg-white text-[#1434cb] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tahunan · Hemat {ANNUAL_DISCOUNT_PCT}%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {SAAS_PLANS.map((plan) => {
            const isExactActive =
              evaluated.status === 'active' &&
              evaluated.effectivePlanId === plan.id &&
              (plan.id === 'lite' || subscription.billingCycle === selectedCycle);
            const planRank = PLAN_ORDER.indexOf(plan.id);
            const pricing = calculateInvoiceAmount(plan.id, selectedCycle);
            const displayMonthly =
              selectedCycle === 'annual'
                ? plan.annualMonthlyPrice
                : plan.monthlyPrice;

            let ctaLabel = `Pilih ${plan.name}`;
            if (isExactActive) {
              ctaLabel = 'Paket Aktif Saat Ini';
            } else if (evaluated.isTrialActive && plan.id !== 'lite') {
              ctaLabel = `Aktifkan ${plan.name}`;
            } else if (plan.id === 'lite') {
              ctaLabel = 'Turun ke Lite (Gratis)';
            } else if (planRank > currentRank) {
              ctaLabel = `Upgrade ke ${plan.name}`;
            } else if (planRank === currentRank) {
              ctaLabel =
                selectedCycle === 'annual'
                  ? 'Beralih ke Tahunan'
                  : 'Beralih ke Bulanan';
            } else {
              ctaLabel = `Pindah ke ${plan.name}`;
            }

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-[6px] border p-5 transition-colors ${
                  plan.recommended
                    ? 'border-[#1434cb] border-t-[3px] border-t-[#fcc015] bg-[#f6f9ff]/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="font-display text-base font-bold text-slate-900">
                      {plan.name}
                    </h4>
                    {plan.recommended ? (
                      <span className="text-[11px] font-semibold text-[#1434cb]">
                        Paling Populer
                      </span>
                    ) : isExactActive ? (
                      <span className="text-[11px] font-semibold text-slate-600">
                        Aktif
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 min-h-[54px] text-xs leading-relaxed text-slate-600">
                    {plan.tagline}
                  </p>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <div className="flex items-baseline gap-1">
                      <span className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                        {formatIDR(displayMonthly)}
                      </span>
                      <span className="text-xs text-slate-500">/bln</span>
                    </div>
                    <p className="mt-1 min-h-[16px] text-[11px] text-slate-500 tabular-nums">
                      {plan.id === 'lite'
                        ? 'Gratis selamanya · tanpa kartu kredit'
                        : selectedCycle === 'annual'
                          ? `${formatIDR(pricing.amount)}/thn · Hemat ${formatIDR(pricing.annualSavings)}`
                          : `Hemat ${formatIDR(plan.monthlyPrice * 12 - plan.annualTotalPrice)} jika bayar tahunan`}
                    </p>
                  </div>

                  <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1434cb]" />
                        <span className="leading-snug">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={!canManage || isExactActive || busyAction}
                  onClick={() => {
                    setErrorMsg('');
                    setCheckoutPlan(plan);
                  }}
                  className={`mt-6 w-full rounded-[6px] px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                    isExactActive
                      ? 'bg-slate-100 text-slate-500'
                      : plan.recommended
                        ? 'bg-[#1434cb] text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-60'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-60'
                  }`}
                >
                  {canManage ? ctaLabel : 'Hubungi Admin / Direktur'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature & Quota Comparison Matrix */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Rincian Perbandingan Fitur &amp; Kuota
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-6 py-3 font-semibold">Fitur / Kuota</th>
                {SAAS_PLANS.map((p) => (
                  <th
                    key={p.id}
                    className={`px-4 py-3 text-center font-semibold ${
                      p.recommended ? 'text-[#1434cb]' : 'text-slate-700'
                    }`}
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(
                [
                  'users',
                  'departments',
                  'monthly_requests',
                  'vendors',
                  'recurring_templates',
                ] as SubscriptionQuotaKey[]
              ).map((qKey) => (
                <tr key={qKey} className="hover:bg-slate-50/60">
                  <td className="px-6 py-2.5 font-medium text-slate-700">
                    {QUOTA_LABELS[qKey]}
                  </td>
                  {SAAS_PLANS.map((p) => (
                    <td
                      key={p.id}
                      className="px-4 py-2.5 text-center text-slate-800 tabular-nums"
                    >
                      {p.limits[qKey] === 0
                        ? '—'
                        : formatLimitText(p.limits[qKey])}
                    </td>
                  ))}
                </tr>
              ))}
              {FEATURE_MATRIX_ORDER.map((fKey) => (
                <tr key={fKey} className="hover:bg-slate-50/60">
                  <td className="px-6 py-2.5 text-slate-700">
                    {FEATURE_LABELS[fKey]}
                  </td>
                  {SAAS_PLANS.map((p) => {
                    const included = p.features.includes(fKey);
                    return (
                      <td key={p.id} className="px-4 py-2.5 text-center">
                        {included ? (
                          <Check
                            className="mx-auto h-4 w-4 text-[#1434cb]"
                            aria-label="Termasuk"
                          />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invoice History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Riwayat Tagihan &amp; Invoice ({filteredInvoices.length})
            </h3>
            <p className="text-xs text-slate-500">
              Pembayaran via Transfer Bank / QRIS manual · Siap dihubungkan ke
              Midtrans, Xendit, atau Duitku.
            </p>
          </div>
          {subscription.invoices.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={invStatusFilter}
                onChange={(e) => {
                  setInvStatusFilter(
                    e.target.value as
                      | 'all'
                      | 'paid'
                      | 'pending_payment'
                      | 'cancelled'
                  );
                  setInvPage(1);
                }}
                aria-label="Filter status invoice"
                className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="paid">Lunas</option>
                <option value="pending_payment">Menunggu Bayar</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={invSearch}
                  onChange={(e) => {
                    setInvSearch(e.target.value);
                    setInvPage(1);
                  }}
                  placeholder="Cari no. invoice / paket..."
                  aria-label="Cari invoice"
                  className="w-48 rounded-[6px] border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1434cb] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {subscription.invoices.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-xs font-medium text-slate-700">
              Belum ada invoice tagihan
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Pilih salah satu paket berbayar di atas untuk membuat invoice
              Transfer Bank atau QRIS.
            </p>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-slate-500">
            Tidak ada invoice yang cocok dengan filter saat ini.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-5 py-3 font-semibold whitespace-nowrap">
                      No. Invoice
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Paket
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Siklus
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Metode
                    </th>
                    <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Total
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Status
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Tanggal
                    </th>
                    <th className="px-5 py-3 text-right font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-mono text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {inv.planName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {inv.billingCycle === 'annual' ? 'Tahunan' : 'Bulanan'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {inv.paymentMethod === 'qris'
                          ? 'QRIS'
                          : 'Transfer Bank'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatIDR(inv.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {inv.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Lunas
                          </span>
                        ) : inv.status === 'pending_payment' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            Menunggu Bayar
                          </span>
                        ) : (
                          <span className="text-slate-400">Dibatalkan</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDateId(inv.paidAt || inv.issuedAt)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="text-xs font-medium text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
                          >
                            Lihat
                          </button>
                          {canManage && inv.status === 'pending_payment' && (
                            <>
                              <span className="text-slate-300">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmTarget(inv);
                                  setPaymentRefInput('');
                                }}
                                className="text-xs font-semibold text-[#1434cb] underline-offset-4 hover:text-[#173be8] hover:underline"
                              >
                                Konfirmasi Bayar
                              </button>
                              <span className="text-slate-300">·</span>
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleCancelInvoiceClick(inv.id)}
                                className="text-xs font-medium text-rose-600 underline-offset-4 hover:underline"
                              >
                                Batal
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredInvoices.length}
              page={safeInvPage}
              pageSize={invPageSize}
              onPageChange={setInvPage}
              onPageSizeChange={setInvPageSize}
              itemLabel="invoice"
            />
          </>
        )}
      </section>

      {/* Checkout Modal */}
      {checkoutPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
        >
          <form
            onSubmit={handleSubmitCheckout}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="checkout-modal-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  {checkoutPlan.id === 'lite'
                    ? 'Beralih ke Paket Lite (Gratis)'
                    : `Buat Invoice · Paket ${checkoutPlan.name}`}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {checkoutPlan.id === 'lite'
                    ? 'Data transaksi & master tetap tersimpan aman.'
                    : `Siklus ${selectedCycle === 'annual' ? 'Tahunan (365 hari)' : 'Bulanan (30 hari)'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                aria-label="Tutup modal checkout"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5 text-xs">
              {checkoutPlan.id === 'lite' ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
                  <p className="font-semibold">Perhatian sebelum beralih:</p>
                  <p className="mt-1 leading-relaxed">
                    Paket Lite membatasi hingga 2 user aktif, 1 divisi/cabang,
                    25 transaksi/bulan, dan 10 vendor. Modul premium (Fraud
                    Guard, Pajak, Forecast, WhatsApp, Export Jurnal) tidak dapat
                    diaktifkan sampai Anda upgrade kembali.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
                    <span className="text-slate-600">Total Tagihan</span>
                    <span className="font-display text-xl font-bold text-slate-900 tabular-nums">
                      {formatIDR(
                        calculateInvoiceAmount(checkoutPlan.id, selectedCycle)
                          .amount
                      )}
                    </span>
                  </div>

                  <fieldset>
                    <legend className="block font-medium text-slate-700">
                      Metode Pembayaran
                    </legend>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">
                      <label className="visa-radio-option flex cursor-pointer items-start gap-2.5 rounded-[6px] px-3 py-2.5 text-left">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="bank_transfer"
                          checked={paymentMethod === 'bank_transfer'}
                          onChange={() => setPaymentMethod('bank_transfer')}
                          className="v-radio mt-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <CreditCard className="h-3.5 w-3.5 shrink-0 text-[#1434cb]" />
                            <span>Transfer Bank</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            BCA / Mandiri
                          </div>
                        </div>
                      </label>
                      <label className="visa-radio-option flex cursor-pointer items-start gap-2.5 rounded-[6px] px-3 py-2.5 text-left">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="qris"
                          checked={paymentMethod === 'qris'}
                          onChange={() => setPaymentMethod('qris')}
                          className="v-radio mt-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <QrCode className="h-3.5 w-3.5 shrink-0 text-[#1434cb]" />
                            <span>QRIS</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Semua e-wallet &amp; bank
                          </div>
                        </div>
                      </label>
                    </div>
                  </fieldset>

                  <div>
                    <label
                      htmlFor="checkout-payer"
                      className="block font-medium text-slate-700"
                    >
                      Nama Pengirim / Atas Nama
                    </label>
                    <input
                      id="checkout-payer"
                      type="text"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      required
                      className="mt-1 w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1434cb] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-notes"
                      className="block font-medium text-slate-700"
                    >
                      Catatan (opsional)
                    </label>
                    <input
                      id="checkout-notes"
                      type="text"
                      value={checkoutNotes}
                      onChange={(e) => setCheckoutNotes(e.target.value)}
                      placeholder="Contoh: Transfer dari rekening operasional"
                      className="mt-1 w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1434cb] focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="rounded-[6px] border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-60"
              >
                {busyAction
                  ? 'Memproses...'
                  : checkoutPlan.id === 'lite'
                    ? 'Ya, Beralih ke Lite'
                    : 'Buat Invoice Pembayaran'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Payment Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-invoice-title"
        >
          <form
            onSubmit={handleConfirmPaymentSubmit}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="confirm-invoice-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Konfirmasi Pembayaran
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {confirmTarget.invoiceNumber} · {confirmTarget.planName} (
                  {formatIDR(confirmTarget.amount)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                aria-label="Tutup konfirmasi pembayaran"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-6 py-5 text-xs">
              <p className="leading-relaxed text-slate-600">
                Setelah dikonfirmasi, status invoice berubah menjadi{' '}
                <strong className="text-slate-900">Lunas</strong> dan paket{' '}
                <strong className="text-slate-900">
                  {confirmTarget.planName}
                </strong>{' '}
                langsung aktif untuk seluruh pengguna workspace.
              </p>
              <div>
                <label
                  htmlFor="payment-ref-input"
                  className="block font-medium text-slate-700"
                >
                  Nomor Referensi / Bukti Transfer (opsional)
                </label>
                <input
                  id="payment-ref-input"
                  type="text"
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                  placeholder="Contoh: TRF-BCA-20261207-001"
                  className="mt-1 w-full rounded-[6px] border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1434cb] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-[6px] border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {busyAction ? 'Mengaktifkan...' : 'Konfirmasi & Aktifkan Paket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
      {previewInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-preview-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 print:hidden">
              <h3
                id="invoice-preview-title"
                className="font-display text-sm font-bold text-slate-900"
              >
                Invoice {previewInvoice.invoiceNumber}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  aria-label="Tutup preview invoice"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 px-6 py-6 text-xs text-slate-700">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="font-display text-lg font-bold text-slate-900">
                    KasKu
                  </p>
                  <p className="text-[11px] text-slate-500">
                    PT KasKu Digital Nusantara · Langganan SaaS UMKM
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {previewInvoice.invoiceNumber}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] font-semibold ${
                      previewInvoice.status === 'paid'
                        ? 'text-emerald-700'
                        : previewInvoice.status === 'pending_payment'
                          ? 'text-amber-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {previewInvoice.status === 'paid'
                      ? 'LUNAS'
                      : previewInvoice.status === 'pending_payment'
                        ? 'MENUNGGU PEMBAYARAN'
                        : 'DIBATALKAN'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] text-slate-500">Ditagihkan ke</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {companyName}
                  </p>
                  <p>{previewInvoice.payerName || currentUserName}</p>
                  <p className="text-slate-500">
                    {subscription.billingEmail || currentUserEmail}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-500">Tanggal Terbit</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {formatDateTime(previewInvoice.issuedAt)}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {previewInvoice.status === 'paid'
                      ? 'Tanggal Lunas'
                      : 'Jatuh Tempo'}
                  </p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {formatShortDateId(
                      previewInvoice.paidAt || previewInvoice.dueAt
                    )}
                  </p>
                </div>
              </div>

              <div className="border-y border-slate-200 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">
                      Langganan KasKu — Paket {previewInvoice.planName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Siklus{' '}
                      {previewInvoice.billingCycle === 'annual'
                        ? 'Tahunan (365 hari)'
                        : 'Bulanan (30 hari)'}{' '}
                      · {getPlanDefinition(previewInvoice.planId).tagline}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Periode: {formatShortDateId(previewInvoice.periodStart)} –{' '}
                      {formatShortDateId(previewInvoice.periodEnd)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold text-slate-900 tabular-nums">
                    {formatIDR(previewInvoice.amount)}
                  </p>
                </div>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-slate-900">
                  Total Pembayaran
                </span>
                <span className="font-display text-xl font-bold text-slate-900 tabular-nums">
                  {formatIDR(previewInvoice.amount)}
                </span>
              </div>

              {previewInvoice.paymentReference && (
                <p className="text-[11px] text-slate-600">
                  Referensi Pembayaran:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {previewInvoice.paymentReference}
                  </span>
                </p>
              )}

              {previewInvoice.status === 'pending_payment' && (
                <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="font-semibold text-slate-900">
                    Instruksi Pembayaran (
                    {previewInvoice.paymentMethod === 'qris'
                      ? 'QRIS'
                      : 'Transfer Bank'}
                    )
                  </p>
                  {previewInvoice.paymentMethod === 'qris' ? (
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      Scan QRIS resmi merchant{' '}
                      <strong className="text-slate-900">
                        {MANUAL_PAYMENT_INFO.qrisMerchantName}
                      </strong>{' '}
                      sebesar{' '}
                      <strong className="text-slate-900">
                        {formatIDR(previewInvoice.amount)}
                      </strong>
                      , lalu klik Konfirmasi Bayar pada riwayat tagihan.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {MANUAL_PAYMENT_INFO.bankAccounts.map((acc) => (
                        <div
                          key={acc.accountNumber}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {acc.bank}
                            </span>{' '}
                            ·{' '}
                            <span className="font-mono">
                              {acc.accountNumber}
                            </span>{' '}
                            <span className="text-slate-500">
                              a.n. {acc.accountHolder}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(acc.accountNumber)}
                            className="inline-flex items-center gap-1 text-[#1434cb] hover:text-[#173be8] hover:underline print:hidden"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedAccount === acc.accountNumber
                              ? 'Tersalin'
                              : 'Salin'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    {MANUAL_PAYMENT_INFO.note}
                  </p>
                </div>
              )}

              {canManage && previewInvoice.status === 'pending_payment' && (
                <div className="flex justify-end gap-2 pt-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewInvoice;
                      setPreviewInvoice(null);
                      setConfirmTarget(target);
                      setPaymentRefInput('');
                    }}
                    className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595]"
                  >
                    Konfirmasi Sudah Bayar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
