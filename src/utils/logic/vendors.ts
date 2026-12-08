import type {
  MasterVendor,
  PettyCashRequest,
} from '../../types/pettycash.ts';
import { normalizeCode } from '../formatters.ts';

export interface RawMasterVendorInput {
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
}

export interface NormalizedMasterVendorInput {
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
}

export interface VendorValidationResult {
  valid: boolean;
  error?: string;
  normalized?: NormalizedMasterVendorInput;
}

export interface VendorSpendSummary {
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  active: boolean;
  categoryDefault?: string;
  approvedCount: number;
  pendingCount: number;
  totalSpent: number;
  pendingAmount: number;
  averageSpent: number;
  lastTransactionAt?: string;
  topCategory?: string;
}

const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateMasterVendorInput(
  input: RawMasterVendorInput
): VendorValidationResult {
  const code = normalizeCode(String(input.code ?? '')).slice(0, 24);
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
  const categoryDefault =
    String(input.categoryDefault ?? '').trim().slice(0, 80) || undefined;
  const contactName =
    String(input.contactName ?? '').trim().replace(/\s+/g, ' ').slice(0, 80) ||
    undefined;
  const phone =
    String(input.phone ?? '').trim().replace(/\s+/g, ' ').slice(0, 32) ||
    undefined;
  const emailRaw = String(input.email ?? '').trim().toLowerCase().slice(0, 100);
  const email = emailRaw || undefined;
  const address = String(input.address ?? '').trim().slice(0, 220) || undefined;
  const npwp = String(input.npwp ?? '').trim().slice(0, 32) || undefined;
  const bankName =
    String(input.bankName ?? '').trim().slice(0, 50) || undefined;
  const bankAccount =
    String(input.bankAccount ?? '').trim().slice(0, 40) || undefined;
  const notes = String(input.notes ?? '').trim().slice(0, 240) || undefined;

  if (code.length < 2) {
    return {
      valid: false,
      error: 'Kode vendor minimal 2 karakter (contoh: VND-001).',
    };
  }
  if (name.length < 2) {
    return {
      valid: false,
      error: 'Nama vendor / supplier minimal 2 karakter.',
    };
  }
  if (email && !BASIC_EMAIL_RE.test(email)) {
    return {
      valid: false,
      error: 'Format alamat email vendor tidak valid.',
    };
  }
  if (phone && phone.replace(/[^0-9]/g, '').length < 6) {
    return {
      valid: false,
      error: 'Nomor telepon / WhatsApp vendor minimal 6 digit angka.',
    };
  }

  return {
    valid: true,
    normalized: {
      code,
      name,
      ...(categoryDefault ? { categoryDefault } : {}),
      ...(contactName ? { contactName } : {}),
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      ...(address ? { address } : {}),
      ...(npwp ? { npwp } : {}),
      ...(bankName ? { bankName } : {}),
      ...(bankAccount ? { bankAccount } : {}),
      ...(notes ? { notes } : {}),
    },
  };
}

export function summarizeVendorSpend(params: {
  vendors: readonly MasterVendor[];
  requests: readonly PettyCashRequest[];
  monthKey?: string;
  departmentId?: string;
}): VendorSpendSummary[] {
  const { vendors, requests, monthKey, departmentId } = params;

  const statsMap = new Map<
    string,
    {
      approvedCount: number;
      pendingCount: number;
      totalSpent: number;
      pendingAmount: number;
      lastTransactionAt?: string;
      categoryTotals: Map<string, number>;
    }
  >();

  for (const v of vendors) {
    statsMap.set(v.id, {
      approvedCount: 0,
      pendingCount: 0,
      totalSpent: 0,
      pendingAmount: 0,
      categoryTotals: new Map(),
    });
  }

  for (const req of requests) {
    if (!req.vendorId) continue;
    const bucket = statsMap.get(req.vendorId);
    if (!bucket) continue;

    if (departmentId && departmentId !== 'all' && req.departmentId !== departmentId) {
      continue;
    }

    const refIso =
      req.status === 'approved'
        ? req.disbursedAt || req.updatedAt || req.createdAt
        : req.createdAt;

    if (monthKey && refIso.slice(0, 7) !== monthKey) {
      continue;
    }

    if (req.status === 'approved') {
      bucket.approvedCount += 1;
      bucket.totalSpent += req.amount;
      if (!bucket.lastTransactionAt || refIso > bucket.lastTransactionAt) {
        bucket.lastTransactionAt = refIso;
      }
      if (Array.isArray(req.lineItems) && req.lineItems.length > 0) {
        for (const item of req.lineItems) {
          bucket.categoryTotals.set(
            item.category,
            (bucket.categoryTotals.get(item.category) ?? 0) + item.amount
          );
        }
      } else {
        bucket.categoryTotals.set(
          req.category,
          (bucket.categoryTotals.get(req.category) ?? 0) + req.amount
        );
      }
    } else if (req.status === 'pending_director') {
      bucket.pendingCount += 1;
      bucket.pendingAmount += req.amount;
    }
  }

  return vendors.map((v) => {
    const bucket = statsMap.get(v.id)!;
    let topCategory: string | undefined;
    let topAmount = -1;
    for (const [cat, amt] of bucket.categoryTotals.entries()) {
      if (amt > topAmount) {
        topAmount = amt;
        topCategory = cat;
      }
    }
    return {
      vendorId: v.id,
      vendorCode: v.code,
      vendorName: v.name,
      active: v.active,
      categoryDefault: v.categoryDefault,
      approvedCount: bucket.approvedCount,
      pendingCount: bucket.pendingCount,
      totalSpent: bucket.totalSpent,
      pendingAmount: bucket.pendingAmount,
      averageSpent:
        bucket.approvedCount > 0
          ? Math.round(bucket.totalSpent / bucket.approvedCount)
          : 0,
      lastTransactionAt: bucket.lastTransactionAt,
      topCategory,
    };
  });
}
