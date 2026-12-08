import { useMemo, useState } from 'react';
import {
  CalendarClock,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Department,
  FraudGuardConfig,
  MasterCategory,
  MasterEmployee,
  MasterVendor,
  PermissionKey,
  RecurringExpenseTemplate,
  RecurringFrequency,
} from '../types/pettycash.ts';
import {
  formatIDR,
  formatNumberInput,
  formatShortDate,
  normalizeRefCode,
  parseFormattedNumber,
} from '../utils/formatters.ts';
import {
  getRecurringDueStatus,
  hasPermission,
  RECURRING_FREQUENCY_LABELS,
} from '../utils/pettycashLogic.ts';
import {
  ReceiptUploader,
  type UploadedReceiptImage,
} from './common/ReceiptUploader.tsx';

interface RecurringExpensesViewProps {
  templates: RecurringExpenseTemplate[];
  departments: Department[];
  employees: MasterEmployee[];
  categories: MasterCategory[];
  vendors?: MasterVendor[];
  fraudGuard: FraudGuardConfig;
  userPermissions: readonly PermissionKey[];
  serverTime: string;
  unitLabel?: string;
  onCreateRecurring: (payload: {
    title: string;
    departmentId: string;
    employeeId?: string;
    requesterName: string;
    category: string;
    vendorId?: string;
    amount: number;
    frequency: RecurringFrequency;
    nextDueDate: string;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRecurring: (payload: {
    templateId: string;
    title?: string;
    departmentId?: string;
    employeeId?: string;
    requesterName?: string;
    category?: string;
    vendorId?: string;
    amount?: number;
    frequency?: RecurringFrequency;
    nextDueDate?: string;
    notes?: string;
    active?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRecurring: (
    templateId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onTriggerRecurring: (payload: {
    templateId: string;
    amount?: number;
    receiptRef?: string;
    receiptImageUrl?: string;
    receiptImageName?: string;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function RecurringExpensesView({
  templates,
  departments,
  employees,
  categories,
  vendors = [],
  fraudGuard,
  userPermissions,
  serverTime,
  unitLabel = 'Divisi',
  onCreateRecurring,
  onUpdateRecurring,
  onDeleteRecurring,
  onTriggerRecurring,
}: RecurringExpensesViewProps) {
  const canManage = hasPermission(userPermissions, 'requests:create');
  const todayDate = (serverTime || new Date().toISOString()).slice(0, 10);

  const activeDepartments = useMemo(
    () => departments.filter((d) => d.active !== false),
    [departments]
  );
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
  );
  const activeVendors = useMemo(
    () => vendors.filter((v) => v.active),
    [vendors]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );

  const [filterMode, setFilterMode] = useState<'all' | 'due' | 'active' | 'paused'>(
    'all'
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpenseTemplate | null>(null);
  const [triggerTarget, setTriggerTarget] =
    useState<RecurringExpenseTemplate | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Add/Edit form fields
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [category, setCategory] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(todayDate);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Trigger modal fields
  const [trigAmountStr, setTrigAmountStr] = useState('');
  const [trigReceiptRef, setTrigReceiptRef] = useState('');
  const [trigNotes, setTrigNotes] = useState('');
  const [trigImage, setTrigImage] = useState<UploadedReceiptImage | null>(null);
  const [trigUploading, setTrigUploading] = useState(false);
  const [trigError, setTrigError] = useState('');
  const [triggering, setTriggering] = useState(false);

  const enriched = useMemo(() => {
    return templates
      .map((tpl) => ({
        tpl,
        due: getRecurringDueStatus(tpl, todayDate),
      }))
      .sort((a, b) => {
        if (a.tpl.active !== b.tpl.active) return a.tpl.active ? -1 : 1;
        return a.tpl.nextDueDate.localeCompare(b.tpl.nextDueDate);
      });
  }, [templates, todayDate]);

  const filtered = useMemo(() => {
    if (filterMode === 'due') {
      return enriched.filter(
        (x) => x.due.status === 'overdue' || x.due.status === 'due_today'
      );
    }
    if (filterMode === 'active') return enriched.filter((x) => x.tpl.active);
    if (filterMode === 'paused') return enriched.filter((x) => !x.tpl.active);
    return enriched;
  }, [enriched, filterMode]);

  const stats = useMemo(() => {
    const activeItems = enriched.filter((x) => x.tpl.active);
    const dueCount = activeItems.filter(
      (x) => x.due.status === 'overdue' || x.due.status === 'due_today'
    ).length;
    const estMonthly = activeItems.reduce((sum, x) => {
      if (x.tpl.frequency === 'weekly') return sum + x.tpl.amount * 4;
      if (x.tpl.frequency === 'quarterly')
        return sum + Math.round(x.tpl.amount / 3);
      return sum + x.tpl.amount;
    }, 0);
    return { activeCount: activeItems.length, dueCount, estMonthly };
  }, [enriched]);

  function openCreateModal() {
    const firstEmp = activeEmployees[0];
    setEditing(null);
    setTitle('');
    setEmployeeId(firstEmp?.id ?? '');
    setDepartmentId(
      firstEmp?.departmentId &&
        activeDepartments.some((d) => d.id === firstEmp.departmentId)
        ? firstEmp.departmentId
        : activeDepartments[0]?.id ?? ''
    );
    setCategory(activeCategories[0]?.name ?? '');
    setVendorId('');
    setAmountStr('');
    setFrequency('monthly');
    setNextDueDate(todayDate);
    setNotes('');
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(tpl: RecurringExpenseTemplate) {
    setEditing(tpl);
    setTitle(tpl.title);
    setDepartmentId(tpl.departmentId);
    setEmployeeId(tpl.employeeId ?? '');
    setCategory(tpl.category);
    setVendorId(tpl.vendorId ?? '');
    setAmountStr(formatNumberInput(String(tpl.amount)));
    setFrequency(tpl.frequency);
    setNextDueDate(tpl.nextDueDate);
    setNotes(tpl.notes);
    setFormError('');
    setFormOpen(true);
  }

  function openTriggerModal(tpl: RecurringExpenseTemplate) {
    setTriggerTarget(tpl);
    setTrigAmountStr(formatNumberInput(String(tpl.amount)));
    setTrigReceiptRef(
      `RUTIN-${tpl.nextDueDate.replace(/-/g, '')}-${tpl.id.slice(-4).toUpperCase()}`
    );
    setTrigNotes(tpl.notes);
    setTrigImage(null);
    setTrigError('');
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const emp = activeEmployees.find((x) => x.id === employeeId);
    const amount = parseFormattedNumber(amountStr);
    setSaving(true);
    const res = editing
      ? await onUpdateRecurring({
          templateId: editing.id,
          title: title.trim(),
          departmentId,
          employeeId: emp?.id ?? '',
          requesterName: emp?.name ?? editing.requesterName,
          category,
          vendorId,
          amount,
          frequency,
          nextDueDate,
          notes: notes.trim(),
        })
      : await onCreateRecurring({
          title: title.trim(),
          departmentId,
          employeeId: emp?.id,
          requesterName: emp?.name || 'Admin Operasional',
          category,
          vendorId: vendorId || undefined,
          amount,
          frequency,
          nextDueDate,
          notes: notes.trim(),
        });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan jadwal pengeluaran rutin.');
      return;
    }
    setFormOpen(false);
  }

  async function handleConfirmTrigger(e: React.FormEvent) {
    e.preventDefault();
    if (!triggerTarget) return;
    setTrigError('');
    setTriggering(true);
    const res = await onTriggerRecurring({
      templateId: triggerTarget.id,
      amount: parseFormattedNumber(trigAmountStr),
      receiptRef: normalizeRefCode(trigReceiptRef),
      receiptImageUrl: trigImage?.url,
      receiptImageName: trigImage?.name,
      notes: trigNotes.trim(),
    });
    setTriggering(false);
    if (!res.ok) {
      setTrigError(res.error || 'Gagal membuat pengajuan dari jadwal rutin.');
      return;
    }
    setTriggerTarget(null);
  }

  const trigParsedAmount = parseFormattedNumber(trigAmountStr);
  const trigPhotoRequired =
    fraudGuard.enabled &&
    fraudGuard.requireReceiptImage &&
    trigParsedAmount >= fraudGuard.receiptRequiredMinAmount;

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Jadwal Pengeluaran Rutin (Recurring)
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Catat tagihan operasional berulang seperti listrik, air, internet,
            gas, kebersihan, atau langganan software. Klik{' '}
            <strong>Ajukan</strong> saat jatuh tempo untuk langsung menerbitkan
            pengajuan petty cash &amp; memajukan jadwal berikutnya otomatis.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            id="btn-add-recurring"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Jadwal Rutin</span>
          </button>
        )}
      </section>

      {/* Summary Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jadwal Aktif</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {stats.activeCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Dari total {templates.length} template tersimpan
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Perlu Diajukan (Jatuh Tempo)</p>
          <p
            className={`mt-1 font-mono tabular-nums text-2xl font-bold ${
              stats.dueCount > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {stats.dueCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Acuan tanggal server: {formatShortDate(todayDate)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Estimasi Beban / Bulan</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {formatIDR(stats.estMonthly)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Konversi mingguan (×4) &amp; triwulanan (÷3)
          </p>
        </div>
      </section>

      {/* Filter Bar & Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Daftar Jadwal ({filtered.length})
          </h3>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                ['all', 'Semua'],
                ['due', `Jatuh Tempo (${stats.dueCount})`],
                ['active', 'Aktif'],
                ['paused', 'Dijeda'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  filterMode === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              Belum ada jadwal pengeluaran rutin pada filter ini.
            </p>
            <p className="text-xs text-slate-500">
              Contoh: Tagihan Listrik PLN, Internet Wi-Fi Outlet, Gas LPG Mingguan, atau Iuran Kebersihan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Tagihan / Keperluan</th>
                  <th className="py-3 px-4">{unitLabel} &amp; PIC</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Frekuensi</th>
                  <th className="py-3 px-4">Jatuh Tempo</th>
                  <th className="py-3 px-4 text-right">Estimasi</th>
                  {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ tpl, due }) => {
                  const dept = deptMap.get(tpl.departmentId);
                  const dueColor =
                    due.status === 'overdue'
                      ? 'text-rose-700 font-semibold'
                      : due.status === 'due_today'
                      ? 'text-amber-700 font-semibold'
                      : due.status === 'inactive'
                      ? 'text-slate-400'
                      : 'text-emerald-700';

                  return (
                    <tr key={tpl.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-semibold text-slate-900">
                          {tpl.title}
                        </p>
                        {tpl.vendorName && (
                          <p className="text-[11px] font-medium text-emerald-700 truncate">
                            Vendor: {tpl.vendorName}
                          </p>
                        )}
                        {tpl.notes && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {tpl.notes}
                          </p>
                        )}
                        {tpl.lastRequestNumber && (
                          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                            Terakhir: {tpl.lastRequestNumber}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-800">
                          {dept?.name ?? tpl.departmentId}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {tpl.requesterName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {tpl.category}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {RECURRING_FREQUENCY_LABELS[tpl.frequency]}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-slate-900">
                          {tpl.nextDueDate}
                        </p>
                        <p className={`text-[11px] ${dueColor}`}>{due.label}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(tpl.amount)}
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!tpl.active}
                              onClick={() => openTriggerModal(tpl)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                            >
                              <Send className="h-3 w-3" />
                              <span>Ajukan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(tpl)}
                              aria-label={`Ubah jadwal ${tpl.title}`}
                              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateRecurring({
                                  templateId: tpl.id,
                                  active: !tpl.active,
                                })
                              }
                              aria-label={`${tpl.active ? 'Jeda' : 'Aktifkan'} jadwal ${tpl.title}`}
                              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                            >
                              {tpl.active ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {deleteConfirmId === tpl.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteRecurring(tpl.id);
                                  setDeleteConfirmId(null);
                                }}
                                className="rounded-lg bg-rose-700 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-800"
                              >
                                Yakin Hapus
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(tpl.id)}
                                aria-label={`Hapus jadwal ${tpl.title}`}
                                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-rose-700 hover:border-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rec-modal-title"
        >
          <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3
                id="rec-modal-title"
                className="text-sm font-semibold text-slate-900"
              >
                {editing
                  ? 'Ubah Jadwal Pengeluaran Rutin'
                  : 'Tambah Jadwal Pengeluaran Rutin'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup modal jadwal rutin"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="rec-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nama Tagihan / Pengeluaran
                </label>
                <input
                  id="rec-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Tagihan Listrik PLN / Wi-Fi Outlet"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rec-dept"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {unitLabel}
                  </label>
                  <select
                    id="rec-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {activeDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="rec-employee"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pemohon / Penanggung Jawab
                  </label>
                  <select
                    id="rec-employee"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {activeEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rec-category"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kategori Biaya
                  </label>
                  <select
                    id="rec-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="rec-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Estimasi Nominal (IDR)
                  </label>
                  <input
                    id="rec-amount"
                    type="text"
                    inputMode="numeric"
                    required
                    value={amountStr}
                    onChange={(e) =>
                      setAmountStr(formatNumberInput(e.target.value))
                    }
                    placeholder="750.000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="rec-vendor"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Vendor / Supplier (Opsional)
                </label>
                <select
                  id="rec-vendor"
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">— Tanpa vendor —</option>
                  {activeVendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} — {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rec-frequency"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Frekuensi Jadwal
                  </label>
                  <select
                    id="rec-frequency"
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as RecurringFrequency)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="weekly">Mingguan</option>
                    <option value="monthly">Bulanan</option>
                    <option value="quarterly">Triwulanan (3 Bulan)</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="rec-next-due"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Jatuh Tempo Berikutnya
                  </label>
                  <input
                    id="rec-next-due"
                    type="date"
                    required
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="rec-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan / No. Pelanggan (Opsional)
                </label>
                <input
                  id="rec-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: ID Pelanggan PLN 5312-xxxx"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {formError}
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Trigger Modal */}
      {triggerTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trig-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3
                  id="trig-modal-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Buat Pengajuan dari Jadwal Rutin
                </h3>
                <p className="text-xs text-slate-500">
                  {triggerTarget.title} · Jatuh tempo {triggerTarget.nextDueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTriggerTarget(null)}
                aria-label="Tutup modal ajukan rutin"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmTrigger} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="trig-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nominal Aktual (IDR)
                  </label>
                  <input
                    id="trig-amount"
                    type="text"
                    inputMode="numeric"
                    required
                    value={trigAmountStr}
                    onChange={(e) =>
                      setTrigAmountStr(formatNumberInput(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="trig-ref"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    No. Referensi Tagihan / Nota
                  </label>
                  <input
                    id="trig-ref"
                    type="text"
                    value={trigReceiptRef}
                    onChange={(e) => setTrigReceiptRef(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="trig-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan Tambahan
                </label>
                <input
                  id="trig-notes"
                  type="text"
                  value={trigNotes}
                  onChange={(e) => setTrigNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <ReceiptUploader
                inputId="trig-receipt-upload"
                labelText={`Lampiran Tagihan / Struk ${
                  trigPhotoRequired ? '(Wajib oleh Guard Anti-Fraud)' : '(Opsional)'
                }`}
                isRequired={trigPhotoRequired}
                value={trigImage}
                onChange={setTrigImage}
                onError={(msg) => setTrigError(msg)}
                onUploadingChange={setTrigUploading}
              />

              {trigError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {trigError}
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTriggerTarget(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={triggering || trigUploading}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {triggering
                    ? 'Membuat Pengajuan...'
                    : 'Terbitkan Petty Cash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
