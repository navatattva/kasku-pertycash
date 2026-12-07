import type {
  BusinessProfileConfig,
  IndustryPresetId,
} from '../../types/pettycash.ts';

export interface IndustryPresetCategorySeed {
  code: string;
  name: string;
  description: string;
  requiresReceipt: boolean;
}

export interface IndustryPresetDepartmentSeed {
  code: string;
  name: string;
  picName: string;
  monthlyBudget: number;
  lowBalanceThreshold: number;
}

export interface IndustryPresetDefinition {
  id: IndustryPresetId;
  label: string;
  shortLabel: string;
  description: string;
  exampleUseCase: string;
  unitLabel: string;
  assetTrackingEnabled: boolean;
  assetLabel: string;
  assetCodeLabel: string;
  starterCategories: IndustryPresetCategorySeed[];
  starterDepartments: IndustryPresetDepartmentSeed[];
}

export const DEFAULT_BUSINESS_NAME = 'KasKu';

export const INDUSTRY_PRESETS: readonly IndustryPresetDefinition[] = [
  {
    id: 'general',
    label: 'Umum / Multi-Bisnis',
    shortLabel: 'Umum',
    description:
      'Cocok untuk kantor operasional, jasa, agensi, klinik, dan perusahaan multi-divisi.',
    exampleUseCase: 'Operasional harian, transportasi, ATK, konsumsi, & perbaikan.',
    unitLabel: 'Divisi',
    assetTrackingEnabled: false,
    assetLabel: 'Aset & Unit',
    assetCodeLabel: 'Kode / ID Unit',
    starterCategories: [
      {
        code: 'OPS',
        name: 'Operasional Harian',
        description: 'Kebutuhan operasional rutin dan perlengkapan kerja',
        requiresReceipt: true,
      },
      {
        code: 'TRN',
        name: 'Transportasi & Parkir',
        description: 'BBM dinas, tol, parkir, dan ongkos kurir/ojek',
        requiresReceipt: true,
      },
      {
        code: 'ATK',
        name: 'ATK & Perlengkapan Kantor',
        description: 'Kertas, tinta printer, alat tulis, dan materai',
        requiresReceipt: true,
      },
      {
        code: 'KSM',
        name: 'Konsumsi & Pantry',
        description: 'Air galon, kopi/teh, snack rapat, dan makan lembur',
        requiresReceipt: true,
      },
      {
        code: 'MNT',
        name: 'Perbaikan & Maintenance',
        description: 'Servis AC, listrik, plumbing, dan perawatan peralatan',
        requiresReceipt: true,
      },
      {
        code: 'UTL',
        name: 'Utilitas & Kebersihan',
        description: 'Sabun, tisu, iuran keamanan, sampah, dan token listrik',
        requiresReceipt: false,
      },
    ],
    starterDepartments: [
      {
        code: 'OPS',
        name: 'Operasional Umum',
        picName: 'Admin Operasional',
        monthlyBudget: 15_000_000,
        lowBalanceThreshold: 3_000_000,
      },
      {
        code: 'GA',
        name: 'Kantor & GA',
        picName: 'Staf GA',
        monthlyBudget: 10_000_000,
        lowBalanceThreshold: 2_000_000,
      },
    ],
  },
  {
    id: 'fnb',
    label: 'FnB (Restoran, Kafe & Katering)',
    shortLabel: 'FnB',
    description:
      'Dirancang untuk outlet restoran, coffee shop, bakery, katering, dan dapur pusat (central kitchen).',
    exampleUseCase: 'Belanja pasar harian, gas LPG, es batu, kemasan, & kasbon chef.',
    unitLabel: 'Outlet',
    assetTrackingEnabled: false,
    assetLabel: 'Peralatan / Kurir',
    assetCodeLabel: 'Kode Alat / Motor',
    starterCategories: [
      {
        code: 'BHB',
        name: 'Bahan Baku Segar',
        description: 'Belanja pasar harian: sayur, buah, daging, susu, telur',
        requiresReceipt: true,
      },
      {
        code: 'GAS',
        name: 'Gas & Utilitas Dapur',
        description: 'Isi ulang gas LPG, es batu kristal, air galon, token listrik',
        requiresReceipt: true,
      },
      {
        code: 'KMS',
        name: 'Kemasan & Takeaway',
        description: 'Cup, sedotan, paper bag, kotak makanan, plastik, label',
        requiresReceipt: true,
      },
      {
        code: 'CLN',
        name: 'Kebersihan & Sanitasi',
        description: 'Sabun cuci piring, tisu, disinfektan, kantong sampah',
        requiresReceipt: true,
      },
      {
        code: 'KTC',
        name: 'Perbaikan Alat Dapur',
        description: 'Servis chiller, mesin kopi, kompor, blender, dan gas line',
        requiresReceipt: true,
      },
      {
        code: 'DLV',
        name: 'Ongkir & Belanja Instan',
        description: 'Pengiriman antar-outlet, ojek online, dan parkir belanja',
        requiresReceipt: false,
      },
    ],
    starterDepartments: [
      {
        code: 'CK',
        name: 'Central Kitchen',
        picName: 'Head Kitchen',
        monthlyBudget: 25_000_000,
        lowBalanceThreshold: 5_000_000,
      },
      {
        code: 'OTL-1',
        name: 'Outlet Utama',
        picName: 'Store Manager',
        monthlyBudget: 15_000_000,
        lowBalanceThreshold: 3_000_000,
      },
    ],
  },
  {
    id: 'logistics',
    label: 'Logistik, Kargo & Armada',
    shortLabel: 'Logistik',
    description:
      'Kontrol ketat uang jalan, BBM, tol, bongkar muat, dan perbandingan biaya per nomor polisi armada.',
    exampleUseCase: 'Solar truk, e-toll, servis ban/oli, kuli bongkar, & retribusi.',
    unitLabel: 'Divisi',
    assetTrackingEnabled: true,
    assetLabel: 'Armada & Truk',
    assetCodeLabel: 'Nomor Polisi',
    starterCategories: [
      {
        code: 'BBM',
        name: 'BBM & Solar',
        description: 'Pengisian solar/BBM armada dan kendaraan operasional',
        requiresReceipt: true,
      },
      {
        code: 'TOL',
        name: 'Tol & Parkir',
        description: 'Top-up e-toll, parkir pelabuhan, dan jembatan timbang',
        requiresReceipt: true,
      },
      {
        code: 'SRV',
        name: 'Servis & Suku Cadang',
        description: 'Tambal ban, ganti oli, sparepart darurat, dan bengkel',
        requiresReceipt: true,
      },
      {
        code: 'BGM',
        name: 'Bongkar Muat',
        description: 'Upah kuli bongkar muat, forklift, dan retribusi gudang',
        requiresReceipt: false,
      },
    ],
    starterDepartments: [
      {
        code: 'ARM',
        name: 'Operasional Armada',
        picName: 'Koordinator Armada',
        monthlyBudget: 25_000_000,
        lowBalanceThreshold: 5_000_000,
      },
      {
        code: 'GDG',
        name: 'Gudang & Sortir',
        picName: 'Kepala Gudang',
        monthlyBudget: 15_000_000,
        lowBalanceThreshold: 3_000_000,
      },
    ],
  },
  {
    id: 'retail',
    label: 'Retail, Toko & Distribusi',
    shortLabel: 'Retail',
    description:
      'Ideal untuk jaringan toko, minimarket, apotek, showroom, dan distribusi barang harian.',
    exampleUseCase: 'Kas kecil toko, display, plastik belanja, kurir, & kebersihan.',
    unitLabel: 'Cabang',
    assetTrackingEnabled: false,
    assetLabel: 'Aset & Inventaris',
    assetCodeLabel: 'Kode Aset',
    starterCategories: [
      {
        code: 'TOK',
        name: 'Perlengkapan Toko',
        description: 'Kantong belanja, kertas struk thermal, label harga, lakban',
        requiresReceipt: true,
      },
      {
        code: 'DSP',
        name: 'Display & Promo Lokal',
        description: 'Cetak banner, dekorasi rak, brosur, dan kebutuhan promo',
        requiresReceipt: true,
      },
      {
        code: 'KUR',
        name: 'Pengiriman & Kurir',
        description: 'Ongkos kirim lokal, antar pesanan pelanggan, dan parkir',
        requiresReceipt: true,
      },
      {
        code: 'MNT',
        name: 'Perawatan Toko',
        description: 'Lampu, servis AC/EDC, kunci, dan kebersihan gerai',
        requiresReceipt: true,
      },
    ],
    starterDepartments: [
      {
        code: 'CBG-1',
        name: 'Toko Cabang Utama',
        picName: 'Kepala Toko',
        monthlyBudget: 12_000_000,
        lowBalanceThreshold: 2_500_000,
      },
      {
        code: 'WH',
        name: 'Gudang Stok',
        picName: 'Admin Gudang',
        monthlyBudget: 10_000_000,
        lowBalanceThreshold: 2_000_000,
      },
    ],
  },
  {
    id: 'project',
    label: 'Konstruksi, Kontraktor & Proyek',
    shortLabel: 'Proyek',
    description:
      'Kelola kas kecil lapangan per site proyek, kasbon mandor, material darurat, dan alat berat.',
    exampleUseCase: 'Material cepat, upah tukang harian, BBM genset, & sewa alat.',
    unitLabel: 'Proyek',
    assetTrackingEnabled: true,
    assetLabel: 'Alat & Unit Site',
    assetCodeLabel: 'Kode Alat / Unit',
    starterCategories: [
      {
        code: 'MAT',
        name: 'Material Lapangan Darurat',
        description: 'Baut, paku, semen eceran, kabel, pipa, dan bahan bantu',
        requiresReceipt: true,
      },
      {
        code: 'UPH',
        name: 'Upah Harian & Lembur',
        description: 'Upah pekerja harian lepas, mandor, dan konsumsi lembur',
        requiresReceipt: false,
      },
      {
        code: 'ALT',
        name: 'BBM & Sewa Alat Ringan',
        description: 'Solar genset, sewa scaffolding, bor, dan servis alat',
        requiresReceipt: true,
      },
      {
        code: 'K3',
        name: 'APD & Keselamatan Kerja',
        description: 'Helm, sarung tangan, rompi safety, P3K, dan rambu proyek',
        requiresReceipt: true,
      },
    ],
    starterDepartments: [
      {
        code: 'PRJ-A',
        name: 'Site Proyek A',
        picName: 'Site Manager',
        monthlyBudget: 30_000_000,
        lowBalanceThreshold: 6_000_000,
      },
      {
        code: 'PRJ-HQ',
        name: 'Kantor Teknik & Logistik',
        picName: 'Admin Proyek',
        monthlyBudget: 12_000_000,
        lowBalanceThreshold: 2_500_000,
      },
    ],
  },
] as const;

