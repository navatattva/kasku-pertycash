import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  AuthUserPublic,
  ClosedPeriodRecord,
  DepartmentMetrics,
  DownPaymentRecord,
  DownPaymentStatus,
  FraudGuardConfig,
  MasterCategory,
  MasterEmployee,
  MasterVehicle,
  PermissionKey,
  PettyCashRequest,
} from '../types/pettycash.ts';
import { formatIDR, formatShortDate } from '../utils/formatters.ts';
import { hasPermission, isPeriodClosed } from '../utils/pettycashLogic.ts';
import { CreateKasbonModal } from './downPayments/CreateKasbonModal.tsx';
import { KasbonDecisionModal } from './downPayments/KasbonDecisionModal.tsx';
import { KasbonReceiptModal } from './downPayments/KasbonReceiptModal.tsx';
import { SettleKasbonModal } from './downPayments/SettleKasbonModal.tsx';
import {
  diffDays,
  DP_STATUS_LABELS,
  type CreateDownPaymentFn,
  type DecideDownPaymentFn,
  type SettleDownPaymentFn,
} from './downPayments/dpShared.ts';
import { TablePagination } from './ui/TablePagination.tsx';

interface DownPaymentsViewProps {
  downPayments: DownPaymentRecord[];
  metrics: DepartmentMetrics[];
  employees: MasterEmployee[];
  categories: MasterCategory[];
  vehicles: MasterVehicle[];
  requests: PettyCashRequest[];
  closedPeriods: ClosedPeriodRecord[];
  fraudGuard: FraudGuardConfig;
  userPermissions: readonly PermissionKey[];
  currentUser: AuthUserPublic;
  currentRoleName: string;
  serverTime: string;
  assetTrackingEnabled?: boolean;
  assetLabel?: string;
  initialVerifyDpId?: string | null;
  onConsumeVerifyDp?: () => void;
  onCreateDownPayment: CreateDownPaymentFn;
  onDecideDownPayment: DecideDownPaymentFn;
  onSettleDownPayment: SettleDownPaymentFn;
}

