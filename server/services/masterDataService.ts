import crypto from 'node:crypto';
import type {
  Department,
  MasterCategory,
  MasterEmployee,
  MasterVehicle,
  MasterVendor,
} from '../../src/types/pettycash.ts';
import {
  validateMasterCategoryInput,
  validateMasterDepartmentInput,
  validateMasterEmployeeInput,
  validateMasterVehicleInput,
  validateMasterVendorInput,
} from '../../src/utils/pettycashLogic.ts';
import { memoryDb, writeDbAtomically } from '../db.ts';

export function createDepartment(params: {
  code: string;
  name: string;
  picName: string;
  monthlyBudget: number;
  lowBalanceThreshold: number;
  initialBalance?: number;
  cashCoaCode?: string;
}): { ok: boolean; error?: string } {
  const check = validateMasterDepartmentInput(params);
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, picName, monthlyBudget, lowBalanceThreshold } =
    check.normalized;
  if (memoryDb.departments.some((d) => d.code === code)) {
    return { ok: false, error: `Kode divisi ${code} sudah terdaftar.` };
  }
  const initialBalance = Number.isInteger(params.initialBalance)
    ? Math.max(0, params.initialBalance!)
    : 0;
  const cashCoaCode = (params.cashCoaCode ?? '').trim().slice(0, 30) || undefined;

  const nowIso = new Date().toISOString();
  const newDept: Department = {
    id: `dept-${crypto.randomUUID().slice(0, 6)}`,
    code,
    name,
    picName,
    monthlyBudget,
    balance: initialBalance,
    lowBalanceThreshold,
    ...(cashCoaCode ? { cashCoaCode } : {}),
    active: true,
    updatedAt: nowIso,
  };
  memoryDb.departments = [...memoryDb.departments, newDept];
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function updateDepartmentConfig(params: {
  departmentId: string;
  code?: string;
  name?: string;
  picName: string;
  monthlyBudget: number;
  lowBalanceThreshold: number;
  cashCoaCode?: string;
  active?: boolean;
}): { ok: boolean; error?: string } {
  const dept = memoryDb.departments.find((d) => d.id === params.departmentId);
  if (!dept) {
    return { ok: false, error: 'Divisi tidak ditemukan.' };
  }
  const check = validateMasterDepartmentInput({
    code: params.code ?? dept.code,
    name: params.name ?? dept.name,
    picName: params.picName,
    monthlyBudget: params.monthlyBudget,
    lowBalanceThreshold: params.lowBalanceThreshold,
  });
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, picName, monthlyBudget, lowBalanceThreshold } =
    check.normalized;

  if (
    memoryDb.departments.some((d) => d.id !== dept.id && d.code === code)
  ) {
    return { ok: false, error: `Kode divisi ${code} sudah digunakan.` };
  }

  dept.code = code;
  dept.name = name;
  dept.picName = picName;
  dept.monthlyBudget = monthlyBudget;
  dept.lowBalanceThreshold = lowBalanceThreshold;
  if (typeof params.cashCoaCode === 'string') {
    const cleaned = params.cashCoaCode.trim().slice(0, 30);
    dept.cashCoaCode = cleaned || undefined;
  }
  if (typeof params.active === 'boolean') {
    dept.active = params.active;
  }
  dept.updatedAt = new Date().toISOString();
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function createEmployee(params: {
  code: string;
  name: string;
  roleTitle: string;
  departmentId: string;
}): { ok: boolean; error?: string } {
  const check = validateMasterEmployeeInput(params);
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, roleTitle, departmentId } = check.normalized;
  if (!memoryDb.departments.some((d) => d.id === departmentId)) {
    return { ok: false, error: 'Divisi tidak ditemukan.' };
  }
  if (memoryDb.employees.some((e) => e.code === code)) {
    return { ok: false, error: `Kode karyawan ${code} sudah terdaftar.` };
  }
  const newEmp: MasterEmployee = {
    id: `emp-${crypto.randomUUID().slice(0, 6)}`,
    code,
    name,
    roleTitle,
    departmentId,
    active: true,
    updatedAt: new Date().toISOString(),
  };
  memoryDb.employees = [...memoryDb.employees, newEmp];
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function updateEmployee(params: {
  employeeId: string;
  code?: string;
  name?: string;
  roleTitle?: string;
  departmentId?: string;
  active?: boolean;
}): { ok: boolean; error?: string } {
  const emp = memoryDb.employees.find((e) => e.id === params.employeeId);
  if (!emp) {
    return { ok: false, error: 'Data karyawan tidak ditemukan.' };
  }
  const check = validateMasterEmployeeInput({
    code: params.code ?? emp.code,
    name: params.name ?? emp.name,
    roleTitle: params.roleTitle ?? emp.roleTitle,
    departmentId: params.departmentId ?? emp.departmentId,
  });
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, roleTitle, departmentId } = check.normalized;
  if (!memoryDb.departments.some((d) => d.id === departmentId)) {
    return { ok: false, error: 'Divisi tidak ditemukan.' };
  }
  if (memoryDb.employees.some((e) => e.id !== emp.id && e.code === code)) {
    return { ok: false, error: `Kode karyawan ${code} sudah digunakan.` };
  }

  emp.code = code;
  emp.name = name;
  emp.roleTitle = roleTitle;
  emp.departmentId = departmentId;
  if (typeof params.active === 'boolean') {
    emp.active = params.active;
  }
  emp.updatedAt = new Date().toISOString();
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function createCategory(params: {
  code: string;
  name: string;
  coaCode?: string;
  coaName?: string;
  requiresVehicle: boolean;
}): { ok: boolean; error?: string } {
  const check = validateMasterCategoryInput(params);
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, requiresVehicle } = check.normalized;
  if (memoryDb.categories.some((c) => c.code === code)) {
    return { ok: false, error: `Kode kategori ${code} sudah terdaftar.` };
  }
  if (
    memoryDb.categories.some(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    return { ok: false, error: `Kategori "${name}" sudah terdaftar.` };
  }
  const coaCode = (params.coaCode ?? '').trim().slice(0, 30) || undefined;
  const coaName = (params.coaName ?? '').trim().slice(0, 80) || undefined;
  const newCat: MasterCategory = {
    id: `cat-${crypto.randomUUID().slice(0, 6)}`,
    code,
    name,
    ...(coaCode ? { coaCode } : {}),
    ...(coaName ? { coaName } : {}),
    requiresVehicle,
    active: true,
    updatedAt: new Date().toISOString(),
  };
  memoryDb.categories = [...memoryDb.categories, newCat];
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function updateCategory(params: {
  categoryId: string;
  code?: string;
  name?: string;
  coaCode?: string;
  coaName?: string;
  requiresVehicle?: boolean;
  active?: boolean;
}): { ok: boolean; error?: string } {
  const cat = memoryDb.categories.find((c) => c.id === params.categoryId);
  if (!cat) {
    return { ok: false, error: 'Data kategori tidak ditemukan.' };
  }
  const check = validateMasterCategoryInput({
    code: params.code ?? cat.code,
    name: params.name ?? cat.name,
    requiresVehicle: params.requiresVehicle ?? cat.requiresVehicle,
  });
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { code, name, requiresVehicle } = check.normalized;
  if (memoryDb.categories.some((c) => c.id !== cat.id && c.code === code)) {
    return { ok: false, error: `Kode kategori ${code} sudah digunakan.` };
  }
  if (
    memoryDb.categories.some(
      (c) => c.id !== cat.id && c.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    return { ok: false, error: `Nama kategori "${name}" sudah digunakan.` };
  }

  const oldName = cat.name;
  cat.code = code;
  cat.name = name;
  if (typeof params.coaCode === 'string') {
    cat.coaCode = params.coaCode.trim().slice(0, 30) || undefined;
  }
  if (typeof params.coaName === 'string') {
    cat.coaName = params.coaName.trim().slice(0, 80) || undefined;
  }
  cat.requiresVehicle = requiresVehicle;
  if (typeof params.active === 'boolean') {
    cat.active = params.active;
  }
  cat.updatedAt = new Date().toISOString();

  // Keep historical requests consistent if category display name is edited
  if (oldName !== name) {
    memoryDb.requests = memoryDb.requests.map((r) =>
      r.category === oldName ? { ...r, category: name } : r
    );
  }

  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function createVehicle(params: {
  plateNumber: string;
  unitType: string;
  departmentId: string;
}): { ok: boolean; error?: string } {
  const check = validateMasterVehicleInput(params);
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { plateNumber, unitType, departmentId } = check.normalized;
  if (!memoryDb.departments.some((d) => d.id === departmentId)) {
    return { ok: false, error: 'Divisi armada tidak ditemukan.' };
  }
  if (memoryDb.vehicles.some((v) => v.plateNumber === plateNumber)) {
    return {
      ok: false,
      error: `Nomor polisi ${plateNumber} sudah terdaftar.`,
    };
  }
  const newVeh: MasterVehicle = {
    id: `veh-${crypto.randomUUID().slice(0, 6)}`,
    plateNumber,
    unitType,
    departmentId,
    active: true,
    updatedAt: new Date().toISOString(),
  };
  memoryDb.vehicles = [...memoryDb.vehicles, newVeh];
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function updateVehicle(params: {
  vehicleId: string;
  plateNumber?: string;
  unitType?: string;
  departmentId?: string;
  active?: boolean;
}): { ok: boolean; error?: string } {
  const veh = memoryDb.vehicles.find((v) => v.id === params.vehicleId);
  if (!veh) {
    return { ok: false, error: 'Data armada tidak ditemukan.' };
  }
  const check = validateMasterVehicleInput({
    plateNumber: params.plateNumber ?? veh.plateNumber,
    unitType: params.unitType ?? veh.unitType,
    departmentId: params.departmentId ?? veh.departmentId,
  });
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const { plateNumber, unitType, departmentId } = check.normalized;
  if (!memoryDb.departments.some((d) => d.id === departmentId)) {
    return { ok: false, error: 'Divisi armada tidak ditemukan.' };
  }
  if (
    memoryDb.vehicles.some(
      (v) => v.id !== veh.id && v.plateNumber === plateNumber
    )
  ) {
    return {
      ok: false,
      error: `Nomor polisi ${plateNumber} sudah digunakan.`,
    };
  }

  veh.plateNumber = plateNumber;
  veh.unitType = unitType;
  veh.departmentId = departmentId;
  if (typeof params.active === 'boolean') {
    veh.active = params.active;
  }
  veh.updatedAt = new Date().toISOString();
  writeDbAtomically(memoryDb);
  return { ok: true };
}

function ensureVendorsArray(): MasterVendor[] {
  if (!Array.isArray(memoryDb.vendors)) {
    memoryDb.vendors = [];
  }
  return memoryDb.vendors;
}

export function createVendor(params: {
  code: string;
  name: string;
  categoryDefault?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  npwp?: string;
  bankName?: string;
  bankAccount?: string;
  notes?: string;
}): { ok: boolean; error?: string; vendor?: MasterVendor } {
  const check = validateMasterVendorInput(params);
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }
  const normalized = check.normalized;
  const list = ensureVendorsArray();

  if (list.some((v) => v.code === normalized.code)) {
    return { ok: false, error: `Kode vendor ${normalized.code} sudah terdaftar.` };
  }
  if (
    list.some((v) => v.name.toLowerCase() === normalized.name.toLowerCase())
  ) {
    return {
      ok: false,
      error: `Vendor "${normalized.name}" sudah terdaftar.`,
    };
  }

  const newVendor: MasterVendor = {
    id: `vnd-${crypto.randomUUID().slice(0, 6)}`,
    ...normalized,
    active: true,
    updatedAt: new Date().toISOString(),
  };
  memoryDb.vendors = [...list, newVendor];
  writeDbAtomically(memoryDb);
  return { ok: true, vendor: newVendor };
}

export function updateVendor(params: {
  vendorId: string;
  code?: string;
  name?: string;
  categoryDefault?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  npwp?: string;
  bankName?: string;
  bankAccount?: string;
  notes?: string;
  active?: boolean;
}): { ok: boolean; error?: string; vendor?: MasterVendor } {
  const list = ensureVendorsArray();
  const vendor = list.find((v) => v.id === params.vendorId);
  if (!vendor) {
    return { ok: false, error: 'Data vendor / supplier tidak ditemukan.' };
  }

  const check = validateMasterVendorInput({
    code: params.code !== undefined ? params.code : vendor.code,
    name: params.name !== undefined ? params.name : vendor.name,
    categoryDefault:
      params.categoryDefault !== undefined
        ? params.categoryDefault
        : vendor.categoryDefault,
    contactName:
      params.contactName !== undefined ? params.contactName : vendor.contactName,
    phone: params.phone !== undefined ? params.phone : vendor.phone,
    email: params.email !== undefined ? params.email : vendor.email,
    address: params.address !== undefined ? params.address : vendor.address,
    npwp: params.npwp !== undefined ? params.npwp : vendor.npwp,
    bankName: params.bankName !== undefined ? params.bankName : vendor.bankName,
    bankAccount:
      params.bankAccount !== undefined ? params.bankAccount : vendor.bankAccount,
    notes: params.notes !== undefined ? params.notes : vendor.notes,
  });
  if (!check.valid || !check.normalized) {
    return { ok: false, error: check.error };
  }

  const normalized = check.normalized;
  if (list.some((v) => v.id !== vendor.id && v.code === normalized.code)) {
    return {
      ok: false,
      error: `Kode vendor ${normalized.code} sudah digunakan.`,
    };
  }
  if (
    list.some(
      (v) =>
        v.id !== vendor.id &&
        v.name.toLowerCase() === normalized.name.toLowerCase()
    )
  ) {
    return {
      ok: false,
      error: `Nama vendor "${normalized.name}" sudah digunakan.`,
    };
  }

  const oldName = vendor.name;
  vendor.code = normalized.code;
  vendor.name = normalized.name;
  vendor.categoryDefault = normalized.categoryDefault;
  vendor.contactName = normalized.contactName;
  vendor.phone = normalized.phone;
  vendor.email = normalized.email;
  vendor.address = normalized.address;
  vendor.npwp = normalized.npwp;
  vendor.bankName = normalized.bankName;
  vendor.bankAccount = normalized.bankAccount;
  vendor.notes = normalized.notes;
  if (typeof params.active === 'boolean') {
    vendor.active = params.active;
  }
  vendor.updatedAt = new Date().toISOString();

  if (oldName !== vendor.name) {
    memoryDb.requests = memoryDb.requests.map((r) =>
      r.vendorId === vendor.id ? { ...r, vendorName: vendor.name } : r
    );
    if (Array.isArray(memoryDb.recurringExpenses)) {
      memoryDb.recurringExpenses = memoryDb.recurringExpenses.map((t) =>
        t.vendorId === vendor.id ? { ...t, vendorName: vendor.name } : t
      );
    }
  }

  writeDbAtomically(memoryDb);
  return { ok: true, vendor };
}
