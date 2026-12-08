import { useMemo, useState } from 'react';
import { Download, Image as ImageIcon, Search } from 'lucide-react';
import type {
  CashLedgerSummary,
  Department,
  DownPaymentRecord,
  PettyCashRequest,
} from '../../types/pettycash.ts';
import {
  formatIDR,
  formatMonthLabel,
  formatShortDate,
} from '../../utils/formatters.ts';
import { TablePagination } from '../ui/TablePagination.tsx';

type LedgerTypeFilter = 'all' | 'inflow' | 'outflow' | 'kasbon';

interface CashLedgerTabProps {
  departments: Department[];
  ledgerDeptId: string;
  onLedgerDeptIdChange: (id: string) => void;
  ledgerMonth: string;
  onLedgerMonthChange: (month: string) => void;
  ledgerMonths: string[];
  cashLedger: CashLedgerSummary;
  requestById: Map<string, PettyCashRequest>;
  downPaymentById: Map<string, DownPaymentRecord>;
  canExport: boolean;
  onDownloadCsv: () => void;
  onPreviewReceipt: (request: PettyCashRequest) => void;
}

export function CashLedgerTab({
  departments,
  ledgerDeptId,
  onLedgerDeptIdChange,
  ledgerMonth,
  onLedgerMonthChange,
  ledgerMonths,
  cashLedger,
  requestById,
  downPaymentById,
  canExport,
  onDownloadCsv,
  onPreviewReceipt,
}: CashLedgerTabProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<LedgerTypeFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cashLedger.entries.filter((entry) => {
      if (typeFilter === 'inflow' && entry.debit <= 0) return false;
      if (typeFilter === 'outflow' && entry.credit <= 0) return false;
      if (typeFilter === 'kasbon' && !entry.type.startsWith('kasbon')) {
        return false;
      }
      if (q) {
        return (
          entry.referenceNumber.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          entry.categoryOrSource.toLowerCase().includes(q) ||
          entry.departmentName.toLowerCase().includes(q) ||
          entry.actor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cashLedger.entries, search, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = useMemo(
    () =>
      filteredEntries.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredEntries, safePage, pageSize]
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="ledger-dept-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Divisi Kas Kecil
            </label>
            <select
              id="ledger-dept-select"
              value={ledgerDeptId}
              onChange={(e) => {
                onLedgerDeptIdChange(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua Divisi (Konsolidasi)</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ledger-month-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Periode Mutasi
            </label>
            <select
              id="ledger-month-select"
              value={ledgerMonth}
              onChange={(e) => {
                onLedgerMonthChange(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua Periode Tercatat</option>
              {ledgerMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)} ({m})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ledger-type-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Jenis Mutasi
            </label>
            <select
              id="ledger-type-select"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as LedgerTypeFilter);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua Mutasi</option>
              <option value="inflow">Kas Masuk (Debit)</option>
              <option value="outflow">Kas Keluar (Kredit)</option>
              <option value="kasbon">Terkait Kasbon</option>
            </select>
          </div>
        </div>

        {canExport && (
          <button
            type="button"
            onClick={onDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1434cb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh CSV Mutasi</span>
          </button>
        )}
      </div>

      {/* Ledger Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <p className="text-xs text-slate-500">Saldo Awal Periode</p>
          <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {formatIDR(cashLedger.openingBalance)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Total Kas Masuk (Debit)</p>
          <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-emerald-700">
            +{formatIDR(cashLedger.totalInflow)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Total Kas Keluar (Kredit)</p>
          <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-rose-700">
            -{formatIDR(cashLedger.totalOutflow)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Saldo Akhir (Buku)</p>
          <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {formatIDR(cashLedger.closingBalance)}
          </p>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Buku Mutasi Kas Kronologis ({filteredEntries.length} transaksi)
            </h2>
            <p className="text-xs text-slate-500">
              Mutasi masuk (Top-Up) dan keluar (pencairan disetujui) beserta
              saldo berjalan.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari ref, uraian, kategori, PIC..."
              aria-label="Cari mutasi kas"
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1434cb] focus:outline-none"
            />
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Tidak ada mutasi kas yang cocok dengan filter saat ini.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-3 whitespace-nowrap">Referensi</th>
                    <th className="py-3 px-3 whitespace-nowrap">Divisi</th>
                    <th className="py-3 px-3">Uraian</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                    <th className="py-3 px-3 whitespace-nowrap">PIC</th>
                    <th className="py-3 px-3 whitespace-nowrap">Bukti</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Masuk
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Keluar
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      Saldo
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedEntries.map((entry) => {
                    const reqObj =
                      entry.type === 'disbursement'
                        ? requestById.get(entry.id.replace(/^req-/, ''))
                        : undefined;
                    const dpObj = entry.type.startsWith('kasbon')
                      ? downPaymentById.get(
                          entry.id.replace(/^dp-(out|ref|rem)-/, '')
                        )
                      : undefined;
                    const kasbonLabel =
                      entry.type === 'kasbon_out'
                        ? 'Kasbon Keluar'
                        : entry.type === 'kasbon_refund'
                        ? 'Sisa Kasbon'
                        : entry.type === 'kasbon_reimburse'
                        ? 'Kurang Bayar'
                        : null;
                    const hasDpReceipt =
                      !reqObj &&
                      dpObj?.settlement?.receiptImageUrl &&
                      (entry.type !== 'kasbon_out' ||
                        dpObj.settlement.differenceType === 'exact');

                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatShortDate(entry.date)}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {entry.referenceNumber}
                        </td>
                        <td
                          className="py-3 px-3 text-slate-700 max-w-[140px] truncate whitespace-nowrap"
                          title={entry.departmentName}
                        >
                          {entry.departmentName}
                        </td>
                        <td
                          className="py-3 px-3 max-w-[230px] truncate font-medium text-slate-900"
                          title={entry.description}
                        >
                          {entry.description}
                        </td>
                        <td
                          className="py-3 px-3 text-slate-600 max-w-[150px] truncate whitespace-nowrap"
                          title={
                            kasbonLabel
                              ? `${kasbonLabel} · ${entry.categoryOrSource}`
                              : entry.categoryOrSource
                          }
                        >
                          {kasbonLabel ?? entry.categoryOrSource}
                        </td>
                        <td
                          className="py-3 px-3 text-slate-700 max-w-[120px] truncate whitespace-nowrap"
                          title={entry.actor}
                        >
                          {entry.actor}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {reqObj?.receiptImageUrl ? (
                            <button
                              type="button"
                              onClick={() => onPreviewReceipt(reqObj)}
                              aria-label={`Lihat Nota ${reqObj.requestNumber}`}
                              className="inline-flex items-center gap-1 font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline"
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              <span>Nota</span>
                            </button>
                          ) : hasDpReceipt && dpObj ? (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewReceipt({
                                  id: dpObj.id,
                                  requestNumber: dpObj.dpNumber,
                                  departmentId: dpObj.departmentId,
                                  requesterName: dpObj.requesterName,
                                  title: dpObj.title,
                                  category: dpObj.category,
                                  amount: dpObj.settlement!.actualAmount,
                                  notes: dpObj.settlement!.note,
                                  receiptRef: dpObj.settlement!.receiptRef,
                                  receiptImageUrl:
                                    dpObj.settlement!.receiptImageUrl,
                                  receiptImageName:
                                    dpObj.settlement!.receiptImageName,
                                  status: 'approved',
                                  approval: dpObj.approval,
                                  createdAt: dpObj.createdAt,
                                  updatedAt: dpObj.updatedAt,
                                })
                              }
                              aria-label={`Lihat Struk ${dpObj.dpNumber}`}
                              className="inline-flex items-center gap-1 font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline"
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              <span>Struk</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                          {entry.debit > 0 ? `+${formatIDR(entry.debit)}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                          {entry.credit > 0
                            ? `-${formatIDR(entry.credit)}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatIDR(entry.runningBalance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredEntries.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="mutasi"
            />
          </>
        )}
      </section>
    </div>
  );
}
