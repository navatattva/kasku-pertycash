import { useMemo, useState } from 'react';
import { History, Pencil } from 'lucide-react';
import type {
  Department,
  MasterCategory,
  MasterEmployee,
  MasterVehicle,
  MasterVendor,
} from '../../types/pettycash.ts';
import { formatIDR } from '../../utils/formatters.ts';
import type { VendorSpendSummary } from '../../utils/pettycashLogic.ts';
import { TablePagination } from '../ui/TablePagination.tsx';
import { MasterStatusIndicator } from './MasterStatusIndicator.tsx';
import type {
  MasterDataCallbacks,
  MasterModalState,
} from './masterShared.ts';

type StatusFilter = 'all' | 'active' | 'inactive';

function StatusFilterSelect({
  value,
  onChange,
  label,
}: {
  value: StatusFilter;
  onChange: (next: StatusFilter) => void;
  label: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as StatusFilter)}
      aria-label={`Filter status ${label}`}
      className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
    >
      <option value="all">Semua Status</option>
      <option value="active">Aktif</option>
      <option value="inactive">Nonaktif</option>
    </select>
  );
}

function useMasterPagination<T>(
  items: T[],
  isActiveFn: (item: T) => boolean,
  defaultPageSize = 10
) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return items;
    const wantActive = statusFilter === 'active';
    return items.filter((item) => isActiveFn(item) === wantActive);
  }, [items, statusFilter, isActiveFn]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const handleStatusChange = (next: StatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  return {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  };
}

interface DepartmentsTableProps {
  departments: Department[];
  canManage: boolean;
  onEdit: (modal: MasterModalState) => void;
  onUpdateDepartment: MasterDataCallbacks['onUpdateDepartment'];
}