export const VALID_INDUSTRY_PRESET_IDS = new Set<IndustryPresetId>(
  INDUSTRY_PRESETS.map((p) => p.id)
);

export function isValidIndustryPresetId(value: unknown): value is IndustryPresetId {
  return (
    typeof value === 'string' &&
    VALID_INDUSTRY_PRESET_IDS.has(value as IndustryPresetId)
  );
}

export function getIndustryPreset(id: IndustryPresetId): IndustryPresetDefinition {
  return (
    INDUSTRY_PRESETS.find((p) => p.id === id) ?? INDUSTRY_PRESETS[0]
  );
}

export function createDefaultBusinessProfile(
  presetId: IndustryPresetId = 'general',
  companyName: string = DEFAULT_BUSINESS_NAME,
  updatedAt: string = new Date().toISOString()
): BusinessProfileConfig {
  const preset = getIndustryPreset(presetId);
  const cleanName = companyName.trim().slice(0, 60) || DEFAULT_BUSINESS_NAME;
  return {
    companyName: cleanName,
    industryPreset: preset.id,
    unitLabel: preset.unitLabel,
    assetTrackingEnabled: preset.assetTrackingEnabled,
    assetLabel: preset.assetLabel,
    assetCodeLabel: preset.assetCodeLabel,
    updatedAt,
  };
}

