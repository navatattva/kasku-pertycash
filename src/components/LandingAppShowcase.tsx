import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { formatIDR } from '../utils/formatters.ts';

type PreviewTabId = 'dashboard' | 'approvals' | 'fraud-journal';
type JournalFormat = 'accurate' | 'jurnal' | 'odoo' | 'erpnext' | 'sap_b1';

interface DemoRequest {
  id: string;
  code: string;
  title: string;
  unit: string;
  requester: string;
  category: string;
  receiptRef: string;
  amount: number;
  type: 'Petty Cash' | 'Kasbon (DP)';
  stage: string;
  status: 'pending' | 'approved' | 'rejected';
}

const INITIAL_DEMO_REQUESTS: DemoRequest[] = [
  {
    id: 'demo-1',
    code: 'PC-2026-0418',
    title: 'Pembelian susu segar & sirup harian barista',
    unit: 'Outlet Jakarta Selatan',
    requester: 'Rina Marlina',
    category: 'Bahan Baku Outlet',
    receiptRef: 'STR-88412',
    amount: 1_485_000,
    type: 'Petty Cash',
    stage: 'Menunggu Approval Direktur',
    status: 'pending',
  },
  {
    id: 'demo-2',
    code: 'PC-2026-0419',
    title: 'BBM & tol pengiriman pesanan katering',
    unit: 'Logistik & Kurir',
    requester: 'Bagus Pratama',
    category: 'Transportasi & BBM',
    receiptRef: 'SPBU-33109',
    amount: 620_000,
    type: 'Petty Cash',
    stage: 'Menunggu Verifikasi Finance',
    status: 'pending',
  },
  {
    id: 'demo-3',
    code: 'KB-2026-0094',
    title: 'Kasbon servis rutin grinder & mesin espresso',
    unit: 'Outlet Bandung',
    requester: 'Dimas Saputra',
    category: 'Pemeliharaan Aset',
    receiptRef: 'WO-0049',
    amount: 2_500_000,
    type: 'Kasbon (DP)',
    stage: 'Menunggu Approval Direktur',
    status: 'pending',
  },
];

const DEMO_UNITS = [
  {
    name: 'Outlet Jakarta Selatan',
    balance: 14_250_000,
    budget: 20_000_000,
    usedPct: 71,
    tone: 'normal' as const,
  },
  {
    name: 'Outlet Bandung',
    balance: 10_600_000,
    budget: 15_000_000,
    usedPct: 58,
    tone: 'normal' as const,
  },
  {
    name: 'Logistik & Kurir',
    balance: 3_150_000,
    budget: 12_000_000,
    usedPct: 84,
    tone: 'near' as const,
  },
  {
    name: 'Operasional Pusat',
    balance: 14_850_000,
    budget: 18_000_000,
    usedPct: 42,
    tone: 'normal' as const,
  },
];

const JOURNAL_ROWS: Record<
  JournalFormat,
  { coa: string; account: string; memo: string; debit: number; credit: number }[]
