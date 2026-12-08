import { useMemo } from 'react';
import { Eye, Phone, Store, X } from 'lucide-react';
import type {
  Department,
  MasterVendor,
  PettyCashRequest,
} from '../../types/pettycash.ts';
import { formatIDR, formatShortDate } from '../../utils/formatters.ts';
import type { VendorSpendSummary } from '../../utils/pettycashLogic.ts';

interface VendorHistoryModalProps {
  vendor: MasterVendor;
  summary?: VendorSpendSummary;
  requests: PettyCashRequest[];
  deptMap: Map<string, Department>;
  onClose: () => void;
  onPreviewReceipt?: (request: PettyCashRequest) => void;
}

const STATUS_LABELS: Record<PettyCashRequest['status'], { label: string; cls: string }> = {
  approved: { label: 'Dicairkan', cls: 'text-emerald-700' },
  pending_director: { label: 'Menunggu', cls: 'text-amber-700' },
  rejected: { label: 'Ditolak', cls: 'text-rose-700' },
};

export function VendorHistoryModal({
  vendor,
  summary,
  requests,
  deptMap,
  onClose,
  onPreviewReceipt,
}: VendorHistoryModalProps) {
  const vendorRequests = useMemo(
    () =>
      requests
        .filter((r) => r.vendorId === vendor.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [requests, vendor.id]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vendor-history-title"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Store className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3
                  id="vendor-history-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {vendor.name}
                </h3>
                <span className="font-mono text-xs font-semibold text-slate-500">
                  {vendor.code}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {vendor.contactName && <span>PIC: {vendor.contactName}</span>}
                {vendor.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {vendor.phone}
                  </span>
                )}
                {vendor.bankName && vendor.bankAccount && (
                  <span className="font-mono">
                    {vendor.bankName} {vendor.bankAccount}
                  </span>
                )}
                {vendor.npwp && <span className="font-mono">NPWP: {vendor.npwp}</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat vendor"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-6 py-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              Total Belanja Dicairkan
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatIDR(summary?.totalSpent ?? 0)}
            </p>
            <p className="text-[11px] text-slate-500">
              {summary?.approvedCount ?? 0} transaksi cair
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              Rata-Rata per Nota
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatIDR(summary?.averageSpent ?? 0)}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {summary?.topCategory
                ? `Dominan: ${summary.topCategory}`
                : vendor.categoryDefault
                ? `Default: ${vendor.categoryDefault}`
                : 'Belum ada kategori dominan'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              Menunggu Persetujuan
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
              {formatIDR(summary?.pendingAmount ?? 0)}
            </p>
            <p className="text-[11px] text-slate-500">
              {summary?.pendingCount ?? 0} pengajuan pending
            </p>
          </div>
        </div>

        {/* Transaction List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {vendor.address && (
            <p className="text-xs text-slate-600 mb-3">
              <strong className="font-semibold text-slate-800">Alamat:</strong>{' '}
              {vendor.address}
              {vendor.notes ? ` · ${vendor.notes}` : ''}
            </p>
          )}
          {!vendor.address && vendor.notes && (
            <p className="text-xs text-slate-600 mb-3">
              <strong className="font-semibold text-slate-800">Catatan:</strong>{' '}
              {vendor.notes}
            </p>
          )}

          {vendorRequests.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl">
              <p className="text-sm font-medium text-slate-700">
                Belum ada riwayat transaksi untuk vendor ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Pilih <strong>{vendor.name}</strong> saat mengajukan petty cash
                atau jadwal pengeluaran rutin agar riwayat belanja otomatis
                tercatat di sini.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. Pengajuan</th>
                    <th className="py-2.5 px-3">Keperluan &amp; Unit</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. Nota</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Nominal</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    {onPreviewReceipt && (
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Bukti</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vendorRequests.map((req) => {
                    const st = STATUS_LABELS[req.status];
                    const deptName =
                      deptMap.get(req.departmentId)?.name ?? req.departmentId;
                    return (
                      <tr key={req.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatShortDate(req.disbursedAt || req.createdAt)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {req.requestNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-900">{req.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {deptName} · {req.category}
                            {req.lineItems && req.lineItems.length > 1
                              ? ` (Split ${req.lineItems.length} item)`
                              : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {req.receiptRef || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatIDR(req.amount)}
                        </td>
                        <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${st.cls}`}>
                          {st.label}
                        </td>
                        {onPreviewReceipt && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {req.receiptImageUrl ? (
                              <button
                                type="button"
                                onClick={() => onPreviewReceipt(req)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Nota</span>
                              </button>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 flex justify-end bg-white">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
