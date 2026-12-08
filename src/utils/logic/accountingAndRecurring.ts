import type {
  AccountingJournalFormat,
  Department,
  DownPaymentRecord,
  JournalEntryLine,
  MasterCategory,
  PettyCashLineItem,
  PettyCashRequest,
  RecurringExpenseTemplate,
  RecurringFrequency,
} from '../../types/pettycash.ts';
import { escapeCsvCell } from './constants.ts';

export const DEFAULT_CASH_COA_CODE = '1-10101';
export const DEFAULT_EXPENSE_COA_CODE = '6-10999';
export const DEFAULT_PPN_INPUT_COA_CODE = '1-10601';
export const DEFAULT_PPH23_PAYABLE_COA_CODE = '2-10402';
export const DEFAULT_PPH21_PAYABLE_COA_CODE = '2-10401';

export const MAX_LINE_ITEMS_PER_REQUEST = 15;

export const VALID_RECURRING_FREQUENCIES: readonly RecurringFrequency[] = [
  'weekly',
  'monthly',
  'quarterly',
];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  quarterly: 'Triwulanan (3 Bulan)',
};

export interface RawLineItemInput {
  id?: string;
  description: string;
  category: string;
  amount: number;
}

export interface LineItemValidationResult {
  valid: boolean;
  error?: string;
  items: PettyCashLineItem[];
  totalAmount: number;
}

export function normalizeAndValidateLineItems(
  rawItems: readonly RawLineItemInput[] | undefined
): LineItemValidationResult {
  if (!rawItems || rawItems.length === 0) {
    return { valid: true, items: [], totalAmount: 0 };
  }
  if (rawItems.length > MAX_LINE_ITEMS_PER_REQUEST) {
    return {
      valid: false,
      error: `Maksimal ${MAX_LINE_ITEMS_PER_REQUEST} item rincian dalam satu nota.`,
      items: [],
      totalAmount: 0,
    };
  }

  const normalized: PettyCashLineItem[] = [];
  let totalAmount = 0;

  for (let i = 0; i < rawItems.length; i += 1) {
    const raw = rawItems[i];
    const rowNo = i + 1;
    const description = String(raw?.description ?? '').trim().slice(0, 140);
    const category = String(raw?.category ?? '').trim().slice(0, 80);
    const amount = Number(raw?.amount);

    if (description.length < 2) {
      return {
        valid: false,
        error: `Deskripsi item ke-${rowNo} minimal 2 karakter.`,
        items: [],
        totalAmount: 0,
      };
    }
    if (!category) {
      return {
        valid: false,
        error: `Kategori biaya pada item ke-${rowNo} wajib dipilih.`,
        items: [],
        totalAmount: 0,
      };
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      return {
        valid: false,
        error: `Nominal item ke-${rowNo} harus berupa angka bulat Rupiah lebih dari Rp 0.`,
        items: [],
        totalAmount: 0,
      };
    }
    const id =
      typeof raw?.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim().slice(0, 40)
        : `item-${rowNo}`;

    normalized.push({ id, description, category, amount });
    totalAmount += amount;
  }

  return { valid: true, items: normalized, totalAmount };
}

export function resolveCategoryCoa(
  categoryName: string,
  categories: readonly MasterCategory[]
): { code: string; name: string } {
  const target = categoryName.trim().toLowerCase();
  const matched = categories.find(
    (c) => c.name.trim().toLowerCase() === target
  );
  const code = matched?.coaCode?.trim()
    ? matched.coaCode.trim()
    : matched?.code
    ? `6-10-${matched.code.toUpperCase()}`
    : DEFAULT_EXPENSE_COA_CODE;
  const name = matched?.coaName?.trim()
    ? matched.coaName.trim()
    : `Beban ${matched?.name ?? categoryName}`;
  return { code, name };
}

export function resolveDepartmentCashCoa(dept: Department | undefined): {
  code: string;
  name: string;
} {
  const code = dept?.cashCoaCode?.trim() || DEFAULT_CASH_COA_CODE;
  const name = dept ? `Kas Kecil - ${dept.name}` : 'Kas Kecil Operasional';
  return { code, name };
}