export function resolveBusinessProfile(
  raw?: Partial<BusinessProfileConfig> | null
): BusinessProfileConfig {
  const presetId: IndustryPresetId = isValidIndustryPresetId(raw?.industryPreset)
    ? raw.industryPreset
    : 'general';
  const preset = getIndustryPreset(presetId);
  return {
    companyName:
      typeof raw?.companyName === 'string' && raw.companyName.trim().length > 0
        ? raw.companyName.trim().slice(0, 60)
        : DEFAULT_BUSINESS_NAME,
    industryPreset: preset.id,
    unitLabel:
      typeof raw?.unitLabel === 'string' && raw.unitLabel.trim().length > 0
        ? raw.unitLabel.trim().slice(0, 30)
        : preset.unitLabel,
    assetTrackingEnabled:
      typeof raw?.assetTrackingEnabled === 'boolean'
        ? raw.assetTrackingEnabled
        : preset.assetTrackingEnabled,
    assetLabel:
      typeof raw?.assetLabel === 'string' && raw.assetLabel.trim().length > 0
        ? raw.assetLabel.trim().slice(0, 35)
        : preset.assetLabel,
    assetCodeLabel:
      typeof raw?.assetCodeLabel === 'string' &&
      raw.assetCodeLabel.trim().length > 0
        ? raw.assetCodeLabel.trim().slice(0, 35)
        : preset.assetCodeLabel,
    updatedAt:
      typeof raw?.updatedAt === 'string' && raw.updatedAt.trim().length > 0
        ? raw.updatedAt
        : '2026-11-01T00:00:00.000Z',
  };
}