export function DownPaymentsView({
  downPayments,
  metrics,
  employees,
  categories,
  vehicles,
  closedPeriods,
  fraudGuard,
  userPermissions,
  currentUser,
  currentRoleName,
  serverTime,
  assetTrackingEnabled = false,
  assetLabel = 'Aset & Unit',
  initialVerifyDpId = null,
  onConsumeVerifyDp,
  onCreateDownPayment,
  onDecideDownPayment,
  onSettleDownPayment,
}: DownPaymentsViewProps) {
  const todayDate = (serverTime || new Date().toISOString()).slice(0, 10);
  const currentMonthKey = todayDate.slice(0, 7);
  const lockedCurrentMonth = isPeriodClosed(currentMonthKey, closedPeriods);

  const canCreateDp = hasPermission(userPermissions, 'down_payments:create');
  const canDecideDp = hasPermission(userPermissions, 'down_payments:decide');
  const canSettleDp = hasPermission(userPermissions, 'down_payments:settle');

  const [statusFilter, setStatusFilter] = useState<'all' | DownPaymentStatus>(
    'all'
  );
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [settleTarget, setSettleTarget] = useState<DownPaymentRecord | null>(
    null
  );
  const [decisionTarget, setDecisionTarget] = useState<{
    dp: DownPaymentRecord;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [previewDp, setPreviewDp] = useState<DownPaymentRecord | null>(null);
  const [openedFromQrLink, setOpenedFromQrLink] = useState(false);
  const [missingVerifyId, setMissingVerifyId] = useState<string | null>(null);

  const deptMap = useMemo(
    () => new Map(metrics.map((m) => [m.department.id, m.department])),
    [metrics]
  );

  useEffect(() => {
    if (!initialVerifyDpId) return;
    const match = downPayments.find(
      (dp) => dp.id === initialVerifyDpId || dp.dpNumber === initialVerifyDpId
    );
    if (match) {
      setStatusFilter('all');
      setPreviewDp(match);
      setOpenedFromQrLink(true);
      setMissingVerifyId(null);
    } else {
      setMissingVerifyId(initialVerifyDpId);
    }
  }, [initialVerifyDpId, downPayments]);

  // KPI computations
  const openDps = downPayments.filter((dp) => dp.status === 'open');
  const openTotal = openDps.reduce((s, dp) => s + dp.requestedAmount, 0);
  const overdueDps = openDps.filter((dp) => dp.dueDate < todayDate);
  const overdueTotal = overdueDps.reduce((s, dp) => s + dp.requestedAmount, 0);
  const pendingDps = downPayments.filter(
    (dp) => dp.status === 'pending_director'
  );
  const pendingTotal = pendingDps.reduce((s, dp) => s + dp.requestedAmount, 0);
  const settledThisMonth = downPayments.filter(
    (dp) =>
      dp.status === 'settled' &&
      dp.settlement?.settledAt.startsWith(currentMonthKey)
  );
  const settledActualTotal = settledThisMonth.reduce(
    (s, dp) => s + (dp.settlement?.actualAmount ?? 0),
    0
  );

  const filteredDps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return downPayments.filter((dp) => {
      if (statusFilter !== 'all' && dp.status !== statusFilter) return false;
      if (deptFilter !== 'all' && dp.departmentId !== deptFilter) return false;
      if (q) {
        const deptName = deptMap.get(dp.departmentId)?.name ?? '';
        return (
          dp.dpNumber.toLowerCase().includes(q) ||
          dp.requesterName.toLowerCase().includes(q) ||
          dp.title.toLowerCase().includes(q) ||
          dp.category.toLowerCase().includes(q) ||
          deptName.toLowerCase().includes(q) ||
          (dp.settlement?.receiptRef ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [downPayments, statusFilter, deptFilter, search, deptMap]);

  const totalPages = Math.max(1, Math.ceil(filteredDps.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedDps = useMemo(
    () => filteredDps.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredDps, safePage, pageSize]
  );

  const filterTabs: {
    id: 'all' | DownPaymentStatus;
    label: string;
    count: number;
  }[] = [
    { id: 'all', label: 'Semua Kasbon', count: downPayments.length },
    {
      id: 'pending_director',
      label: 'Menunggu Approval',
      count: pendingDps.length,
    },
    { id: 'open', label: 'Open (Belum Realisasi)', count: openDps.length },
    {
      id: 'settled',
      label: 'Sudah Realisasi',
      count: downPayments.filter((d) => d.status === 'settled').length,
    },
    {
      id: 'rejected',
      label: 'Ditolak',
      count: downPayments.filter((d) => d.status === 'rejected').length,
    },
  ];

  return (
    <div className="space-y-6">
      {lockedCurrentMonth && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
          <span>
            <strong>Periode {lockedCurrentMonth.monthKey} Terkunci:</strong>{' '}
            Pengajuan, persetujuan, dan realisasi kasbon baru diblokir hingga
            kunci periode dibuka oleh otorisator di menu Tutup Kas &amp; Periode.
          </span>
        </div>
      )}

      {missingVerifyId && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-center justify-between gap-3"
        >
          <span>
            Tautan verifikasi QR tidak menemukan data kasbon dengan ID{' '}
            <strong className="font-mono">{missingVerifyId}</strong>.
          </span>
          <button
            type="button"
            onClick={() => {
              setMissingVerifyId(null);
              onConsumeVerifyDp?.();
            }}
            className="font-semibold text-rose-700 hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section aria-label="Ringkasan Kasbon & Realisasi">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Kasbon Belum Realisasi (Open)</span>
              <Banknote className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {formatIDR(openTotal)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {openDps.length} karyawan memegang uang muka aktif
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Lewat Jatuh Tempo Struk</span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  overdueDps.length > 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              />
            </div>
            <p
              className={`mt-2 font-mono tabular-nums text-2xl font-semibold ${
                overdueDps.length > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {overdueDps.length} Kasbon
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {overdueDps.length > 0
                ? `Nilai tertunggak ${formatIDR(overdueTotal)}`
                : 'Semua kasbon aktif masih dalam batas waktu'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Menunggu Approval Direktur</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {pendingDps.length} Pengajuan
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              Dana ditahan {formatIDR(pendingTotal)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Realisasi Struk Bulan Ini</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {formatIDR(settledActualTotal)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {settledThisMonth.length} kasbon telah dipertanggungjawabkan
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & Primary CTA */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#f6f9ff] text-[#1434cb] ring-1 ring-[#1434cb]/25'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter divisi kasbon"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
          >
            <option value="all">Semua Divisi</option>
            {metrics.map((m) => (
              <option key={m.department.id} value={m.department.id}>
                {m.department.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari no, pemohon, keperluan..."
              aria-label="Cari kasbon"
              className="w-52 rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1434cb] focus:outline-none"
            />
          </div>

          {canCreateDp && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={Boolean(lockedCurrentMonth)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1434cb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Ajukan Kasbon</span>
            </button>
          )}
        </div>
      </div>

      {/* Down Payments Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daftar Uang Muka (Kasbon) &amp; Pertanggungjawaban Struk
            </h2>
            <p className="text-xs text-slate-500">
              Setiap karyawan hanya boleh memiliki 1 kasbon aktif hingga struk
              asli direalisasikan dan selisih kas diselesaikan.
            </p>
          </div>
        </div>

        {filteredDps.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Tidak ada data kasbon yang sesuai dengan filter saat ini.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-3 whitespace-nowrap">No. Kasbon</th>
                    <th className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-3 whitespace-nowrap">Pemohon</th>
                    <th className="py-3 px-3 whitespace-nowrap">Divisi</th>
                    <th className="py-3 px-3">Keperluan</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Uang Muka
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">Jatuh Tempo</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Realisasi
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Selisih
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Tindakan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedDps.map((dp) => {
                    const dept = deptMap.get(dp.departmentId);
                    const daysPastDue =
                      dp.status === 'open' ? diffDays(dp.dueDate, todayDate) : 0;
                    const isOverdue = dp.status === 'open' && daysPastDue > 0;
                    const st = dp.status === 'settled' ? dp.settlement : undefined;
                    return (
                      <tr key={dp.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {dp.dpNumber}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatShortDate(dp.createdAt)}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                          {dp.requesterName}
                        </td>
                        <td
                          className="py-3 px-3 text-slate-600 max-w-[130px] truncate whitespace-nowrap"
                          title={dept ? `${dept.code} — ${dept.name}` : dp.departmentId}
                        >
                          {dept?.name ?? dp.departmentId}
                        </td>
                        <td
                          className="py-3 px-3 max-w-[200px] truncate font-medium text-slate-900"
                          title={`${dp.title}${dp.vehiclePlate ? ` · ${dp.vehiclePlate}` : ''}`}
                        >
                          {dp.title}
                        </td>
                        <td
                          className="py-3 px-3 text-slate-600 max-w-[130px] truncate whitespace-nowrap"
                          title={dp.category}
                        >
                          {dp.category}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatIDR(dp.requestedAmount)}
                        </td>
                        <td
                          className={`py-3 px-3 font-mono tabular-nums whitespace-nowrap ${
                            isOverdue
                              ? 'font-semibold text-rose-700'
                              : 'text-slate-700'
                          }`}
                          title={
                            isOverdue
                              ? `Terlambat ${daysPastDue} hari`
                              : dp.status === 'open'
                              ? 'Menunggu setor struk'
                              : undefined
                          }
                        >
                          {dp.dueDate}
                          {isOverdue ? ` (-${daysPastDue}h)` : ''}
                        </td>
                        <td
                          className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap"
                          title={st ? `Ref struk: ${st.receiptRef}` : undefined}
                        >
                          {st ? formatIDR(st.actualAmount) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {st ? (
                            st.differenceType === 'refund' ? (
                              <span className="font-semibold text-emerald-700">
                                +{formatIDR(st.differenceAmount)}
                              </span>
                            ) : st.differenceType === 'reimburse' ? (
                              <span className="font-semibold text-amber-700">
                                -{formatIDR(Math.abs(st.differenceAmount))}
                              </span>
                            ) : (
                              <span className="text-slate-500">Rp 0</span>
                            )
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              dp.status === 'settled'
                                ? 'text-emerald-700'
                                : dp.status === 'open'
                                ? isOverdue
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                                : dp.status === 'pending_director'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {dp.status === 'settled' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : dp.status === 'rejected' ? (
                              <XCircle className="h-3.5 w-3.5" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            <span>{DP_STATUS_LABELS[dp.status]}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {dp.status === 'pending_director' && canDecideDp ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDecisionTarget({
                                      dp,
                                      decision: 'approve',
                                    })
                                  }
                                  aria-label={`Setujui ${dp.dpNumber}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1434cb] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173be8]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDecisionTarget({
                                      dp,
                                      decision: 'reject',
                                    })
                                  }
                                  aria-label={`Tolak ${dp.dpNumber}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            ) : dp.status === 'open' && canSettleDp ? (
                              <button
                                type="button"
                                onClick={() => setSettleTarget(dp)}
                                aria-label={`Realisasi Struk ${dp.dpNumber}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1434cb] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173be8]"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>Realisasi</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => {
                                setOpenedFromQrLink(false);
                                setPreviewDp(dp);
                              }}
                              aria-label={`QR Verifikasi & Detail ${dp.dpNumber}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {dp.settlement?.receiptImageUrl ? (
                                <ImageIcon className="h-3.5 w-3.5 text-[#1434cb]" />
                              ) : (
                                <QrCode className="h-3.5 w-3.5 text-[#1434cb]" />
                              )}
                              <span>
                                {dp.settlement?.receiptImageUrl
                                  ? 'Struk & QR'
                                  : 'QR'}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredDps.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="kasbon"
            />
          </>
        )}
      </section>

      <CreateKasbonModal
        open={createOpen}
        metrics={metrics}
        employees={employees}
        categories={categories}
        vehicles={vehicles}
        existingDownPayments={downPayments}
        todayDate={todayDate}
        assetTrackingEnabled={assetTrackingEnabled}
        assetLabel={assetLabel}
        onClose={() => setCreateOpen(false)}
        onSubmit={onCreateDownPayment}
      />

      <KasbonDecisionModal
        key={`${decisionTarget?.dp.id ?? 'none'}-${decisionTarget?.decision ?? 'none'}`}
        target={decisionTarget}
        currentUser={currentUser}
        currentRoleName={currentRoleName}
        onClose={() => setDecisionTarget(null)}
        onConfirm={onDecideDownPayment}
      />

      <SettleKasbonModal
        key={settleTarget?.id ?? 'none'}
        dp={settleTarget}
        fraudGuard={fraudGuard}
        currentUser={currentUser}
        currentRoleName={currentRoleName}
        onClose={() => setSettleTarget(null)}
        onSubmit={onSettleDownPayment}
      />

      <KasbonReceiptModal
        dp={previewDp}
        departmentName={
          previewDp
            ? deptMap.get(previewDp.departmentId)?.name ?? previewDp.departmentId
            : undefined
        }
        openedFromQrLink={openedFromQrLink}
        onClose={() => {
          setPreviewDp(null);
          setOpenedFromQrLink(false);
          onConsumeVerifyDp?.();
        }}
      />
    </div>
  );
}