export function buildAccountingJournalEntries(params: {
  monthKey: string;
  departments: readonly Department[];
  categories: readonly MasterCategory[];
  requests: readonly PettyCashRequest[];
  downPayments?: readonly DownPaymentRecord[];
  filterDepartmentId?: string;
}): JournalEntryLine[] {
  const {
    monthKey,
    departments,
    categories,
    requests,
    downPayments = [],
    filterDepartmentId,
  } = params;

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const lines: JournalEntryLine[] = [];

  const approvedRequests = requests
    .filter((r) => {
      if (r.status !== 'approved') return false;
      const dateStr = (r.disbursedAt ?? r.updatedAt).slice(0, 7);
      if (dateStr !== monthKey) return false;
      if (filterDepartmentId && r.departmentId !== filterDepartmentId) {
        return false;
      }
      return true;
    })
    .sort((a, b) =>
      (a.disbursedAt ?? a.updatedAt).localeCompare(b.disbursedAt ?? b.updatedAt)
    );

  for (const req of approvedRequests) {
    const dept = deptMap.get(req.departmentId);
    const deptCode = dept?.code ?? 'GEN';
    const deptName = dept?.name ?? req.departmentId;
    const cashCoa = resolveDepartmentCashCoa(dept);
    const date = (req.disbursedAt ?? req.updatedAt).slice(0, 10);
    const journalNo = `JV-${req.requestNumber}`;
    const ref = req.receiptRef && req.receiptRef !== '-' ? req.receiptRef : req.requestNumber;

    if (req.tax && req.tax.taxType !== 'none') {
      // Taxed transaction: debit expense = DPP, optional PPN Input debit, optional PPh payable credit, credit cash = netDisbursed
      const expCoa = resolveCategoryCoa(req.category, categories);
      lines.push({
        journalNo,
        date,
        accountCode: expCoa.code,
        accountName: expCoa.name,
        description: `${req.title} (DPP) — ${req.requesterName}`,
        departmentCode: deptCode,
        departmentName: deptName,
        debit: req.tax.dppAmount,
        credit: 0,
        reference: ref,
        sourceType: 'petty_cash',
      });

      if (req.tax.ppnAmount > 0) {
        lines.push({
          journalNo,
          date,
          accountCode: DEFAULT_PPN_INPUT_COA_CODE,
          accountName: 'PPN Masukan 11%',
          description: `PPN Masukan — ${req.title}`,
          departmentCode: deptCode,
          departmentName: deptName,
          debit: req.tax.ppnAmount,
          credit: 0,
          reference: ref,
          sourceType: 'petty_cash',
        });
      }

      if (req.tax.pphAmount > 0) {
        const isPph23 = req.tax.taxType === 'pph23_2';
        lines.push({
          journalNo,
          date,
          accountCode: isPph23
            ? DEFAULT_PPH23_PAYABLE_COA_CODE
            : DEFAULT_PPH21_PAYABLE_COA_CODE,
          accountName: isPph23 ? 'Utang Pajak PPh 23' : 'Utang Pajak PPh 21',
          description: `Potongan ${isPph23 ? 'PPh 23' : 'PPh 21'} — ${req.title}`,
          departmentCode: deptCode,
          departmentName: deptName,
          debit: 0,
          credit: req.tax.pphAmount,
          reference: ref,
          sourceType: 'petty_cash',
        });
      }

      lines.push({
        journalNo,
        date,
        accountCode: cashCoa.code,
        accountName: cashCoa.name,
        description: `Pencairan ${req.requestNumber} — ${req.title}`,
        departmentCode: deptCode,
        departmentName: deptName,
        debit: 0,
        credit: req.amount,
        reference: ref,
        sourceType: 'petty_cash',
      });
      continue;
    }

    // Split multi-item receipt or single-line receipt
    const hasSplit = Array.isArray(req.lineItems) && req.lineItems.length > 0;
    if (hasSplit && req.lineItems) {
      for (const item of req.lineItems) {
        const expCoa = resolveCategoryCoa(item.category, categories);
        lines.push({
          journalNo,
          date,
          accountCode: expCoa.code,
          accountName: expCoa.name,
          description: `${req.title}: ${item.description} — ${req.requesterName}`,
          departmentCode: deptCode,
          departmentName: deptName,
          debit: item.amount,
          credit: 0,
          reference: ref,
          sourceType: 'petty_cash',
        });
      }
    } else {
      const expCoa = resolveCategoryCoa(req.category, categories);
      lines.push({
        journalNo,
        date,
        accountCode: expCoa.code,
        accountName: expCoa.name,
        description: `${req.title} — ${req.requesterName}`,
        departmentCode: deptCode,
        departmentName: deptName,
        debit: req.amount,
        credit: 0,
        reference: ref,
        sourceType: 'petty_cash',
      });
    }

    lines.push({
      journalNo,
      date,
      accountCode: cashCoa.code,
      accountName: cashCoa.name,
      description: `Pencairan ${req.requestNumber} — ${req.title}`,
      departmentCode: deptCode,
      departmentName: deptName,
      debit: 0,
      credit: req.amount,
      reference: ref,
      sourceType: 'petty_cash',
    });
  }

  // Settled kasbons realized in this month
  const settledKasbons = downPayments
    .filter((dp) => {
      if (dp.status !== 'settled' || !dp.settlement) return false;
      if (!dp.settlement.settledAt.startsWith(monthKey)) return false;
      if (filterDepartmentId && dp.departmentId !== filterDepartmentId) {
        return false;
      }
      return dp.settlement.actualAmount > 0;
    })
    .sort((a, b) =>
      (a.settlement?.settledAt ?? '').localeCompare(
        b.settlement?.settledAt ?? ''
      )
    );

  for (const dp of settledKasbons) {
    const actual = dp.settlement?.actualAmount ?? 0;
    const dept = deptMap.get(dp.departmentId);
    const deptCode = dept?.code ?? 'GEN';
    const deptName = dept?.name ?? dp.departmentId;
    const expCoa = resolveCategoryCoa(dp.category, categories);
    const cashCoa = resolveDepartmentCashCoa(dept);
    const date = (dp.settlement?.settledAt ?? dp.updatedAt).slice(0, 10);
    const journalNo = `JV-${dp.dpNumber}`;
    const ref =
      dp.settlement?.receiptRef && dp.settlement.receiptRef !== '-'
        ? dp.settlement.receiptRef
        : dp.dpNumber;

    lines.push({
      journalNo,
      date,
      accountCode: expCoa.code,
      accountName: expCoa.name,
      description: `Realisasi Kasbon ${dp.dpNumber}: ${dp.title} — ${dp.requesterName}`,
      departmentCode: deptCode,
      departmentName: deptName,
      debit: actual,
      credit: 0,
      reference: ref,
      sourceType: 'kasbon_settlement',
    });
    lines.push({
      journalNo,
      date,
      accountCode: cashCoa.code,
      accountName: cashCoa.name,
      description: `Penyelesaian Kasbon ${dp.dpNumber} — ${dp.title}`,
      departmentCode: deptCode,
      departmentName: deptName,
      debit: 0,
      credit: actual,
      reference: ref,
      sourceType: 'kasbon_settlement',
    });
  }

  return lines;
}

