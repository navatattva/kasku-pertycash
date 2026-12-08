import { useState } from 'react';
import { X } from 'lucide-react';
import type { Department, MasterCategory } from '../../types/pettycash.ts';
import {
  formatNumberInput,
  normalizeCode,
  normalizePersonName,
  normalizePlateNumber,
  parseFormattedNumber,
} from '../../utils/formatters.ts';
import type {
  MasterDataCallbacks,
  MasterModalState,
} from './masterShared.ts';

interface MasterFormModalProps extends MasterDataCallbacks {
  modal: NonNullable<MasterModalState>;
  departments: Department[];
  categories: MasterCategory[];
  onClose: () => void;
}

export function MasterFormModal({
  modal,
  departments,
  categories,
  onClose,
  onCreateDepartment,
  onUpdateDepartment,
  onCreateEmployee,
  onUpdateEmployee,
  onCreateCategory,
  onUpdateCategory,
  onCreateVendor,
  onUpdateVendor,
  onCreateVehicle,
  onUpdateVehicle,
}: MasterFormModalProps) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Department fields
  const [deptCode, setDeptCode] = useState(
    modal.kind === 'department' && modal.editing ? modal.editing.code : ''
  );
  const [deptName, setDeptName] = useState(
    modal.kind === 'department' && modal.editing ? modal.editing.name : ''
  );
  const [deptPic, setDeptPic] = useState(
    modal.kind === 'department' && modal.editing ? modal.editing.picName : ''
  );
  const [deptBudgetStr, setDeptBudgetStr] = useState(
    modal.kind === 'department' && modal.editing
      ? formatNumberInput(modal.editing.monthlyBudget)
      : '10.000.000'
  );
  const [deptThresholdStr, setDeptThresholdStr] = useState(
    modal.kind === 'department' && modal.editing
      ? formatNumberInput(modal.editing.lowBalanceThreshold)
      : '2.000.000'
  );
  const [deptInitialBalanceStr, setDeptInitialBalanceStr] =
    useState('5.000.000');
  const [deptCashCoaCode, setDeptCashCoaCode] = useState(
    modal.kind === 'department' && modal.editing
      ? modal.editing.cashCoaCode ?? ''
      : ''
  );

  // Employee fields
  const [empCode, setEmpCode] = useState(
    modal.kind === 'employee' && modal.editing ? modal.editing.code : ''
  );
  const [empName, setEmpName] = useState(
    modal.kind === 'employee' && modal.editing ? modal.editing.name : ''
  );
  const [empRoleTitle, setEmpRoleTitle] = useState(
    modal.kind === 'employee' && modal.editing ? modal.editing.roleTitle : ''
  );
  const [empDeptId, setEmpDeptId] = useState(
    modal.kind === 'employee' && modal.editing
      ? modal.editing.departmentId
      : departments[0]?.id ?? ''
  );

  // Category fields
  const [catCode, setCatCode] = useState(
    modal.kind === 'category' && modal.editing ? modal.editing.code : ''
  );
  const [catName, setCatName] = useState(
    modal.kind === 'category' && modal.editing ? modal.editing.name : ''
  );
  const [catCoaCode, setCatCoaCode] = useState(
    modal.kind === 'category' && modal.editing
      ? modal.editing.coaCode ?? ''
      : ''
  );
  const [catCoaName, setCatCoaName] = useState(
    modal.kind === 'category' && modal.editing
      ? modal.editing.coaName ?? ''
      : ''
  );
  const [catRequiresVehicle, setCatRequiresVehicle] = useState(
    modal.kind === 'category' && modal.editing
      ? modal.editing.requiresVehicle
      : false
  );

  // Vendor fields
  const [vndCode, setVndCode] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.code : ''
  );
  const [vndName, setVndName] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.name : ''
  );
  const [vndCategoryDefault, setVndCategoryDefault] = useState(
    modal.kind === 'vendor' && modal.editing
      ? modal.editing.categoryDefault ?? ''
      : ''
  );
  const [vndContact, setVndContact] = useState(
    modal.kind === 'vendor' && modal.editing
      ? modal.editing.contactName ?? ''
      : ''
  );
  const [vndPhone, setVndPhone] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.phone ?? '' : ''
  );
  const [vndEmail, setVndEmail] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.email ?? '' : ''
  );
  const [vndNpwp, setVndNpwp] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.npwp ?? '' : ''
  );
  const [vndBankName, setVndBankName] = useState(
    modal.kind === 'vendor' && modal.editing
      ? modal.editing.bankName ?? ''
      : ''
  );
  const [vndBankAccount, setVndBankAccount] = useState(
    modal.kind === 'vendor' && modal.editing
      ? modal.editing.bankAccount ?? ''
      : ''
  );
  const [vndAddress, setVndAddress] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.address ?? '' : ''
  );
  const [vndNotes, setVndNotes] = useState(
    modal.kind === 'vendor' && modal.editing ? modal.editing.notes ?? '' : ''
  );

  // Vehicle fields
  const [vehPlate, setVehPlate] = useState(
    modal.kind === 'vehicle' && modal.editing ? modal.editing.plateNumber : ''
  );
  const [vehType, setVehType] = useState(
    modal.kind === 'vehicle' && modal.editing ? modal.editing.unitType : ''
  );
  const [vehDeptId, setVehDeptId] = useState(
    modal.kind === 'vehicle' && modal.editing
      ? modal.editing.departmentId
      : departments[0]?.id ?? ''
  );

  const modalTitle =
    modal.kind === 'department'
      ? modal.editing
        ? 'Ubah Data Divisi'
        : 'Tambah Divisi Baru'
      : modal.kind === 'employee'
      ? modal.editing
        ? 'Ubah Data Karyawan'
        : 'Tambah Karyawan / Driver Baru'
      : modal.kind === 'category'
      ? modal.editing
        ? 'Ubah Kategori Biaya'
        : 'Tambah Kategori Biaya Baru'
      : modal.kind === 'vendor'
      ? modal.editing
        ? 'Ubah Vendor / Supplier'
        : 'Tambah Vendor / Supplier Baru'
      : modal.editing
      ? 'Ubah Unit Armada'
      : 'Tambah Unit Armada Baru';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    let res: { ok: boolean; error?: string } = { ok: false };

    if (modal.kind === 'department') {
      const monthlyBudget = parseFormattedNumber(deptBudgetStr);
      const lowBalanceThreshold = parseFormattedNumber(deptThresholdStr);
      if (modal.editing) {
        res = await onUpdateDepartment({
          departmentId: modal.editing.id,
          code: normalizeCode(deptCode),
          name: deptName,
          picName: normalizePersonName(deptPic),
          monthlyBudget,
          lowBalanceThreshold,
          cashCoaCode: deptCashCoaCode.trim(),
        });
      } else {
        res = await onCreateDepartment({
          code: normalizeCode(deptCode),
          name: deptName,
          picName: normalizePersonName(deptPic),
          monthlyBudget,
          lowBalanceThreshold,
          initialBalance: parseFormattedNumber(deptInitialBalanceStr),
          cashCoaCode: deptCashCoaCode.trim() || undefined,
        });
      }
    } else if (modal.kind === 'employee') {
      if (modal.editing) {
        res = await onUpdateEmployee({
          employeeId: modal.editing.id,
          code: normalizeCode(empCode),
          name: normalizePersonName(empName),
          roleTitle: empRoleTitle,
          departmentId: empDeptId,
        });
      } else {
        res = await onCreateEmployee({
          code: normalizeCode(empCode),
          name: normalizePersonName(empName),
          roleTitle: empRoleTitle,
          departmentId: empDeptId,
        });
      }
    } else if (modal.kind === 'category') {
      if (modal.editing) {
        res = await onUpdateCategory({
          categoryId: modal.editing.id,
          code: normalizeCode(catCode),
          name: catName,
          coaCode: catCoaCode.trim(),
          coaName: catCoaName.trim(),
          requiresVehicle: catRequiresVehicle,
        });
      } else {
        res = await onCreateCategory({
          code: normalizeCode(catCode),
          name: catName,
          coaCode: catCoaCode.trim() || undefined,
          coaName: catCoaName.trim() || undefined,
          requiresVehicle: catRequiresVehicle,
        });
      }
    } else if (modal.kind === 'vendor') {
      const payload = {
        code: normalizeCode(vndCode),
        name: vndName.trim(),
        categoryDefault: vndCategoryDefault.trim(),
        contactName: vndContact.trim(),
        phone: vndPhone.trim(),
        email: vndEmail.trim(),
        npwp: vndNpwp.trim(),
        bankName: vndBankName.trim(),
        bankAccount: vndBankAccount.trim(),
        address: vndAddress.trim(),
        notes: vndNotes.trim(),
      };
      if (modal.editing) {
        res = await onUpdateVendor({
          vendorId: modal.editing.id,
          ...payload,
        });
      } else {
        res = await onCreateVendor(payload);
      }
    } else if (modal.kind === 'vehicle') {
      const plateNumber = normalizePlateNumber(vehPlate);
      if (modal.editing) {
        res = await onUpdateVehicle({
          vehicleId: modal.editing.id,
          plateNumber,
          unitType: vehType,
          departmentId: vehDeptId,
        });
      } else {
        res = await onCreateVehicle({
          plateNumber,
          unitType: vehType,
          departmentId: vehDeptId,
        });
      }
    }

    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan data master.');
      return;
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="master-modal-title"
    >
      <div
        className={`w-full ${
          modal.kind === 'vendor' ? 'max-w-xl' : 'max-w-md'
        } max-h-[90vh] overflow-y-auto rounded-xl bg-white border border-slate-200 p-6 shadow-xl`}
      >
        <div className="flex items-center justify-between mb-4">
          <h3
            id="master-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {modalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form data master"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {modal.kind === 'department' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="m-dept-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kode Divisi
                  </label>
                  <input
                    id="m-dept-code"
                    type="text"
                    value={deptCode}
                    onChange={(e) => setDeptCode(normalizeCode(e.target.value))}
                    placeholder="EXP"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label
                    htmlFor="m-dept-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Divisi
                  </label>
                  <input
                    id="m-dept-name"
                    type="text"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="Contoh: Pengiriman Ekspres"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="m-dept-pic"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Penanggung Jawab (PIC)
                </label>
                <input
                  id="m-dept-pic"
                  type="text"
                  value={deptPic}
                  onChange={(e) => setDeptPic(e.target.value)}
                  onBlur={() => setDeptPic(normalizePersonName(deptPic))}
                  placeholder="Contoh: Hendra Wijaya"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="m-dept-budget"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Plafon Bulanan (IDR)
                  </label>
                  <input
                    id="m-dept-budget"
                    type="text"
                    inputMode="numeric"
                    value={deptBudgetStr}
                    onChange={(e) =>
                      setDeptBudgetStr(formatNumberInput(e.target.value))
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-dept-threshold"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Batas Peringatan (IDR)
                  </label>
                  <input
                    id="m-dept-threshold"
                    type="text"
                    inputMode="numeric"
                    value={deptThresholdStr}
                    onChange={(e) =>
                      setDeptThresholdStr(formatNumberInput(e.target.value))
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="m-dept-coa"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Kode Akun Kas Kecil / COA (Opsional)
                </label>
                <input
                  id="m-dept-coa"
                  type="text"
                  value={deptCashCoaCode}
                  onChange={(e) => setDeptCashCoaCode(e.target.value)}
                  placeholder="Default: 1-10101"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              {!modal.editing && (
                <div>
                  <label
                    htmlFor="m-dept-balance"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Saldo Awal Kas Kecil (IDR)
                  </label>
                  <input
                    id="m-dept-balance"
                    type="text"
                    inputMode="numeric"
                    value={deptInitialBalanceStr}
                    onChange={(e) =>
                      setDeptInitialBalanceStr(
                        formatNumberInput(e.target.value)
                      )
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              )}
            </>
          )}

          {modal.kind === 'employee' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="m-emp-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    NIK / Kode
                  </label>
                  <input
                    id="m-emp-code"
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(normalizeCode(e.target.value))}
                    placeholder="KRY-007"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label
                    htmlFor="m-emp-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="m-emp-name"
                    type="text"
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    onBlur={() => setEmpName(normalizePersonName(empName))}
                    placeholder="Contoh: Rahmat Hidayat"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="m-emp-role"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Jabatan / Peran
                </label>
                <input
                  id="m-emp-role"
                  type="text"
                  value={empRoleTitle}
                  onChange={(e) => setEmpRoleTitle(e.target.value)}
                  placeholder="Contoh: Driver Trailer 40ft"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="m-emp-dept"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Divisi Default
                </label>
                <select
                  id="m-emp-dept"
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {modal.kind === 'category' && (
            <>
              <div>
                <label
                  htmlFor="m-cat-code"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Kode Kategori
                </label>
                <input
                  id="m-cat-code"
                  type="text"
                  value={catCode}
                  onChange={(e) => setCatCode(normalizeCode(e.target.value))}
                  placeholder="KAT-PKT"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="m-cat-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nama Kategori Biaya
                </label>
                <input
                  id="m-cat-name"
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Contoh: Bahan Baku / ATK / Transportasi"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="m-cat-coa-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kode Akun COA (Opsional)
                  </label>
                  <input
                    id="m-cat-coa-code"
                    type="text"
                    value={catCoaCode}
                    onChange={(e) => setCatCoaCode(e.target.value)}
                    placeholder="Contoh: 5-10101 / 6-10200"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-cat-coa-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Akun COA (Opsional)
                  </label>
                  <input
                    id="m-cat-coa-name"
                    type="text"
                    value={catCoaName}
                    onChange={(e) => setCatCoaName(e.target.value)}
                    placeholder="Default: Beban [Kategori]"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catRequiresVehicle}
                  onChange={(e) => setCatRequiresVehicle(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                <span>
                  Terkait unit armada (tampilkan saran No. Polisi saat
                  pengajuan)
                </span>
              </label>
            </>
          )}

          {modal.kind === 'vendor' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="m-vnd-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kode Vendor
                  </label>
                  <input
                    id="m-vnd-code"
                    type="text"
                    value={vndCode}
                    onChange={(e) => setVndCode(normalizeCode(e.target.value))}
                    placeholder="VND-004"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="m-vnd-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Vendor / Toko / Supplier
                  </label>
                  <input
                    id="m-vnd-name"
                    type="text"
                    value={vndName}
                    onChange={(e) => setVndName(e.target.value)}
                    placeholder="Contoh: CV Sumber Kopi Nusantara"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="m-vnd-cat"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kategori Biaya Default (Opsional)
                  </label>
                  <select
                    id="m-vnd-cat"
                    value={vndCategoryDefault}
                    onChange={(e) => setVndCategoryDefault(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="">— Bebas / Tidak dikunci —</option>
                    {categories
                      .filter((c) => c.active || c.name === vndCategoryDefault)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="m-vnd-contact"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Kontak / PIC (Opsional)
                  </label>
                  <input
                    id="m-vnd-contact"
                    type="text"
                    value={vndContact}
                    onChange={(e) => setVndContact(e.target.value)}
                    placeholder="Contoh: Pak Agus"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="m-vnd-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    No. Telepon / WhatsApp
                  </label>
                  <input
                    id="m-vnd-phone"
                    type="text"
                    value={vndPhone}
                    onChange={(e) => setVndPhone(e.target.value)}
                    placeholder="0812-3456-7890"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-vnd-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email (Opsional)
                  </label>
                  <input
                    id="m-vnd-email"
                    type="email"
                    value={vndEmail}
                    onChange={(e) => setVndEmail(e.target.value)}
                    placeholder="billing@supplier.id"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="m-vnd-bank"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Bank (Opsional)
                  </label>
                  <input
                    id="m-vnd-bank"
                    type="text"
                    value={vndBankName}
                    onChange={(e) => setVndBankName(e.target.value)}
                    placeholder="BCA / Mandiri"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-vnd-acct"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    No. Rekening
                  </label>
                  <input
                    id="m-vnd-acct"
                    type="text"
                    value={vndBankAccount}
                    onChange={(e) => setVndBankAccount(e.target.value)}
                    placeholder="1234567890"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-vnd-npwp"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    NPWP (Opsional)
                  </label>
                  <input
                    id="m-vnd-npwp"
                    type="text"
                    value={vndNpwp}
                    onChange={(e) => setVndNpwp(e.target.value)}
                    placeholder="01.234.567.8-901.000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="m-vnd-address"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Alamat (Opsional)
                </label>
                <input
                  id="m-vnd-address"
                  type="text"
                  value={vndAddress}
                  onChange={(e) => setVndAddress(e.target.value)}
                  placeholder="Jl. Raya Industri No. 12, Jakarta"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="m-vnd-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="m-vnd-notes"
                  type="text"
                  value={vndNotes}
                  onChange={(e) => setVndNotes(e.target.value)}
                  placeholder="Info termin, jam kirim, atau produk utama"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </>
          )}

          {modal.kind === 'vehicle' && (
            <>
              <div>
                <label
                  htmlFor="m-veh-plate"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nomor Polisi
                </label>
                <input
                  id="m-veh-plate"
                  type="text"
                  value={vehPlate}
                  onChange={(e) => setVehPlate(e.target.value.toUpperCase())}
                  onBlur={() => setVehPlate(normalizePlateNumber(vehPlate))}
                  placeholder="B 9912 KRG"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="m-veh-type"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Jenis / Tipe Armada
                </label>
                <input
                  id="m-veh-type"
                  type="text"
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value)}
                  placeholder="Contoh: Wingbox Tronton"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="m-veh-dept"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Divisi Pengelola
                </label>
                <select
                  id="m-veh-dept"
                  value={vehDeptId}
                  onChange={(e) => setVehDeptId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-700" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
