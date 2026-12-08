import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Department,
  DownPaymentRecord,
  MasterCategory,
  PettyCashRequest,
} from '../../types/pettycash.ts';
import {
  buildAccountingJournalEntries,
  computeNextDueDate,
  generateAccountingJournalCsv,
  getRecurringDueStatus,
  normalizeAndValidateLineItems,
  validateRecurringTemplateInput,
} from './accountingAndRecurring.ts';
import { generateMonthlyReport } from './reports.ts';

const SAMPLE_DEPTS: Department[] = [
  {
    id: 'dept-1',
    code: 'OUT-01',
    name: 'Outlet Sudirman',
    picName: 'Rina',
    monthlyBudget: 15_000_000,
    balance: 10_000_000,
    lowBalanceThreshold: 2_000_000,
    cashCoaCode: '1-10105',
    active: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

const SAMPLE_CATEGORIES: MasterCategory[] = [
  {
    id: 'cat-1',
    code: 'BHN',
    name: 'Bahan Baku Segar',
    coaCode: '5-10101',
    coaName: 'HPP - Bahan Baku Segar',
    requiresVehicle: false,
    active: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'cat-2',
    code: 'PKG',
    name: 'Kemasan & Cup',
    coaCode: '5-10201',
    coaName: 'HPP - Kemasan Outlet',
    requiresVehicle: false,
    active: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

test('normalizeAndValidateLineItems validates rows and computes exact total', () => {
  const ok = normalizeAndValidateLineItems([
    { description: 'Susu UHT 10L', category: 'Bahan Baku Segar', amount: 220_000 },
    { description: 'Cup 16oz 200pcs', category: 'Kemasan & Cup', amount: 130_000 },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.items.length, 2);
  assert.equal(ok.totalAmount, 350_000);

  const badDesc = normalizeAndValidateLineItems([
    { description: 'A', category: 'Bahan Baku Segar', amount: 10_000 },
  ]);
  assert.equal(badDesc.valid, false);

  const badAmount = normalizeAndValidateLineItems([
    { description: 'Biji Kopi', category: 'Bahan Baku Segar', amount: 12500.5 },
  ]);
  assert.equal(badAmount.valid, false);
});

test('generateMonthlyReport splits multi-item receipt totals across respective categories', () => {
  const req: PettyCashRequest = {
    id: 'req-split-1',
    requestNumber: 'PC-202611-001',
    departmentId: 'dept-1',
    requesterName: 'Budi',
    title: 'Belanja Harian Pasar & Kemasan',
    category: 'Bahan Baku Segar',
    lineItems: [
      { id: 'i1', description: 'Sayur & Susu', category: 'Bahan Baku Segar', amount: 300_000 },
      { id: 'i2', description: 'Paper Cup & Sedotan', category: 'Kemasan & Cup', amount: 150_000 },
    ],
    amount: 450_000,
    notes: '',
    receiptRef: 'INV-100',
    status: 'approved',
    approval: { roleLabel: 'Direktur', status: 'approved', note: 'OK', approverName: 'Rina', decidedAt: '2026-11-05T10:00:00.000Z' },
    createdAt: '2026-11-05T08:00:00.000Z',
    updatedAt: '2026-11-05T10:00:00.000Z',
    disbursedAt: '2026-11-05T10:00:00.000Z',
  };

  const report = generateMonthlyReport('2026-11', SAMPLE_DEPTS, [req], []);
  assert.equal(report.totalSpent, 450_000);
  const bhn = report.byCategory.find((c) => c.category === 'Bahan Baku Segar');
  const pkg = report.byCategory.find((c) => c.category === 'Kemasan & Cup');
  assert.equal(bhn?.totalSpent, 300_000);
  assert.equal(pkg?.totalSpent, 150_000);
});

test('buildAccountingJournalEntries produces balanced Debit === Kredit for split, taxed, and kasbon entries', () => {
  const splitReq: PettyCashRequest = {
    id: 'req-1',
    requestNumber: 'PC-202611-001',
    departmentId: 'dept-1',
    requesterName: 'Budi',
    title: 'Belanja Outlet',
    category: 'Bahan Baku Segar',
    lineItems: [
      { id: 'i1', description: 'Susu', category: 'Bahan Baku Segar', amount: 200_000 },
      { id: 'i2', description: 'Cup', category: 'Kemasan & Cup', amount: 100_000 },
    ],
    amount: 300_000,
    notes: '',
    receiptRef: 'STRUK-01',
    status: 'approved',
    approval: { roleLabel: 'Direktur', status: 'approved', note: '', approverName: 'Rina', decidedAt: '2026-11-05T10:00:00.000Z' },
    createdAt: '2026-11-05T08:00:00.000Z',
    updatedAt: '2026-11-05T10:00:00.000Z',
    disbursedAt: '2026-11-05T10:00:00.000Z',
  };

  const taxedReq: PettyCashRequest = {
    id: 'req-2',
    requestNumber: 'PC-202611-002',
    departmentId: 'dept-1',
    requesterName: 'Siti',
    title: '=SUM(1+1) Servis Mesin',
    category: 'Bahan Baku Segar',
    amount: 1_110_000,
    tax: {
      taxType: 'ppn_exclusive',
      label: 'PPN 11%',
      ratePct: 11,
      baseInputAmount: 1_000_000,
      dppAmount: 1_000_000,
      ppnAmount: 110_000,
      pphAmount: 0,
      netDisbursed: 1_110_000,
    },
    notes: '',
    receiptRef: 'FP-02',
    status: 'approved',
    approval: { roleLabel: 'Direktur', status: 'approved', note: '', approverName: 'Rina', decidedAt: '2026-11-06T10:00:00.000Z' },
    createdAt: '2026-11-06T08:00:00.000Z',
    updatedAt: '2026-11-06T10:00:00.000Z',
    disbursedAt: '2026-11-06T10:00:00.000Z',
  };

  const kasbon: DownPaymentRecord = {
    id: 'dp-1',
    dpNumber: 'KSB-202611-001',
    departmentId: 'dept-1',
    requesterName: 'Andi',
    title: 'Kasbon Belanja Es Batu',
    category: 'Bahan Baku Segar',
    requestedAmount: 500_000,
    dueDate: '2026-11-12',
    notes: '',
    status: 'settled',
    approval: { roleLabel: 'Direktur', status: 'approved', note: '', approverName: 'Rina', decidedAt: '2026-11-07T08:00:00.000Z' },
    disbursedAt: '2026-11-07T08:00:00.000Z',
    settlement: {
      actualAmount: 420_000,
      differenceAmount: 80_000,
      differenceType: 'refund',
      receiptRef: 'NOTA-ES-9',
      note: 'Sisa dikembalikan',
      settledBy: 'Rina',
      settledAt: '2026-11-08T15:00:00.000Z',
    },
    createdAt: '2026-11-07T07:00:00.000Z',
    updatedAt: '2026-11-08T15:00:00.000Z',
  };

  const entries = buildAccountingJournalEntries({
    monthKey: '2026-11',
    departments: SAMPLE_DEPTS,
    categories: SAMPLE_CATEGORIES,
    requests: [splitReq, taxedReq],
    downPayments: [kasbon],
  });

  const totalDebit = entries.reduce((s, e) => s + e.debit, 0);
  const totalCredit = entries.reduce((s, e) => s + e.credit, 0);
  assert.equal(totalDebit, totalCredit);
  assert.equal(totalDebit, 300_000 + 1_110_000 + 420_000);
  assert.ok(entries.some((e) => e.accountCode === '5-10101'));
  assert.ok(entries.some((e) => e.accountCode === '5-10201'));
  assert.ok(entries.some((e) => e.accountCode === '1-10105'));

  const stdCsv = generateAccountingJournalCsv({ entries, format: 'standard' });
  assert.ok(stdCsv.includes('Kode Akun (COA)'));
  assert.ok(!stdCsv.includes(',=SUM('));

  const accCsv = generateAccountingJournalCsv({ entries, format: 'accurate' });
  assert.ok(accCsv.startsWith('No. Bukti,Tanggal,No. Akun'));
  assert.ok(accCsv.includes('05/11/2026'));

  const jurnalCsv = generateAccountingJournalCsv({ entries, format: 'jurnal_id' });
  assert.ok(jurnalCsv.startsWith('*Transaction No,*Transaction Date,*Account Code'));

  // Odoo account.move CSV grouping (blank header columns on subsequent lines of same journal)
  const odooCsv = generateAccountingJournalCsv({ entries, format: 'odoo' });
  const odooLines = odooCsv.split('\n');
  assert.ok(odooLines[0].startsWith('id,date,ref,journal_id,line_ids/account_id'));
  assert.equal(odooLines.length, entries.length + 1);
  assert.ok(odooLines[1].startsWith('kasku_'));
  assert.ok(odooLines[2].startsWith(',,,,'));
  assert.ok(!odooCsv.includes(',=SUM('));

  // ERPNext / Frappe Journal Entry grouped child rows
  const erpnextCsv = generateAccountingJournalCsv({ entries, format: 'erpnext' });
  const erpnextLines = erpnextCsv.split('\n');
  assert.ok(erpnextLines[0].startsWith('ID,Entry Type,Posting Date,Reference Number'));
  assert.ok(erpnextLines[1].includes(',Cash Entry,'));
  assert.ok(erpnextLines[2].startsWith(',,,,,,'));

  // SAP Business One DTW compact YYYYMMDD date
  const sapCsv = generateAccountingJournalCsv({ entries, format: 'sap_b1' });
  assert.ok(sapCsv.startsWith('JdtNum,RefDate,DueDate,TaxDate,Memo'));
  assert.ok(sapCsv.includes(',20261105,20261105,20261105,'));

  // Oracle NetSuite Journal Entry CSV
  const nsCsv = generateAccountingJournalCsv({ entries, format: 'netsuite' });
  assert.ok(nsCsv.startsWith('External ID,TranId,Date,Memo,Currency,Account'));
  assert.ok(nsCsv.includes('KASKU-'));

  // Xero Manual Journal CSV (signed *Amount: debit positive, credit negative)
  const xeroCsv = generateAccountingJournalCsv({ entries, format: 'xero' });
  assert.ok(xeroCsv.startsWith('*Narration,*Date,Description,*AccountCode,*TaxRate,*Amount'));
  assert.ok(xeroCsv.includes(',-300000,'));
  assert.ok(xeroCsv.includes(',-420000,'));
});

test('computeNextDueDate and getRecurringDueStatus handle weekly, monthly clamping, and quarterly schedules', () => {
  assert.equal(computeNextDueDate('2026-11-01', 'weekly'), '2026-11-08');
  assert.equal(computeNextDueDate('2026-01-31', 'monthly', 31), '2026-02-28');
  assert.equal(computeNextDueDate('2026-02-28', 'monthly', 31), '2026-03-31');
  assert.equal(computeNextDueDate('2026-11-15', 'quarterly', 15), '2027-02-15');

  assert.equal(
    getRecurringDueStatus({ active: true, nextDueDate: '2026-11-01' }, '2026-11-05').status,
    'overdue'
  );
  assert.equal(
    getRecurringDueStatus({ active: true, nextDueDate: '2026-11-05' }, '2026-11-05').status,
    'due_today'
  );
  assert.equal(
    getRecurringDueStatus({ active: true, nextDueDate: '2026-11-10' }, '2026-11-05').status,
    'upcoming'
  );
  assert.equal(
    getRecurringDueStatus({ active: false, nextDueDate: '2026-11-01' }, '2026-11-05').status,
    'inactive'
  );

  const invalid = validateRecurringTemplateInput({
    title: 'AB',
    departmentId: 'dept-1',
    requesterName: 'Rina',
    category: 'Listrik',
    amount: 500_000,
    frequency: 'monthly',
    nextDueDate: '2026-11-10',
  });
  assert.equal(invalid.valid, false);
});