export interface AccountingJournalFormatOption {
  id: AccountingJournalFormat;
  label: string;
  group: 'local' | 'enterprise';
  fileSuffix: string;
  importHint: string;
}

export const ACCOUNTING_JOURNAL_FORMATS: readonly AccountingJournalFormatOption[] =
  [
    {
      id: 'standard',
      label: 'Standar Umum (Debit/Kredit)',
      group: 'local',
      fileSuffix: 'standar',
      importHint: 'Format CSV buku besar umum dengan kolom kode akun & unit.',
    },
    {
      id: 'accurate',
      label: 'Accurate Online CSV',
      group: 'local',
      fileSuffix: 'accurate',
      importHint: 'Siap impor Jurnal Umum Accurate Online (tanggal DD/MM/YYYY).',
    },
    {
      id: 'jurnal_id',
      label: 'Jurnal.id / Mekari CSV',
      group: 'local',
      fileSuffix: 'jurnal-id',
      importHint: 'Header bertanda * sesuai template impor Jurnal.id / Mekari.',
    },
    {
      id: 'odoo',
      label: 'Odoo ERP (account.move CSV)',
      group: 'enterprise',
      fileSuffix: 'odoo',
      importHint:
        'Accounting → Journal Entries → Import Records (grouping otomatis per No. Jurnal via line_ids/*).',
    },
    {
      id: 'erpnext',
      label: 'ERPNext / Frappe (Journal Entry CSV)',
      group: 'enterprise',
      fileSuffix: 'erpnext',
      importHint:
        'Data Import Tool → DocType Journal Entry (header + child table Accounting Entries per voucher).',
    },
    {
      id: 'sap_b1',
      label: 'SAP Business One (DTW OJDT/JDT1)',
      group: 'enterprise',
      fileSuffix: 'sap-b1',
      importHint:
        'Template Data Transfer Workbench (RefDate YYYYMMDD & ProfitCode cost center).',
    },
    {
      id: 'netsuite',
      label: 'Oracle NetSuite (Journal Entry CSV)',
      group: 'enterprise',
      fileSuffix: 'netsuite',
      importHint:
        'Setup → Import/Export → Import CSV Records (External ID mengelompokkan baris debit/kredit).',
    },
    {
      id: 'xero',
      label: 'Xero (Manual Journal CSV)',
      group: 'enterprise',
      fileSuffix: 'xero',
      importHint:
        'Accounting → Manual Journals → Import (nilai debit positif, kredit negatif pada *Amount).',
    },
  ];