> = {
  accurate: [
    {
      coa: '5101-02',
      account: 'Biaya Bahan Baku Outlet',
      memo: 'PC-2026-0418 · Susu & sirup (Jaksel)',
      debit: 1_485_000,
      credit: 0,
    },
    {
      coa: '6104-01',
      account: 'Biaya BBM & Tol Operasional',
      memo: 'PC-2026-0419 · Pengiriman katering',
      debit: 620_000,
      credit: 0,
    },
    {
      coa: '1101-03',
      account: 'Kas Kecil Operasional',
      memo: 'Pencairan batch kas kecil harian',
      debit: 0,
      credit: 2_105_000,
    },
  ],
  jurnal: [
    {
      coa: '5-50100',
      account: 'Beban Pokok — Bahan Outlet',
      memo: 'STR-88412 · Outlet Jakarta Selatan',
      debit: 1_485_000,
      credit: 0,
    },
    {
      coa: '6-60410',
      account: 'Beban Transportasi & Pengiriman',
      memo: 'SPBU-33109 · Logistik & Kurir',
      debit: 620_000,
      credit: 0,
    },
    {
      coa: '1-10002',
      account: 'Petty Cash — KasKu',
      memo: 'Auto-jurnal periode Desember 2026',
      debit: 0,
      credit: 2_105_000,
    },
  ],
  odoo: [
    {
      coa: '510102',
      account: '510102 Outlet Supplies (line_ids/account_id)',
      memo: 'kasku_JV-0418 · analytic: JKT-SEL · IDR',
      debit: 1_485_000,
      credit: 0,
    },
    {
      coa: '610401',
      account: '610401 Delivery & Fuel Expense',
      memo: 'kasku_JV-0419 · analytic: LOG-01 · IDR',
      debit: 620_000,
      credit: 0,
    },
    {
      coa: '110103',
      account: '110103 Petty Cash Journal',
      memo: 'account.move · auto-grouped parent/line_ids',
      debit: 0,
      credit: 2_105_000,
    },
  ],
  erpnext: [
    {
      coa: '5101-02',
      account: '5101-02 - Bahan Baku Outlet',
      memo: 'Cash Entry · Cost Center: JKT-SEL',
      debit: 1_485_000,
      credit: 0,
    },
    {
      coa: '6104-01',
      account: '6104-01 - Transportasi & BBM',
      memo: 'Cash Entry · Cost Center: LOG-01',
      debit: 620_000,
      credit: 0,
    },
    {
      coa: '1101-03',
      account: '1101-03 - Kas Kecil Operasional',
      memo: 'DocType Journal Entry · Accounting Entries',
      debit: 0,
      credit: 2_105_000,
    },
  ],
  sap_b1: [
    {
      coa: '510102',
      account: 'Bahan Baku Outlet (ProfitCode: JKT-SEL)',
      memo: 'DTW OJDT/JDT1 · RefDate: 20261208',
      debit: 1_485_000,
      credit: 0,
    },
    {
      coa: '610401',
      account: 'BBM & Tol (ProfitCode: LOG-01)',
      memo: 'DTW OJDT/JDT1 · RefDate: 20261208',
      debit: 620_000,
      credit: 0,
    },
    {
      coa: '110103',
      account: 'Kas Kecil Operasional',
      memo: 'Batch pencairan kas kecil bulanan',
      debit: 0,
      credit: 2_105_000,
    },
  ],
};

