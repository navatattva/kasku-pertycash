import { useMemo, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Lock,
  Printer,
  Search,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import type {
  ClosedPeriodRecord,
  Department,
  DownPaymentRecord,
  MasterVehicle,
  PermissionKey,
  PettyCashRequest,
  TopUpRecord,
} from '../types/pettycash.ts';
import {
  formatDateTime,
  formatIDR,
  formatMonthLabel,
  formatShortDate,
} from '../utils/formatters.ts';
import {
  ACCOUNTING_JOURNAL_FORMATS,
  buildAccountingJournalEntries,
  generateAccountingJournalCsv,
  generateMonthlyReport,
  generateReportCsv,
  generateVehicleComparisonCsv,
  hasPermission,
  isPeriodClosed,
  summarizeVendorSpend,
} from '../utils/pettycashLogic.ts';
import type {
  AccountingJournalFormat,
  MasterCategory,
  MasterVendor,
} from '../types/pettycash.ts';
import { TablePagination } from './ui/TablePagination.tsx';

interface ReportsViewProps {
  departments: Department[];
  categories?: MasterCategory[];
  vendors?: MasterVendor[];
  vehicles: MasterVehicle[];
  requests: PettyCashRequest[];
  topUps: TopUpRecord[];
  downPayments?: DownPaymentRecord[];
  closedPeriods?: ClosedPeriodRecord[];
  defaultMonthKey: string;
  taxModuleEnabled: boolean;
  assetTrackingEnabled?: boolean;
  assetLabel?: string;
  unitLabel?: string;
  userPermissions: readonly PermissionKey[];
  onPreviewReceipt: (request: PettyCashRequest) => void;
}

function formatMomBadge(deltaAmount: number, deltaPct: number | null) {
  if (deltaAmount === 0) {
    return {
      text: 'Sama dg bulan lalu (0%)',
      tone: 'text-slate-500',
      direction: 'flat' as const,
    };
  }
  const sign = deltaAmount > 0 ? '+' : '-';
  const pctStr =
    deltaPct === null
      ? 'Baru'
      : `${deltaPct > 0 ? '+' : ''}${deltaPct}%`;
  return {
    text: `${sign}${formatIDR(Math.abs(deltaAmount))} (${pctStr})`,
    tone: deltaAmount > 0 ? 'text-rose-700' : 'text-emerald-700',
    direction: deltaAmount > 0 ? ('up' as const) : ('down' as const),
  };
}

export function ReportsView({
  departments,
  categories = [],
  vendors = [],
  vehicles,
  requests,
  topUps,
  downPayments = [],
  closedPeriods = [],
  defaultMonthKey,
  taxModuleEnabled,
  assetTrackingEnabled = false,
  assetLabel = 'Aset & Unit',
  unitLabel = 'Divisi',
  userPermissions,
  onPreviewReceipt,
}: ReportsViewProps) {
  const canExport = hasPermission(userPermissions, 'reports:export');
  const [journalFormat, setJournalFormat] =
    useState<AccountingJournalFormat>('standard');
  const [showJournalPreview, setShowJournalPreview] = useState(false);
  const [journalPage, setJournalPage] = useState(1);
  const [journalPageSize, setJournalPageSize] = useState(10);
  const [txSearch, setTxSearch] = useState('');
  const [txCategoryFilter, setTxCategoryFilter] = useState('all');
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(10);
  const availableMonths = useMemo(() => {
    const set = new Set<string>([defaultMonthKey]);
    for (const req of requests) {
      const dateStr =
        req.status === 'approved'
          ? req.disbursedAt ?? req.updatedAt
          : req.createdAt;
      if (dateStr.length >= 7) {
        set.add(dateStr.slice(0, 7));
      }
    }
    for (const dp of downPayments) {
      const settledDate = dp.settlement?.settledAt;
      if (settledDate && settledDate.length >= 7) {
        set.add(settledDate.slice(0, 7));
      }
    }
    for (const cp of closedPeriods) {
      if (cp.monthKey) set.add(cp.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [requests, downPayments, closedPeriods, defaultMonthKey]);

  const [selectedMonth, setSelectedMonth] = useState(defaultMonthKey);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');

  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );

  const report = useMemo(
    () =>
      generateMonthlyReport(
        selectedMonth,
        departments,
        requests,
        topUps,
        selectedDeptId === 'all' ? undefined : selectedDeptId,
        vehicles,
        downPayments
      ),
    [
      selectedMonth,
      departments,
      requests,
      topUps,
      selectedDeptId,
      vehicles,
      downPayments,
    ]
  );

  const closedPeriodInfo = useMemo(
    () => isPeriodClosed(selectedMonth, closedPeriods),
    [selectedMonth, closedPeriods]
  );

  const showTaxSection =
    taxModuleEnabled ||
    report.totalPpnInput > 0 ||
    report.totalPphWithheld > 0;

  const overallMom = formatMomBadge(
    report.momDeltaAmount,
    report.momDeltaPct
  );
  const prevMonthLabel = formatMonthLabel(report.previousMonthKey);

  const vehicleOnlyRows = report.byVehicle.filter(
    (v) => v.vehicleKey !== 'non-unit'
  );
  const totalVehicleSpent = vehicleOnlyRows.reduce(
    (sum, v) => sum + v.totalSpent,
    0
  );
  const topVehicle = vehicleOnlyRows[0];

  const journalEntries = useMemo(
    () =>
      buildAccountingJournalEntries({
        monthKey: selectedMonth,
        departments,
        categories,
        requests,
        downPayments,
        filterDepartmentId: selectedDeptId === 'all' ? undefined : selectedDeptId,
      }),
    [selectedMonth, departments, categories, requests, downPayments, selectedDeptId]
  );

  const journalTotals = useMemo(() => {
    const debit = journalEntries.reduce((s, e) => s + e.debit, 0);
    const credit = journalEntries.reduce((s, e) => s + e.credit, 0);
    return { debit, credit, balanced: debit === credit };
  }, [journalEntries]);

  const journalTotalPages = Math.max(
    1,
    Math.ceil(journalEntries.length / journalPageSize)
  );
  const safeJournalPage = Math.min(journalPage, journalTotalPages);
  const pagedJournalEntries = useMemo(
    () =>
      journalEntries.slice(
        (safeJournalPage - 1) * journalPageSize,
        safeJournalPage * journalPageSize
      ),
    [journalEntries, safeJournalPage, journalPageSize]
  );

  const txCategories = useMemo(() => {
    const set = new Set<string>();
    for (const tx of report.transactions) {
      if (tx.category) set.add(tx.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [report.transactions]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return report.transactions.filter((tx) => {
      if (txCategoryFilter !== 'all' && tx.category !== txCategoryFilter) {
        return false;
      }
      if (q) {
        const deptName = deptMap.get(tx.departmentId)?.name ?? '';
        return (
          tx.requestNumber.toLowerCase().includes(q) ||
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.requesterName.toLowerCase().includes(q) ||
          deptName.toLowerCase().includes(q) ||
          (tx.receiptRef ?? '').toLowerCase().includes(q) ||
          (tx.vehiclePlate ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [report.transactions, txCategoryFilter, txSearch, deptMap]);

  const txTotalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / txPageSize)
  );
  const safeTxPage = Math.min(txPage, txTotalPages);
  const pagedTransactions = useMemo(
    () =>
      filteredTransactions.slice(
        (safeTxPage - 1) * txPageSize,
        safeTxPage * txPageSize
      ),
    [filteredTransactions, safeTxPage, txPageSize]
  );

  const monthlyVendorSpend = useMemo(() => {
    if (vendors.length === 0) return [];
    return summarizeVendorSpend({
      vendors,
      requests,
      monthKey: selectedMonth,
      departmentId: selectedDeptId,
    })
      .filter((s) => s.approvedCount > 0)
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [vendors, requests, selectedMonth, selectedDeptId]);

  function handleDownloadCsv() {
    const csv = generateReportCsv(report, departments, showTaxSection);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `laporan-petty-cash-${selectedMonth}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function handleDownloadJournalCsv() {
    const csv = generateAccountingJournalCsv({
      entries: journalEntries,
      format: journalFormat,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    const meta = ACCOUNTING_JOURNAL_FORMATS.find((f) => f.id === journalFormat);
    const suffix = meta?.fileSuffix ?? 'standar';
    anchor.download = `jurnal-akuntansi-${suffix}-${selectedMonth}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function handleDownloadVehicleCsv() {
    const csv = generateVehicleComparisonCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `laporan-biaya-unit-mom-${selectedMonth}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="report-month-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Periode Laporan
            </label>
            <select
              id="report-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1434cb] focus:outline-none"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)} ({m})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-dept-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Cakupan {unitLabel}
            </label>
            <select
              id="report-dept-select"
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua {unitLabel}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {canExport && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak Laporan</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1434cb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173be8] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh CSV</span>
            </button>
          </div>
        )}
      </div>

      {/* Accounting Journal Export (COA) */}
      <section
        aria-label="Export Jurnal Akuntansi COA"
        className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Export Jurnal Akuntansi (Chart of Accounts / COA)
            </h3>
            <p className="text-xs text-slate-500">
              {journalEntries.length} baris jurnal (
              <span className="font-mono tabular-nums text-slate-700">
                Debit {formatIDR(journalTotals.debit)} · Kredit{' '}
                {formatIDR(journalTotals.credit)}
              </span>{' '}
              {journalTotals.balanced ? '· Seimbang' : '· Cek Selisih'}).{' '}
              {
                ACCOUNTING_JOURNAL_FORMATS.find((f) => f.id === journalFormat)
                  ?.importHint
              }{' '}
              Atur kode akun di <strong>Data Master → Kategori Biaya</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="journal-format-select"
              aria-label="Format Jurnal Akuntansi & ERP"
              value={journalFormat}
              onChange={(e) =>
                setJournalFormat(e.target.value as AccountingJournalFormat)
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#1434cb] focus:outline-none"
            >
              <optgroup label="Standar & Akuntansi Indonesia">
                {ACCOUNTING_JOURNAL_FORMATS.filter((f) => f.group === 'local').map(
                  (f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  )
                )}
              </optgroup>
              <optgroup label="Enterprise & Global ERP">
                {ACCOUNTING_JOURNAL_FORMATS.filter(
                  (f) => f.group === 'enterprise'
                ).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={() => setShowJournalPreview((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {showJournalPreview ? 'Sembunyikan Pratinjau' : 'Lihat Pratinjau'}
            </button>
            {canExport && (
              <button
                type="button"
                id="btn-export-journal-csv"
                disabled={journalEntries.length === 0}
                onClick={handleDownloadJournalCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1434cb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh Jurnal CSV</span>
              </button>
            )}
          </div>
        </div>

        {showJournalPreview && (
          <div className="border-t border-slate-200 overflow-x-auto max-h-72 overflow-y-auto">
            {journalEntries.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Belum ada transaksi dicairkan atau kasbon terealisasi pada bulan{' '}
                {formatMonthLabel(selectedMonth)}.
              </p>
            ) : (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap">
                        No. Jurnal
                      </th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Tanggal</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">COA</th>
                      <th className="py-2.5 px-3">Nama Akun</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        Debit
                      </th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        Kredit
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedJournalEntries.map((line, idx) => (
                      <tr
                        key={`${line.journalNo}-${safeJournalPage}-${idx}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {line.journalNo}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {line.date}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] font-semibold text-[#1434cb] whitespace-nowrap">
                          {line.accountCode}
                        </td>
                        <td
                          className="py-2 px-3 text-slate-800 max-w-[180px] truncate"
                          title={line.accountName}
                        >
                          {line.accountName}
                        </td>
                        <td
                          className="py-2 px-3 text-slate-600 max-w-[210px] truncate"
                          title={line.description}
                        >
                          {line.description}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {line.debit > 0 ? formatIDR(line.debit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {line.credit > 0 ? formatIDR(line.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TablePagination
                  totalItems={journalEntries.length}
                  page={safeJournalPage}
                  pageSize={journalPageSize}
                  onPageChange={setJournalPage}
                  onPageSizeChange={setJournalPageSize}
                  itemLabel="baris jurnal"
                />
              </>
            )}
          </div>
        )}
      </section>

      {closedPeriodInfo && (
        <div
          role="status"
          data-testid="locked-period-banner"
          className="rounded-xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Periode Terkunci (Tutup Buku {formatMonthLabel(selectedMonth)})
              </p>
              <p className="text-amber-800 mt-0.5">
                Ditutup oleh {closedPeriodInfo.closedBy} pada{' '}
                <span className="font-mono">
                  {formatDateTime(closedPeriodInfo.closedAt)}
                </span>
                {closedPeriodInfo.note ? ` · ${closedPeriodInfo.note}` : ''}
              </p>
            </div>
          </div>
          <span className="font-mono font-semibold text-amber-800 whitespace-nowrap">
            Arsip Final
          </span>
        </div>
      )}

      {/* Report Header & KPI Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Laporan Pengeluaran Petty Cash Otomatis —{' '}
              {formatMonthLabel(selectedMonth)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekap pengeluaran disetujui beserta perbandingan periode{' '}
              {prevMonthLabel} dan rincian biaya per unit armada.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Periode: {selectedMonth} (vs {report.previousMonthKey})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div>
            <p className="text-xs text-slate-500">Total Pengeluaran Disetujui</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
              {formatIDR(report.totalSpent)}
            </p>
            <p
              className={`mt-1 inline-flex items-center gap-1 text-xs font-mono tabular-nums font-medium ${overallMom.tone}`}
            >
              {overallMom.direction === 'up' && (
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              )}
              {overallMom.direction === 'down' && (
                <TrendingDown className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                vs {prevMonthLabel}: {overallMom.text}
              </span>
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Total Plafon Anggaran</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
              {formatIDR(report.totalBudget)}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              Sisa plafon {formatIDR(report.totalBudget - report.totalSpent)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Rata-Rata per Pencairan</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
              {formatIDR(report.averageExpense)}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {report.approvedCount} transaksi cair · Top-Up{' '}
              {formatIDR(report.totalTopUp)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Status Persetujuan</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
              {report.pendingCount} Menunggu
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {report.rejectedCount} pengajuan ditolak
            </p>
          </div>
        </div>

        {showTaxSection && (
          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
              <div>
                <p className="font-semibold text-slate-800">
                  Total PPN Masukan (11%)
                </p>
                <p className="text-slate-500">
                  Akumulasi pajak masukan transaksi yang telah disetujui
                </p>
              </div>
              <p className="font-mono tabular-nums text-sm font-semibold text-emerald-700">
                {formatIDR(report.totalPpnInput)}
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
              <div>
                <p className="font-semibold text-slate-800">
                  Total Potongan PPh (Pasal 21 &amp; 23)
                </p>
                <p className="text-slate-500">
                  Kewajiban setor pajak yang dipotong dari vendor/tenaga lepas
                </p>
              </div>
              <p className="font-mono tabular-nums text-sm font-semibold text-amber-700">
                {formatIDR(report.totalPphWithheld)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Department Realization (with MoM) & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Realisasi &amp; Perbandingan Divisi (vs {prevMonthLabel})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Divisi</th>
                  <th className="py-3 px-4 text-right">Bulan Ini</th>
                  <th className="py-3 px-4 text-right">Bulan Lalu</th>
                  <th className="py-3 px-4 text-right">Selisih MoM</th>
                  <th className="py-3 px-4 text-right">Serapan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.byDepartment.map((row) => {
                  const mom = formatMomBadge(row.deltaAmount, row.deltaPct);
                  return (
                    <tr key={row.departmentId}>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900 block">
                          {row.departmentName}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {row.transactionCount} trx · Plafon{' '}
                          {formatIDR(row.monthlyBudget)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(row.totalSpent)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatIDR(row.prevTotalSpent)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${mom.tone}`}
                      >
                        {row.deltaAmount === 0
                          ? '0%'
                          : row.deltaPct === null
                          ? `+${formatIDR(row.deltaAmount)} (Baru)`
                          : `${row.deltaAmount > 0 ? '+' : '-'}${formatIDR(
                              Math.abs(row.deltaAmount)
                            )} (${row.deltaPct > 0 ? '+' : ''}${row.deltaPct}%)`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-800 whitespace-nowrap">
                        {row.utilizationPct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-4">
            Distribusi &amp; Tren Kategori Biaya Kargo
          </h3>
          {report.byCategory.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada pengeluaran disetujui pada periode ini atau bulan lalu.
            </p>
          ) : (
            <div className="space-y-4">
              {report.byCategory.map((cat) => {
                const mom = formatMomBadge(cat.deltaAmount, cat.deltaPct);
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-medium text-slate-800 truncate">
                        {cat.category}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatIDR(cat.totalSpent)} ({cat.sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1434cb]"
                        style={{ width: `${Math.min(100, cat.sharePct)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-slate-500">
                        {prevMonthLabel}: {formatIDR(cat.prevTotalSpent)}
                      </span>
                      <span className={mom.tone}>
                        {cat.deltaAmount === 0
                          ? 'Stabil (0%)'
                          : cat.deltaPct === null
                          ? 'Baru bulan ini'
                          : `${cat.deltaPct > 0 ? '+' : ''}${cat.deltaPct}%`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Per-Asset / Vehicle Cost & MoM Comparison */}
      {assetTrackingEnabled && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Truck className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Laporan Biaya per {assetLabel} &amp; Perbandingan MoM
                </h3>
                <p className="text-xs text-slate-500">
                  Melacak biaya operasional, perawatan ringan, dan lonjakan biaya
                  tiap unit dibanding {prevMonthLabel}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="font-mono tabular-nums text-slate-600">
                Total {assetLabel}:{' '}
                <span className="font-semibold text-slate-900">
                  {formatIDR(totalVehicleSpent)}
                </span>
                {topVehicle && topVehicle.totalSpent > 0 && (
                  <span>
                    {' '}
                    · Tertinggi:{' '}
                    <strong className="text-slate-900">
                      {topVehicle.plateNumber}
                    </strong>
                  </span>
                )}
              </div>
              {canExport && (
                <button
                  type="button"
                  onClick={handleDownloadVehicleCsv}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh CSV Unit</span>
                </button>
              )}
            </div>
          </div>

          {report.byVehicle.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Belum ada data biaya {assetLabel.toLowerCase()} pada periode ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-2.5 sm:px-3">Kode Unit / Kelompok</th>
                    <th className="py-3 px-2.5 sm:px-3">{unitLabel}</th>
                    <th className="py-3 px-2.5 sm:px-3 text-right">Trx</th>
                    <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                      BBM &amp; Tol
                    </th>
                  <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                    Perawatan
                  </th>
                  <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                    Lainnya
                  </th>
                  <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                    Bulan Ini
                  </th>
                  <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                    Bulan Lalu
                  </th>
                  <th className="py-3 px-2.5 sm:px-3 text-right whitespace-nowrap">
                    Selisih MoM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.byVehicle.map((v) => {
                  const mom = formatMomBadge(v.deltaAmount, v.deltaPct);
                  return (
                    <tr key={v.vehicleKey} className="hover:bg-slate-50/70">
                      <td className="py-3 px-2.5 sm:px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-900 block">
                          {v.plateNumber}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {v.unitType}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-slate-700 max-w-[160px]">
                        {v.departmentName}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums text-slate-600">
                        {v.transactionCount}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {v.fuelTollSpent > 0 ? formatIDR(v.fuelTollSpent) : '-'}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {v.maintenanceSpent > 0
                          ? formatIDR(v.maintenanceSpent)
                          : '-'}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {v.otherSpent > 0 ? formatIDR(v.otherSpent) : '-'}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(v.totalSpent)}
                      </td>
                      <td className="py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatIDR(v.prevTotalSpent)}
                      </td>
                      <td
                        className={`py-3 px-2.5 sm:px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${mom.tone}`}
                      >
                        {v.deltaAmount === 0 ? (
                          <span>0%</span>
                        ) : v.deltaPct === null ? (
                          <div className="leading-tight">
                            <span className="block">
                              +{formatIDR(v.deltaAmount)}
                            </span>
                            <span className="block text-[11px]">(Baru)</span>
                          </div>
                        ) : (
                          <div className="leading-tight">
                            <span className="block">
                              {v.deltaAmount > 0 ? '+' : '-'}
                              {formatIDR(Math.abs(v.deltaAmount))}
                            </span>
                            <span className="block text-[11px]">
                              ({v.deltaPct > 0 ? '+' : ''}
                              {v.deltaPct}%)
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </section>
      )}

      {/* Itemized Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Rincian Transaksi Dicairkan ({filteredTransactions.length}
            {filteredTransactions.length !== report.transactions.length
              ? ` / ${report.transactions.length}`
              : ''}
            )
          </h3>

          {report.transactions.length > 0 && (
            <div className="no-print flex flex-wrap items-center gap-2">
              <select
                value={txCategoryFilter}
                onChange={(e) => {
                  setTxCategoryFilter(e.target.value);
                  setTxPage(1);
                }}
                aria-label="Filter kategori transaksi"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
              >
                <option value="all">Semua Kategori</option>
                {txCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={txSearch}
                  onChange={(e) => {
                    setTxSearch(e.target.value);
                    setTxPage(1);
                  }}
                  placeholder="Cari no, keperluan, pemohon, ref..."
                  aria-label="Cari transaksi dicairkan"
                  className="w-56 rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1434cb] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
        {filteredTransactions.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            {report.transactions.length === 0
              ? `Belum ada transaksi yang dicairkan pada bulan ${formatMonthLabel(selectedMonth)}.`
              : 'Tidak ada transaksi yang cocok dengan filter pencarian.'}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-3 whitespace-nowrap">No. Pengajuan</th>
                    <th className="py-3 px-3 whitespace-nowrap">Tgl Cair</th>
                    <th className="py-3 px-3 whitespace-nowrap">Divisi</th>
                    <th className="py-3 px-3">Keperluan</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                    <th className="py-3 px-3 whitespace-nowrap">Ref Nota</th>
                    <th className="py-3 px-3 whitespace-nowrap">Pemohon</th>
                    <th className="py-3 px-3 whitespace-nowrap">Bukti</th>
                    {showTaxSection && (
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Pajak
                      </th>
                    )}
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Kas Cair
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {tx.requestNumber}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatShortDate(tx.disbursedAt ?? tx.updatedAt)}
                      </td>
                      <td
                        className="py-3 px-3 text-slate-700 max-w-[130px] truncate whitespace-nowrap"
                        title={
                          deptMap.get(tx.departmentId)?.name ?? tx.departmentId
                        }
                      >
                        {deptMap.get(tx.departmentId)?.name ?? tx.departmentId}
                      </td>
                      <td
                        className="py-3 px-3 font-medium text-slate-900 max-w-[210px] truncate"
                        title={`${tx.title}${tx.vehiclePlate ? ` · ${tx.vehiclePlate}` : ''}`}
                      >
                        {tx.title}
                      </td>
                      <td
                        className="py-3 px-3 text-slate-600 max-w-[140px] truncate whitespace-nowrap"
                        title={tx.category}
                      >
                        {tx.category}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {tx.receiptRef || '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {tx.requesterName}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {tx.receiptImageUrl ? (
                          <button
                            type="button"
                            onClick={() => onPreviewReceipt(tx)}
                            aria-label={`Lihat Nota ${tx.requestNumber}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Nota</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      {showTaxSection && (
                        <td
                          className="py-3 px-3 text-right font-mono tabular-nums text-[11px] whitespace-nowrap"
                          title={
                            tx.tax && tx.tax.taxType !== 'none'
                              ? `${tx.tax.label} · PPN +${formatIDR(tx.tax.ppnAmount)} · PPh -${formatIDR(tx.tax.pphAmount)}`
                              : undefined
                          }
                        >
                          {tx.tax && tx.tax.taxType !== 'none' ? (
                            <span className="text-slate-700">
                              {tx.tax.label}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredTransactions.length}
              page={safeTxPage}
              pageSize={txPageSize}
              onPageChange={setTxPage}
              onPageSizeChange={setTxPageSize}
              itemLabel="transaksi"
            />
          </>
        )}
      </section>

      {report.settledKasbons.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Realisasi Kasbon Periode Ini ({report.settledKasbonCount})
              </h3>
              <p className="text-xs text-slate-500">
                Nilai realisasi struk kasbon sudah otomatis terhitung ke dalam
                total pengeluaran &amp; biaya armada periode ini.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
              Total Realisasi: {formatIDR(report.settledKasbonTotal)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">No. Kasbon</th>
                  <th className="py-3 px-4">Tgl Realisasi</th>
                  <th className="py-3 px-4">Divisi</th>
                  <th className="py-3 px-4">Keperluan &amp; Ref Struk</th>
                  <th className="py-3 px-4">Pemohon</th>
                  <th className="py-3 px-4 text-right">Uang Muka</th>
                  <th className="py-3 px-4 text-right">Realisasi Struk</th>
                  <th className="py-3 px-4 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.settledKasbons.map((dp) => {
                  const st = dp.settlement!;
                  return (
                    <tr key={dp.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {dp.dpNumber}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatShortDate(st.settledAt)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                        {deptMap.get(dp.departmentId)?.name ?? dp.departmentId}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{dp.title}</p>
                        <p className="text-slate-500">
                          {dp.category}
                          {dp.vehiclePlate ? ` · ${dp.vehiclePlate}` : ''} · Ref:{' '}
                          {st.receiptRef || '-'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {dp.requesterName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatIDR(dp.requestedAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(st.actualAmount)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          st.differenceType === 'refund'
                            ? 'text-emerald-700'
                            : st.differenceType === 'reimburse'
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {st.differenceType === 'exact'
                          ? 'Pas Rp 0'
                          : st.differenceType === 'refund'
                          ? `Kembali +${formatIDR(st.differenceAmount)}`
                          : `Kurang -${formatIDR(Math.abs(st.differenceAmount))}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {monthlyVendorSpend.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Ringkasan Belanja per Vendor / Supplier —{' '}
              {formatMonthLabel(selectedMonth)}
            </h3>
            <p className="text-xs text-slate-500">
              Total pengeluaran petty cash yang telah dicairkan berdasarkan
              pemasok terdaftar.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                  <th className="py-3 px-4">Vendor / Supplier</th>
                  <th className="py-3 px-4">Kategori Dominan</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    Transaksi
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    Rata-Rata Nota
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    Total Belanja
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyVendorSpend.map((row) => (
                  <tr key={row.vendorId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {row.vendorCode}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {row.vendorName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {row.topCategory || row.categoryDefault || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.approvedCount}x
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatIDR(row.averageSpent)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatIDR(row.totalSpent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