function toDdMmYyyy(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function toYyyyMmDdCompact(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate.replace(/-/g, '');
  return `${y}${m}${d}`;
}

export function generateAccountingJournalCsv(params: {
  entries: readonly JournalEntryLine[];
  format: AccountingJournalFormat;
}): string {
  const { entries, format } = params;

  if (format === 'accurate') {
    const header = [
      'No. Bukti',
      'Tanggal',
      'No. Akun',
      'Nama Akun',
      'Debit',
      'Kredit',
      'Departemen',
      'Keterangan',
      'Referensi',
    ];
    const rows = entries.map((e) => [
      escapeCsvCell(e.journalNo),
      escapeCsvCell(toDdMmYyyy(e.date)),
      escapeCsvCell(e.accountCode),
      escapeCsvCell(e.accountName),
      String(e.debit),
      String(e.credit),
      escapeCsvCell(e.departmentName),
      escapeCsvCell(e.description),
      escapeCsvCell(e.reference),
    ]);
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'jurnal_id') {
    const header = [
      '*Transaction No',
      '*Transaction Date',
      '*Account Code',
      'Account Name',
      'Description',
      '*Debit',
      '*Credit',
      'Tags',
      'Memo',
    ];
    const rows = entries.map((e) => [
      escapeCsvCell(e.journalNo),
      escapeCsvCell(toDdMmYyyy(e.date)),
      escapeCsvCell(e.accountCode),
      escapeCsvCell(e.accountName),
      escapeCsvCell(e.description),
      String(e.debit),
      String(e.credit),
      escapeCsvCell(e.departmentCode),
      escapeCsvCell(`Ref: ${e.reference}`),
    ]);
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'odoo') {
    // Odoo account.move CSV import groups child line_ids/* under the parent row
    // where id/date/ref/journal_id are populated only on the first line of each journalNo.
    const header = [
      'id',
      'date',
      'ref',
      'journal_id',
      'line_ids/account_id',
      'line_ids/name',
      'line_ids/debit',
      'line_ids/credit',
      'line_ids/analytic_distribution',
      'line_ids/currency_id',
    ];
    const seenJournals = new Set<string>();
    const rows = entries.map((e) => {
      const isFirst = !seenJournals.has(e.journalNo);
      seenJournals.add(e.journalNo);
      const safeExternalId = `kasku_${e.journalNo.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      return [
        isFirst ? escapeCsvCell(safeExternalId) : '',
        isFirst ? escapeCsvCell(e.date) : '',
        isFirst ? escapeCsvCell(`${e.journalNo} (${e.reference})`) : '',
        isFirst ? escapeCsvCell('Petty Cash') : '',
        escapeCsvCell(`${e.accountCode} ${e.accountName}`),
        escapeCsvCell(e.description),
        String(e.debit),
        String(e.credit),
        escapeCsvCell(e.departmentCode),
        'IDR',
      ];
    });
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'erpnext') {
    // ERPNext / Frappe Data Import Tool format for DocType "Journal Entry"
    // Parent fields on first row of each journalNo; child table rows follow directly.
    const header = [
      'ID',
      'Entry Type',
      'Posting Date',
      'Reference Number',
      'Reference Date',
      'User Remark',
      'Account (Accounting Entries)',
      'Cost Center (Accounting Entries)',
      'Debit In Account Currency (Accounting Entries)',
      'Credit In Account Currency (Accounting Entries)',
      'User Remark (Accounting Entries)',
    ];
    const seenJournals = new Set<string>();
    const rows = entries.map((e) => {
      const isFirst = !seenJournals.has(e.journalNo);
      seenJournals.add(e.journalNo);
      return [
        isFirst ? escapeCsvCell(e.journalNo) : '',
        isFirst ? 'Cash Entry' : '',
        isFirst ? escapeCsvCell(e.date) : '',
        isFirst ? escapeCsvCell(e.reference) : '',
        isFirst ? escapeCsvCell(e.date) : '',
        isFirst
          ? escapeCsvCell(
              e.sourceType === 'petty_cash'
                ? `Petty Cash · ${e.departmentName}`
                : `Realisasi Kasbon · ${e.departmentName}`
            )
          : '',
        escapeCsvCell(`${e.accountCode} - ${e.accountName}`),
        escapeCsvCell(`${e.departmentCode} - ${e.departmentName}`),
        String(e.debit),
        String(e.credit),
        escapeCsvCell(e.description),
      ];
    });
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'sap_b1') {
    // SAP Business One Data Transfer Workbench (OJDT/JDT1 combined journal template)
    const header = [
      'JdtNum',
      'RefDate',
      'DueDate',
      'TaxDate',
      'Memo',
      'Reference',
      'AccountCode',
      'AccountName',
      'Debit',
      'Credit',
      'ProfitCode',
      'LineMemo',
    ];
    const rows = entries.map((e) => {
      const sapDate = toYyyyMmDdCompact(e.date);
      return [
        escapeCsvCell(e.journalNo),
        sapDate,
        sapDate,
        sapDate,
        escapeCsvCell(`KasKu ${e.journalNo} - ${e.departmentName}`),
        escapeCsvCell(e.reference),
        escapeCsvCell(e.accountCode),
        escapeCsvCell(e.accountName),
        String(e.debit),
        String(e.credit),
        escapeCsvCell(e.departmentCode),
        escapeCsvCell(e.description),
      ];
    });
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'netsuite') {
    // Oracle NetSuite Journal Entry CSV Import template
    const header = [
      'External ID',
      'TranId',
      'Date',
      'Memo',
      'Currency',
      'Account',
      'Debit',
      'Credit',
      'Department',
      'Line Memo',
      'Reference',
    ];
    const rows = entries.map((e) => [
      escapeCsvCell(`KASKU-${e.journalNo}`),
      escapeCsvCell(e.journalNo),
      escapeCsvCell(e.date),
      escapeCsvCell(
        e.sourceType === 'petty_cash'
          ? `Petty Cash ${e.departmentName}`
          : `Kasbon Settlement ${e.departmentName}`
      ),
      'IDR',
      escapeCsvCell(`${e.accountCode} ${e.accountName}`),
      String(e.debit),
      String(e.credit),
      escapeCsvCell(e.departmentName),
      escapeCsvCell(e.description),
      escapeCsvCell(e.reference),
    ]);
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  if (format === 'xero') {
    // Xero Manual Journal Import CSV (*Amount is positive for Debit, negative for Credit)
    const header = [
      '*Narration',
      '*Date',
      'Description',
      '*AccountCode',
      '*TaxRate',
      '*Amount',
      'TrackingName1',
      'TrackingOption1',
      'Reference',
    ];
    const rows = entries.map((e) => {
      const signedAmount = e.debit > 0 ? e.debit : -e.credit;
      return [
        escapeCsvCell(`${e.journalNo} - ${e.departmentName}`),
        escapeCsvCell(toDdMmYyyy(e.date)),
        escapeCsvCell(e.description),
        escapeCsvCell(e.accountCode),
        'Tax Exempt (0%)',
        String(signedAmount),
        'Department',
        escapeCsvCell(e.departmentName),
        escapeCsvCell(e.reference),
      ];
    });
    return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  // Standard general ledger CSV
  const header = [
    'No Jurnal',
    'Tanggal',
    'Kode Akun (COA)',
    'Nama Akun',
    'Kode Unit',
    'Nama Unit',
    'Keterangan',
    'Referensi Bukti',
    'Debit (IDR)',
    'Kredit (IDR)',
    'Sumber',
  ];
  const rows = entries.map((e) => [
    escapeCsvCell(e.journalNo),
    escapeCsvCell(e.date),
    escapeCsvCell(e.accountCode),
    escapeCsvCell(e.accountName),
    escapeCsvCell(e.departmentCode),
    escapeCsvCell(e.departmentName),
    escapeCsvCell(e.description),
    escapeCsvCell(e.reference),
    String(e.debit),
    String(e.credit),
    escapeCsvCell(
      e.sourceType === 'petty_cash' ? 'Petty Cash' : 'Realisasi Kasbon'
    ),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

function formatUtcDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidIsoDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function computeNextDueDate(
  currentIsoDate: string,
  frequency: RecurringFrequency,
  preferredDayOfMonth?: number
): string {
  const safeBase = isValidIsoDateOnly(currentIsoDate)
    ? currentIsoDate
    : new Date().toISOString().slice(0, 10);
  const [y, m, d] = safeBase.split('-').map(Number);

  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return formatUtcDate(dt);
  }

  const monthsToAdd = frequency === 'quarterly' ? 3 : 1;
  const targetMonthIndex = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0)
  ).getUTCDate();
  const desiredDay =
    preferredDayOfMonth &&
    Number.isInteger(preferredDayOfMonth) &&
    preferredDayOfMonth >= 1 &&
    preferredDayOfMonth <= 31
      ? preferredDayOfMonth
      : d;
  const clampedDay = Math.min(desiredDay, maxDayInTargetMonth);
  return formatUtcDate(new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)));
}

export function getRecurringDueStatus(
  template: Pick<RecurringExpenseTemplate, 'active' | 'nextDueDate'>,
  todayDate: string
): {
  status: 'inactive' | 'overdue' | 'due_today' | 'upcoming';
  daysUntilDue: number;
  label: string;
} {
  if (!template.active) {
    return { status: 'inactive', daysUntilDue: 0, label: 'Dijeda' };
  }
  const todayStr = todayDate.slice(0, 10);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [dy, dm, dd] = template.nextDueDate.slice(0, 10).split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const dueMs = Date.UTC(dy, dm - 1, dd);
  const diffDays = Math.round((dueMs - todayMs) / 86_400_000);

  if (diffDays < 0) {
    return {
      status: 'overdue',
      daysUntilDue: diffDays,
      label: `Terlambat ${Math.abs(diffDays)} hari`,
    };
  }
  if (diffDays === 0) {
    return { status: 'due_today', daysUntilDue: 0, label: 'Jatuh Tempo Hari Ini' };
  }
  return {
    status: 'upcoming',
    daysUntilDue: diffDays,
    label: diffDays === 1 ? 'Besok' : `${diffDays} hari lagi`,
  };
}

export function validateRecurringTemplateInput(input: {
  title: string;
  departmentId: string;
  requesterName: string;
  category: string;
  amount: number;
  frequency: string;
  nextDueDate: string;
}): { valid: boolean; error?: string } {
  if (String(input.title ?? '').trim().length < 3) {
    return { valid: false, error: 'Judul pengeluaran rutin minimal 3 karakter.' };
  }
  if (!String(input.departmentId ?? '').trim()) {
    return { valid: false, error: 'Unit / divisi wajib dipilih.' };
  }
  if (String(input.requesterName ?? '').trim().length < 2) {
    return { valid: false, error: 'Nama penanggung jawab / pemohon wajib diisi.' };
  }
  if (!String(input.category ?? '').trim()) {
    return { valid: false, error: 'Kategori biaya wajib dipilih.' };
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    return {
      valid: false,
      error: 'Nominal estimasi harus berupa angka bulat Rupiah lebih dari Rp 0.',
    };
  }
  if (
    !VALID_RECURRING_FREQUENCIES.includes(input.frequency as RecurringFrequency)
  ) {
    return { valid: false, error: 'Frekuensi jadwal tidak valid.' };
  }
  if (!isValidIsoDateOnly(String(input.nextDueDate ?? '').trim())) {
    return {
      valid: false,
      error: 'Tanggal jatuh tempo berikutnya harus berformat YYYY-MM-DD.',
    };
  }
  return { valid: true };
}
