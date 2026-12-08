import test from 'node:test';
import assert from 'node:assert/strict';
import type { MasterVendor, PettyCashRequest } from '../../types/pettycash.ts';
import {
  summarizeVendorSpend,
  validateMasterVendorInput,
} from './vendors.ts';

test('validateMasterVendorInput normalizes code/email and rejects invalid inputs', () => {
  const ok = validateMasterVendorInput({
    code: 'vnd-001',
    name: '  CV   Sumber  Kopi  Nusantara ',
    contactName: 'Agus Pratama',
    phone: '0812-3456-7890',
    email: 'ORDER@SumberKopi.ID ',
    npwp: '01.234.567.8-901.000',
    bankName: 'BCA',
    bankAccount: '1234567890',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized?.code, 'VND-001');
  assert.equal(ok.normalized?.name, 'CV Sumber Kopi Nusantara');
  assert.equal(ok.normalized?.email, 'order@sumberkopi.id');

  const badCode = validateMasterVendorInput({ code: 'A', name: 'Toko Jaya' });
  assert.equal(badCode.valid, false);

  const badEmail = validateMasterVendorInput({
    code: 'VND-002',
    name: 'Toko Jaya',
    email: 'bukan-email',
  });
  assert.equal(badEmail.valid, false);

  const badPhone = validateMasterVendorInput({
    code: 'VND-003',
    name: 'Toko Jaya',
    phone: '123',
  });
  assert.equal(badPhone.valid, false);
});

test('summarizeVendorSpend aggregates approved, pending, split topCategory, and month filters', () => {
  const vendors: MasterVendor[] = [
    {
      id: 'vnd-1',
      code: 'VND-001',
      name: 'TB Makmur Jaya',
      categoryDefault: 'Bahan Baku Segar',
      active: true,
      updatedAt: '2026-11-01T08:00:00.000Z',
    },
    {
      id: 'vnd-2',
      code: 'VND-002',
      name: 'Bengkel Maju',
      active: true,
      updatedAt: '2026-11-01T08:00:00.000Z',
    },
  ];

  const requests: PettyCashRequest[] = [
    {
      id: 'r1',
      requestNumber: 'PC-202611-001',
      departmentId: 'dept-1',
      requesterName: 'Budi',
      title: 'Belanja Susu & Cup',
      category: 'Bahan Baku Segar',
      vendorId: 'vnd-1',
      vendorName: 'TB Makmur Jaya',
      lineItems: [
        { id: 'l1', description: 'Susu', category: 'Bahan Baku Segar', amount: 150_000 },
        { id: 'l2', description: 'Cup', category: 'Kemasan & Cup', amount: 350_000 },
      ],
      amount: 500_000,
      notes: '',
      receiptRef: 'INV-1',
      status: 'approved',
      approval: {
        roleLabel: 'Direktur',
        status: 'approved',
        approverName: 'Hendra',
        decidedAt: '2026-11-05T10:00:00.000Z',
      },
      createdAt: '2026-11-05T08:00:00.000Z',
      updatedAt: '2026-11-05T10:00:00.000Z',
      disbursedAt: '2026-11-05T10:00:00.000Z',
    },
    {
      id: 'r2',
      requestNumber: 'PC-202611-002',
      departmentId: 'dept-1',
      requesterName: 'Siti',
      title: 'Belanja Gula',
      category: 'Bahan Baku Segar',
      vendorId: 'vnd-1',
      vendorName: 'TB Makmur Jaya',
      amount: 200_000,
      notes: '',
      receiptRef: 'INV-2',
      status: 'pending_director',
      approval: { roleLabel: 'Direktur', status: 'pending' },
      createdAt: '2026-11-10T08:00:00.000Z',
      updatedAt: '2026-11-10T08:00:00.000Z',
    },
    {
      id: 'r3',
      requestNumber: 'PC-202610-009',
      departmentId: 'dept-2',
      requesterName: 'Andi',
      title: 'Ganti Oli',
      category: 'Perawatan Ringan Armada',
      vendorId: 'vnd-2',
      vendorName: 'Bengkel Maju',
      amount: 400_000,
      notes: '',
      receiptRef: 'INV-3',
      status: 'approved',
      approval: {
        roleLabel: 'Direktur',
        status: 'approved',
        approverName: 'Hendra',
        decidedAt: '2026-10-15T10:00:00.000Z',
      },
      createdAt: '2026-10-15T08:00:00.000Z',
      updatedAt: '2026-10-15T10:00:00.000Z',
      disbursedAt: '2026-10-15T10:00:00.000Z',
    },
  ];

  const allTime = summarizeVendorSpend({ vendors, requests });
  const v1 = allTime.find((s) => s.vendorId === 'vnd-1')!;
  const v2 = allTime.find((s) => s.vendorId === 'vnd-2')!;
  assert.equal(v1.totalSpent, 500_000);
  assert.equal(v1.approvedCount, 1);
  assert.equal(v1.pendingCount, 1);
  assert.equal(v1.pendingAmount, 200_000);
  assert.equal(v1.averageSpent, 500_000);
  assert.equal(v1.topCategory, 'Kemasan & Cup');
  assert.equal(v2.totalSpent, 400_000);

  const novOnly = summarizeVendorSpend({
    vendors,
    requests,
    monthKey: '2026-11',
  });
  assert.equal(novOnly.find((s) => s.vendorId === 'vnd-1')?.totalSpent, 500_000);
  assert.equal(novOnly.find((s) => s.vendorId === 'vnd-2')?.totalSpent, 0);
});