export function DepartmentsMasterTable({
  departments,
  canManage,
  onEdit,
  onUpdateDepartment,
}: DepartmentsTableProps) {
  const {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  } = useMasterPagination(departments, (d) => d.active !== false);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Divisi Operasional
          </h2>
          <p className="text-xs text-slate-500">
            Divisi aktif otomatis muncul pada dropdown form pengajuan petty cash.
          </p>
        </div>
        <StatusFilterSelect
          value={statusFilter}
          onChange={handleStatusChange}
          label="divisi"
        />
      </div>
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Belum ada divisi yang cocok dengan filter atau pencarian.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                <th className="py-3 px-4 whitespace-nowrap">Nama Divisi</th>
                <th className="py-3 px-4 whitespace-nowrap">PIC</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Plafon Bulanan
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Batas Peringatan
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                {canManage && (
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((d) => {
                const isActive = d.active !== false;
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                      {d.code}
                    </td>
                    <td
                      className="py-3.5 px-4 font-medium text-slate-900 max-w-[220px] truncate"
                      title={d.name}
                    >
                      {d.name}
                    </td>
                    <td
                      className="py-3.5 px-4 text-slate-700 max-w-[180px] truncate"
                      title={d.picName}
                    >
                      {d.picName}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatIDR(d.monthlyBudget)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatIDR(d.lowBalanceThreshold)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <MasterStatusIndicator active={isActive} />
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onEdit({ kind: 'department', editing: d })
                            }
                            aria-label={`Ubah divisi ${d.name}`}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDepartment({
                                departmentId: d.id,
                                code: d.code,
                                name: d.name,
                                picName: d.picName,
                                monthlyBudget: d.monthlyBudget,
                                lowBalanceThreshold: d.lowBalanceThreshold,
                                active: !isActive,
                              })
                            }
                            aria-label={`${isActive ? 'Nonaktifkan' : 'Aktifkan'} divisi ${d.name}`}
                            className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <TablePagination
        totalItems={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="divisi"
      />
    </section>
  );
}

interface EmployeesTableProps {
  employees: MasterEmployee[];
  deptMap: Map<string, Department>;
  canManage: boolean;
  onEdit: (modal: MasterModalState) => void;
  onUpdateEmployee: MasterDataCallbacks['onUpdateEmployee'];
}

export function EmployeesMasterTable({
  employees,
  deptMap,
  canManage,
  onEdit,
  onUpdateEmployee,
}: EmployeesTableProps) {
  const [deptFilter, setDeptFilter] = useState<string>('all');

  const deptOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const emp of employees) {
      if (!seen.has(emp.departmentId)) {
        seen.set(
          emp.departmentId,
          deptMap.get(emp.departmentId)?.name ?? emp.departmentId
        );
      }
    }
    return Array.from(seen.entries());
  }, [employees, deptMap]);

  const deptFiltered = useMemo(() => {
    if (deptFilter === 'all') return employees;
    return employees.filter((e) => e.departmentId === deptFilter);
  }, [employees, deptFilter]);

  const {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  } = useMasterPagination(deptFiltered, (e) => e.active);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Karyawan &amp; Driver Pemohon
          </h2>
          <p className="text-xs text-slate-500">
            Memastikan penulisan nama pemohon di setiap transaksi dan laporan
            tetap seragam tanpa salah ketik.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {deptOptions.length > 1 && (
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter divisi karyawan"
              className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1434cb] focus:outline-none"
            >
              <option value="all">Semua Divisi</option>
              {deptOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <StatusFilterSelect
            value={statusFilter}
            onChange={handleStatusChange}
            label="karyawan"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Belum ada karyawan yang cocok dengan filter atau pencarian.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">NIK / Kode</th>
                <th className="py-3 px-4 whitespace-nowrap">Nama Lengkap</th>
                <th className="py-3 px-4 whitespace-nowrap">Jabatan / Peran</th>
                <th className="py-3 px-4 whitespace-nowrap">Divisi Default</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                {canManage && (
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((emp) => {
                const deptName =
                  deptMap.get(emp.departmentId)?.name ?? emp.departmentId;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                      {emp.code}
                    </td>
                    <td
                      className="py-3.5 px-4 font-medium text-slate-900 max-w-[200px] truncate"
                      title={emp.name}
                    >
                      {emp.name}
                    </td>
                    <td
                      className="py-3.5 px-4 text-slate-700 max-w-[180px] truncate"
                      title={emp.roleTitle}
                    >
                      {emp.roleTitle}
                    </td>
                    <td
                      className="py-3.5 px-4 text-slate-700 max-w-[180px] truncate"
                      title={deptName}
                    >
                      {deptName}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <MasterStatusIndicator active={emp.active} />
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onEdit({ kind: 'employee', editing: emp })
                            }
                            aria-label={`Ubah karyawan ${emp.name}`}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEmployee({
                                employeeId: emp.id,
                                active: !emp.active,
                              })
                            }
                            aria-label={`${emp.active ? 'Nonaktifkan' : 'Aktifkan'} karyawan ${emp.name}`}
                            className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {emp.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <TablePagination
        totalItems={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="karyawan"
      />
    </section>
  );
}

interface CategoriesTableProps {
  categories: MasterCategory[];
  canManage: boolean;
  onEdit: (modal: MasterModalState) => void;
  onUpdateCategory: MasterDataCallbacks['onUpdateCategory'];
}

export function CategoriesMasterTable({
  categories,
  canManage,
  onEdit,
  onUpdateCategory,
}: CategoriesTableProps) {
  const {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  } = useMasterPagination(categories, (c) => c.active);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Kategori Pengeluaran &amp; Mapping COA
          </h2>
          <p className="text-xs text-slate-500">
            Mengelompokkan pengeluaran operasional dan memetakan kode akun (Chart
            of Accounts) untuk ekspor jurnal Accurate, Jurnal.id, Odoo, ERPNext,
            SAP B1, NetSuite, dan Xero.
          </p>
        </div>
        <StatusFilterSelect
          value={statusFilter}
          onChange={handleStatusChange}
          label="kategori"
        />
      </div>
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Belum ada kategori yang cocok dengan filter atau pencarian.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                <th className="py-3 px-4 whitespace-nowrap">Nama Kategori</th>
                <th className="py-3 px-4 whitespace-nowrap">Kode COA</th>
                <th className="py-3 px-4 whitespace-nowrap">Nama Akun COA</th>
                <th className="py-3 px-4 whitespace-nowrap">Unit / Aset</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                {canManage && (
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((cat) => {
                const coaCode = cat.coaCode || `6-10-${cat.code.toUpperCase()}`;
                const coaName = cat.coaName || `Beban ${cat.name}`;
                return (
                  <tr key={cat.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {cat.code}
                    </td>
                    <td
                      className="py-3.5 px-4 font-medium text-slate-900 max-w-[200px] truncate"
                      title={cat.name}
                    >
                      {cat.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                      {coaCode}
                    </td>
                    <td
                      className="py-3.5 px-4 text-xs text-slate-600 max-w-[220px] truncate"
                      title={coaName}
                    >
                      {coaName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {cat.requiresVehicle ? 'Disarankan' : 'Opsional'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <MasterStatusIndicator active={cat.active} />
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onEdit({ kind: 'category', editing: cat })
                            }
                            aria-label={`Ubah kategori ${cat.name}`}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCategory({
                                categoryId: cat.id,
                                active: !cat.active,
                              })
                            }
                            aria-label={`${cat.active ? 'Nonaktifkan' : 'Aktifkan'} kategori ${cat.name}`}
                            className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {cat.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <TablePagination
        totalItems={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="kategori"
      />
    </section>
  );
}

interface VehiclesTableProps {
  vehicles: MasterVehicle[];
  deptMap: Map<string, Department>;
  canManage: boolean;
  onEdit: (modal: MasterModalState) => void;
  onUpdateVehicle: MasterDataCallbacks['onUpdateVehicle'];
}

export function VehiclesMasterTable({
  vehicles,
  deptMap,
  canManage,
  onEdit,
  onUpdateVehicle,
}: VehiclesTableProps) {
  const {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  } = useMasterPagination(vehicles, (v) => v.active);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Armada &amp; Nomor Polisi
          </h2>
          <p className="text-xs text-slate-500">
            Daftar resmi kendaraan operasional agar pencatatan BBM, tol, dan
            perawatan per unit truk seragam.
          </p>
        </div>
        <StatusFilterSelect
          value={statusFilter}
          onChange={handleStatusChange}
          label="armada"
        />
      </div>
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Belum ada armada yang cocok dengan filter atau pencarian.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">No. Polisi</th>
                <th className="py-3 px-4 whitespace-nowrap">Jenis Unit Armada</th>
                <th className="py-3 px-4 whitespace-nowrap">Divisi Pengelola</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                {canManage && (
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((v) => {
                const deptName =
                  deptMap.get(v.departmentId)?.name ?? v.departmentId;
                return (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                      {v.plateNumber}
                    </td>
                    <td
                      className="py-3.5 px-4 text-slate-800 max-w-[220px] truncate"
                      title={v.unitType}
                    >
                      {v.unitType}
                    </td>
                    <td
                      className="py-3.5 px-4 text-slate-700 max-w-[180px] truncate"
                      title={deptName}
                    >
                      {deptName}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <MasterStatusIndicator active={v.active} />
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEdit({ kind: 'vehicle', editing: v })}
                            aria-label={`Ubah armada ${v.plateNumber}`}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateVehicle({
                                vehicleId: v.id,
                                active: !v.active,
                              })
                            }
                            aria-label={`${v.active ? 'Nonaktifkan' : 'Aktifkan'} armada ${v.plateNumber}`}
                            className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {v.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <TablePagination
        totalItems={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="armada"
      />
    </section>
  );
}

interface VendorsTableProps {
  vendors: MasterVendor[];
  summaryMap: Map<string, VendorSpendSummary>;
  canManage: boolean;
  onEdit: (modal: MasterModalState) => void;
  onViewHistory: (vendor: MasterVendor) => void;
  onUpdateVendor: MasterDataCallbacks['onUpdateVendor'];
}

export function VendorsMasterTable({
  vendors,
  summaryMap,
  canManage,
  onEdit,
  onViewHistory,
  onUpdateVendor,
}: VendorsTableProps) {
  const {
    statusFilter,
    handleStatusChange,
    filtered,
    paginated,
    safePage,
    pageSize,
    setPage,
    setPageSize,
  } = useMasterPagination(vendors, (v) => v.active);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Vendor / Supplier Operasional
          </h2>
          <p className="text-xs text-slate-500">
            Catat pemasok rutin agar pilihan vendor saat pengajuan petty cash
            seragam, beserta akumulasi total belanja &amp; riwayat nota per
            supplier.
          </p>
        </div>
        <StatusFilterSelect
          value={statusFilter}
          onChange={handleStatusChange}
          label="vendor"
        />
      </div>
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Belum ada vendor / supplier yang cocok dengan filter atau pencarian.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-3 whitespace-nowrap">Kode</th>
                <th className="py-3 px-3 whitespace-nowrap">Nama Vendor</th>
                <th className="py-3 px-3 whitespace-nowrap">Kontak</th>
                <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                <th className="py-3 px-3 whitespace-nowrap">Rekening</th>
                <th className="py-3 px-3 whitespace-nowrap">NPWP</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  Total Belanja
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  Transaksi
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((v) => {
                const stats = summaryMap.get(v.id);
                const contactText = [v.contactName, v.phone]
                  .filter(Boolean)
                  .join(' · ');
                const bankText =
                  v.bankName && v.bankAccount
                    ? `${v.bankName} ${v.bankAccount}`
                    : '';
                const approvedCount = stats?.approvedCount ?? 0;
                const pendingCount = stats?.pendingCount ?? 0;
                return (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono text-xs font-semibold text-[#1434cb] whitespace-nowrap">
                      {v.code}
                    </td>
                    <td
                      className="py-3 px-3 font-medium text-slate-900 max-w-[190px] truncate"
                      title={v.name}
                    >
                      {v.name}
                    </td>
                    <td
                      className="py-3 px-3 text-xs text-slate-600 max-w-[170px] truncate"
                      title={contactText || 'Belum ada info kontak'}
                    >
                      {contactText || <span className="text-slate-400">-</span>}
                    </td>
                    <td
                      className="py-3 px-3 text-xs text-slate-700 max-w-[140px] truncate"
                      title={v.categoryDefault || 'Bebas / Umum'}
                    >
                      {v.categoryDefault || (
                        <span className="text-slate-400">Umum</span>
                      )}
                    </td>
                    <td
                      className="py-3 px-3 font-mono text-xs text-slate-800 whitespace-nowrap"
                      title={bankText || 'Belum ada rekening'}
                    >
                      {bankText || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {v.npwp || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatIDR(stats?.totalSpent ?? 0)}
                    </td>
                    <td
                      className="py-3 px-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap"
                      title={`${approvedCount} transaksi cair, ${pendingCount} transaksi pending`}
                    >
                      {approvedCount} cair
                      {pendingCount > 0 ? ` / ${pendingCount} pnd` : ''}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <MasterStatusIndicator active={v.active} />
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewHistory(v)}
                          aria-label={`Riwayat belanja ${v.name}`}
                          className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>Riwayat</span>
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onEdit({ kind: 'vendor', editing: v })
                              }
                              aria-label={`Ubah vendor ${v.name}`}
                              className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateVendor({
                                  vendorId: v.id,
                                  active: !v.active,
                                })
                              }
                              aria-label={`${v.active ? 'Nonaktifkan' : 'Aktifkan'} vendor ${v.name}`}
                              className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {v.active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </>
                        )}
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
        totalItems={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="vendor"
      />
    </section>
  );
}