export function LandingAppShowcase() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('dashboard');
  const [requests, setRequests] = useState<DemoRequest[]>(INITIAL_DEMO_REQUESTS);
  const [selectedJournal, setSelectedJournal] =
    useState<JournalFormat>('accurate');

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedTotal = requests
    .filter((r) => r.status === 'approved')
    .reduce((sum, r) => sum + r.amount, 0);
  const hasDecisions = requests.some((r) => r.status !== 'pending');

  const handleDecide = (id: string, nextStatus: 'approved' | 'rejected') => {
    setRequests((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: nextStatus } : item
      )
    );
  };

  return (
    <div className="space-y-5">
      {/* Interactive Tab Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-black/10 bg-[#f0f0f0] p-1"
          role="tablist"
          aria-label="Pilih pratinjau tampilan aplikasi KasKu"
        >
          {(
            [
              { id: 'dashboard', label: 'Dashboard Saldo' },
              { id: 'approvals', label: 'Simulasi Approval' },
              { id: 'fraud-journal', label: 'Anti-Fraud & Jurnal' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-[4px] px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1434cb] text-white'
                    : 'text-[#4a4a4a] hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#4a4a4a]">
          {activeTab === 'approvals'
            ? 'Klik Setujui atau Tolak untuk mencoba alur persetujuan langsung.'
            : activeTab === 'fraud-journal'
              ? 'Ganti format export untuk melihat pemetaan kode COA.'
              : 'Data contoh interaktif · menggunakan komponen UI KasKu asli.'}
        </p>
      </div>

      {/* App Frame styled with exact Visa Nova header & sidebar structure */}
      <div className="overflow-hidden rounded-[6px] border border-black/12 bg-white shadow-sm">
        {/* Authentic Visa Nova Alternate Header Bar */}
        <div className="v-surface v-alternate visa-gold-rule flex h-12 items-center justify-between gap-4 bg-[#1434cb] px-4 text-white sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] bg-white font-display text-xs font-bold text-[#1434cb]">
              K
            </span>
            <span className="font-display text-xs font-semibold text-white whitespace-nowrap">
              Kopi Nusantara Roastery
            </span>
            <span aria-hidden="true" className="hidden text-[#fcc015] sm:inline">
              /
            </span>
            <span className="hidden truncate text-xs text-white/85 sm:inline">
              {activeTab === 'dashboard'
                ? 'Dashboard Real-Time'
                : activeTab === 'approvals'
                  ? 'Approval Direktur'
                  : 'Guard Anti-Fraud & Export Jurnal'}
            </span>
          </div>
          <span className="text-[11px] font-medium text-white/80 whitespace-nowrap tabular-nums">
            Periode Des 2026
          </span>
        </div>

        {/* Mocked Workspace Shell (Left slim nav + main canvas) */}
        <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr]">
          <aside
            aria-label="Navigasi pratinjau"
            className="hidden border-r border-black/10 bg-[#fafafa] p-3 lg:block"
          >
            <div className="space-y-1 text-xs">
              {(
                [
                  { id: 'dashboard', label: 'Dashboard' },
                  {
                    id: 'approvals',
                    label: 'Approval',
                    count: pendingCount,
                  },
                  { id: 'fraud-journal', label: 'Guard Anti-Fraud' },
                ] as const
              ).map((nav) => {
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveTab(nav.id)}
                    className={`flex w-full items-center justify-between rounded-[4px] px-3 py-2 text-left transition-colors ${
                      isActive
                        ? 'border-l-[3px] border-[#1434cb] bg-[#f6f9ff] font-semibold text-[#1434cb]'
                        : 'text-[#4a4a4a] hover:bg-black/4 hover:text-black'
                    }`}
                  >
                    <span className="truncate">{nav.label}</span>
                    {'count' in nav && nav.count > 0 && (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[#1434cb]">
                        {nav.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 border-t border-black/8 pt-3 text-[11px] text-[#4a4a4a]">
              <p className="font-semibold text-black">Paket Bisnis</p>
              <p className="mt-0.5 tabular-nums">4 / 5 cabang aktif</p>
            </div>
          </aside>

          {/* Main Interactive Panel */}
          <div className="bg-[#f5f5f5] p-4 sm:p-6">
            {activeTab === 'dashboard' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <div className="rounded-[6px] border border-black/10 bg-white p-4">
                    <p className="text-[11px] text-[#4a4a4a]">Total Saldo Kas</p>
                    <p className="mt-1 font-display text-lg font-bold text-black tabular-nums">
                      {formatIDR(42_850_000 - approvedTotal)}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-700 font-medium">
                      Sehat · 4 unit aktif
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-black/10 bg-white p-4">
                    <p className="text-[11px] text-[#4a4a4a]">
                      Realisasi Des 2026
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-black tabular-nums">
                      {formatIDR(18_420_000 + approvedTotal)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#4a4a4a] tabular-nums">
                      68% dari plafon bulanan
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-black/10 bg-white p-4">
                    <p className="text-[11px] text-[#4a4a4a]">
                      Menunggu Approval
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-[#1434cb] tabular-nums">
                      {pendingCount} pengajuan
                    </p>
                    <p className="mt-1 text-[11px] text-[#4a4a4a]">
                      Termasuk 1 kasbon aktif
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-black/10 bg-white p-4">
                    <p className="text-[11px] text-[#4a4a4a]">
                      Estimasi Ketahanan
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-black tabular-nums">
                      24 hari
                    </p>
                    <p className="mt-1 text-[11px] text-[#4a4a4a] tabular-nums">
                      Burn rate Rp 1,78 jt/hari
                    </p>
                  </div>
                </div>

                <div className="rounded-[6px] border border-black/10 bg-white p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-[#1434cb]" />
                      <h4 className="text-xs font-semibold text-black">
                        Saldo &amp; Pemakaian Anggaran per Unit
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('approvals')}
                      className="text-xs font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline whitespace-nowrap"
                    >
                      Buka antrean approval →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {DEMO_UNITS.map((unit) => (
                      <div key={unit.name} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-black truncate">
                            {unit.name}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-black tabular-nums shrink-0">
                            {formatIDR(unit.balance)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#f0f0f0]">
                          <div
                            className={`h-full rounded-full ${
                              unit.tone === 'near'
                                ? 'bg-amber-500'
                                : 'bg-[#1434cb]'
                            }`}
                            style={{ width: `${unit.usedPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#4a4a4a] tabular-nums">
                          <span>Terpakai {unit.usedPct}%</span>
                          <span>Plafon {formatIDR(unit.budget)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'approvals' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-black">
                    Antrean Persetujuan ({pendingCount} menunggu)
                  </p>
                  {hasDecisions && (
                    <button
                      type="button"
                      onClick={() => setRequests(INITIAL_DEMO_REQUESTS)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1434cb] hover:underline"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset simulasi
                    </button>
                  )}
                </div>

                <div className="divide-y divide-black/8 overflow-hidden rounded-[6px] border border-black/10 bg-white">
                  {requests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4a4a4a]">
                          <span className="font-mono font-semibold text-black">
                            {req.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{req.type}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.unit}</span>
                          <span aria-hidden="true">·</span>
                          <span>Nota {req.receiptRef}</span>
                        </div>
                        <p className="text-sm font-semibold text-black">
                          {req.title}
                        </p>
                        <p className="text-xs text-[#4a4a4a]">
                          Diajukan oleh {req.requester} · {req.category}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                        <p className="font-mono text-sm font-bold text-black tabular-nums">
                          {formatIDR(req.amount)}
                        </p>
                        {req.status === 'pending' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDecide(req.id, 'rejected')}
                              className="rounded-[6px] border border-black/15 bg-white px-3 py-1.5 text-xs font-medium text-black transition-colors hover:bg-[#f5f5f5]"
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecide(req.id, 'approved')}
                              className="inline-flex items-center gap-1 rounded-[6px] bg-[#1434cb] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#173be8] active:bg-[#0f2595]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Setujui
                            </button>
                          </div>
                        ) : req.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Disetujui · Saldo terpotong
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                            <Clock className="h-3.5 w-3.5" />
                            Ditolak (tersimpan di audit)
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'fraud-journal' && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.3fr]">
                {/* Guard Anti-Fraud Card */}
                <div className="space-y-3 rounded-[6px] border border-black/10 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#1434cb]" />
                    <h4 className="text-xs font-semibold text-black">
                      Pemeriksaan Anti-Fraud Otomatis
                    </h4>
                  </div>
                  <div className="divide-y divide-black/8 text-xs">
                    <div className="flex items-start gap-2.5 py-2.5">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <div>
                        <p className="font-semibold text-black">
                          Duplikat nomor struk diblokir
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#4a4a4a]">
                          Ref <span className="font-mono">INV-0921</span> sudah
                          diklaim 2 hari lalu pada Outlet Bandung.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 py-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold text-black">
                          Indikasi pecah nota terdeteksi
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#4a4a4a]">
                          2 klaim kendaraan yang sama dalam 24 jam melewati
                          batas transaksi tunggal.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 pt-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        <p className="font-semibold text-black">
                          Rantai Audit SHA-256 valid
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#4a4a4a]">
                          1.284 log terverifikasi · tanpa perubahan mundur
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live COA Journal Preview */}
                <div className="overflow-hidden rounded-[6px] border border-black/10 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-[#1434cb]" />
                      <h4 className="text-xs font-semibold text-black">
                        Pratinjau Export Jurnal
                      </h4>
                    </div>
                    <div
                      className="inline-flex items-center gap-1 rounded-[4px] bg-[#f0f0f0] p-0.5"
                      role="group"
                      aria-label="Pilih format software akuntansi"
                    >
                      {(
                        [
                          { id: 'accurate', label: 'Accurate' },
                          { id: 'jurnal', label: 'Jurnal.id' },
                          { id: 'odoo', label: 'Odoo' },
                          { id: 'erpnext', label: 'ERPNext' },
                          { id: 'sap_b1', label: 'SAP B1' },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setSelectedJournal(fmt.id)}
                          className={`rounded-[3px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            selectedJournal === fmt.id
                              ? 'bg-white text-[#1434cb] shadow-xs'
                              : 'text-[#4a4a4a] hover:text-black'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-black/8 bg-[#fafafa] text-[11px] text-[#4a4a4a]">
                          <th className="px-4 py-2 font-semibold">COA</th>
                          <th className="px-3 py-2 font-semibold">Akun</th>
                          <th className="px-3 py-2 text-right font-semibold">
                            Debit
                          </th>
                          <th className="px-4 py-2 text-right font-semibold">
                            Kredit
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/6">
                        {JOURNAL_ROWS[selectedJournal].map((row) => (
                          <tr key={`${selectedJournal}-${row.coa}`}>
                            <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-[#1434cb]">
                              {row.coa}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-black">
                                {row.account}
                              </p>
                              <p className="text-[11px] text-[#4a4a4a]">
                                {row.memo}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[11px] text-black tabular-nums">
                              {row.debit > 0 ? formatIDR(row.debit) : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-[11px] text-black tabular-nums">
                              {row.credit > 0 ? formatIDR(row.credit) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
