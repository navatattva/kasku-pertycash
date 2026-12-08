import crypto from 'node:crypto';
import type {
  PettyCashRequest,
  RecurringExpenseTemplate,
  RecurringFrequency,
} from '../../src/types/pettycash.ts';
import {
  computeNextDueDate,
  validateRecurringTemplateInput,
} from '../../src/utils/pettycashLogic.ts';
import { isValidActiveCategory, memoryDb, writeDbAtomically } from '../db.ts';
import { createPettyCashRequest } from './requestsService.ts';

function ensureRecurringArray(): RecurringExpenseTemplate[] {
  if (!Array.isArray(memoryDb.recurringExpenses)) {
    memoryDb.recurringExpenses = [];
  }
  return memoryDb.recurringExpenses;
}

export function createRecurringExpense(params: {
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
}): { ok: boolean; error?: string; template?: RecurringExpenseTemplate } {
  const dept = memoryDb.departments.find(
    (d) => d.id === params.departmentId && d.active !== false
  );
  if (!dept) {
    return { ok: false, error: 'Unit / divisi tidak ditemukan atau nonaktif.' };
  }

  const employee = params.employeeId
    ? memoryDb.employees.find((e) => e.id === params.employeeId && e.active)
    : undefined;
  const requesterName = employee
    ? employee.name
    : String(params.requesterName ?? '').trim();

  const category = String(params.category ?? '').trim();
  if (!isValidActiveCategory(category)) {
    return {
      ok: false,
      error: 'Kategori pengeluaran tidak ditemukan atau berstatus nonaktif.',
    };
  }

  const vendorList = Array.isArray(memoryDb.vendors) ? memoryDb.vendors : [];
  const vendor = params.vendorId
    ? vendorList.find((v) => v.id === params.vendorId && v.active)
    : undefined;
  if (params.vendorId && !vendor) {
    return {
      ok: false,
      error: 'Vendor / supplier tidak ditemukan atau berstatus nonaktif.',
    };
  }

  const check = validateRecurringTemplateInput({
    title: params.title,
    departmentId: dept.id,
    requesterName,
    category,
    amount: params.amount,
    frequency: params.frequency,
    nextDueDate: params.nextDueDate,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const nowIso = new Date().toISOString();
  const dueDay = Number(params.nextDueDate.slice(8, 10));
  const template: RecurringExpenseTemplate = {
    id: `rec-${crypto.randomUUID().slice(0, 8)}`,
    title: params.title.trim().slice(0, 120),
    departmentId: dept.id,
    ...(employee ? { employeeId: employee.id } : {}),
    requesterName,
    category,
    ...(vendor ? { vendorId: vendor.id, vendorName: vendor.name } : {}),
    amount: params.amount,
    frequency: params.frequency,
    dayOfMonth: params.frequency === 'weekly' ? undefined : dueDay,
    nextDueDate: params.nextDueDate.trim(),
    notes: String(params.notes ?? '').trim().slice(0, 400),
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const list = ensureRecurringArray();
  memoryDb.recurringExpenses = [template, ...list];
  writeDbAtomically(memoryDb);
  return { ok: true, template };
}

export function updateRecurringExpense(params: {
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
}): { ok: boolean; error?: string; template?: RecurringExpenseTemplate } {
  const list = ensureRecurringArray();
  const tpl = list.find((t) => t.id === params.templateId);
  if (!tpl) {
    return { ok: false, error: 'Jadwal pengeluaran rutin tidak ditemukan.' };
  }

  const nextDeptId = params.departmentId ?? tpl.departmentId;
  const dept = memoryDb.departments.find((d) => d.id === nextDeptId);
  if (!dept) {
    return { ok: false, error: 'Unit / divisi tidak ditemukan.' };
  }

  const nextCategory =
    params.category !== undefined ? params.category.trim() : tpl.category;
  if (params.category !== undefined && !isValidActiveCategory(nextCategory)) {
    return {
      ok: false,
      error: 'Kategori pengeluaran tidak ditemukan atau nonaktif.',
    };
  }

  const nextTitle = params.title !== undefined ? params.title.trim() : tpl.title;
  const nextRequester =
    params.requesterName !== undefined
      ? params.requesterName.trim()
      : tpl.requesterName;
  const nextAmount = params.amount !== undefined ? params.amount : tpl.amount;
  const nextFrequency = params.frequency ?? tpl.frequency;
  const nextDueDate =
    params.nextDueDate !== undefined ? params.nextDueDate.trim() : tpl.nextDueDate;

  const check = validateRecurringTemplateInput({
    title: nextTitle,
    departmentId: nextDeptId,
    requesterName: nextRequester,
    category: nextCategory,
    amount: nextAmount,
    frequency: nextFrequency,
    nextDueDate,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  tpl.title = nextTitle.slice(0, 120);
  tpl.departmentId = nextDeptId;
  if (params.employeeId !== undefined) {
    tpl.employeeId = params.employeeId || undefined;
  }
  tpl.requesterName = nextRequester;
  tpl.category = nextCategory;
  if (params.vendorId !== undefined) {
    const cleanedVendorId = params.vendorId.trim();
    if (!cleanedVendorId) {
      tpl.vendorId = undefined;
      tpl.vendorName = undefined;
    } else {
      const vList = Array.isArray(memoryDb.vendors) ? memoryDb.vendors : [];
      const foundVendor = vList.find((v) => v.id === cleanedVendorId);
      if (!foundVendor) {
        return { ok: false, error: 'Vendor / supplier tidak ditemukan.' };
      }
      tpl.vendorId = foundVendor.id;
      tpl.vendorName = foundVendor.name;
    }
  }
  tpl.amount = nextAmount;
  tpl.frequency = nextFrequency;
  tpl.nextDueDate = nextDueDate;
  tpl.dayOfMonth =
    nextFrequency === 'weekly' ? undefined : Number(nextDueDate.slice(8, 10));
  if (typeof params.notes === 'string') {
    tpl.notes = params.notes.trim().slice(0, 400);
  }
  if (typeof params.active === 'boolean') {
    tpl.active = params.active;
  }
  tpl.updatedAt = new Date().toISOString();

  writeDbAtomically(memoryDb);
  return { ok: true, template: tpl };
}

export function deleteRecurringExpense(templateId: string): {
  ok: boolean;
  error?: string;
} {
  const list = ensureRecurringArray();
  const exists = list.some((t) => t.id === templateId);
  if (!exists) {
    return { ok: false, error: 'Jadwal pengeluaran rutin tidak ditemukan.' };
  }
  memoryDb.recurringExpenses = list.filter((t) => t.id !== templateId);
  writeDbAtomically(memoryDb);
  return { ok: true };
}

export function triggerRecurringExpense(params: {
  templateId: string;
  createdByUserId: string;
  amountOverride?: number;
  receiptRef?: string;
  receiptImageUrl?: string;
  receiptImageName?: string;
  notesOverride?: string;
}): {
  ok: boolean;
  error?: string;
  request?: PettyCashRequest;
  template?: RecurringExpenseTemplate;
} {
  const list = ensureRecurringArray();
  const tpl = list.find((t) => t.id === params.templateId);
  if (!tpl) {
    return { ok: false, error: 'Jadwal pengeluaran rutin tidak ditemukan.' };
  }
  if (!tpl.active) {
    return {
      ok: false,
      error: 'Jadwal sedang dijeda. Aktifkan terlebih dahulu sebelum membuat pengajuan.',
    };
  }

  const effectiveAmount =
    params.amountOverride !== undefined && Number.isFinite(params.amountOverride)
      ? params.amountOverride
      : tpl.amount;

  const dueTag = tpl.nextDueDate.slice(0, 7);
  const autoNote = `[Rutin ${dueTag}] ${
    params.notesOverride !== undefined ? params.notesOverride : tpl.notes
  }`.trim();

  const created = createPettyCashRequest({
    departmentId: tpl.departmentId,
    employeeId: tpl.employeeId,
    createdByUserId: params.createdByUserId,
    requesterName: tpl.requesterName,
    title: `${tpl.title} (${dueTag})`,
    category: tpl.category,
    ...(tpl.vendorId ? { vendorId: tpl.vendorId } : {}),
    amount: effectiveAmount,
    notes: autoNote,
    receiptRef:
      params.receiptRef?.trim() ||
      `RUTIN-${tpl.nextDueDate.replace(/-/g, '')}-${tpl.id.slice(-4).toUpperCase()}`,
    receiptImageUrl: params.receiptImageUrl,
    receiptImageName: params.receiptImageName,
    recurringTemplateId: tpl.id,
  });

  if (!created.ok || !created.request) {
    return { ok: false, error: created.error };
  }

  const nowIso = new Date().toISOString();
  tpl.lastGeneratedAt = nowIso;
  tpl.lastRequestNumber = created.request.requestNumber;
  tpl.nextDueDate = computeNextDueDate(
    tpl.nextDueDate,
    tpl.frequency,
    tpl.dayOfMonth
  );
  tpl.updatedAt = nowIso;
  writeDbAtomically(memoryDb);

  return { ok: true, request: created.request, template: tpl };
}
