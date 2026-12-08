import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type { BillingCycle } from '../types/pettycash.ts';
import { formatIDR } from '../utils/formatters.ts';
import {
  ANNUAL_DISCOUNT_PCT,
  SAAS_PLANS,
  TRIAL_DURATION_DAYS,
} from '../utils/subscriptionPlans.ts';
import { LandingAppShowcase } from './LandingAppShowcase.tsx';
import heroFinanceImg from '../assets/images/landing_hero_finance_1796719314612.jpg';
import receiptWorkflowImg from '../assets/images/landing_receipt_workflow_1796719313823.jpg';
import umkmBranchImg from '../assets/images/landing_umkm_branch_1796719316185.jpg';

interface LandingPageProps {
  brandTitle: string;
  needsInitialSetup: boolean;
  onEnterApp: (mode: 'login' | 'setup') => void;
}

const PROOF_METRICS = [
  {
    value: `${TRIAL_DURATION_DAYS} Hari`,
    label: 'Uji coba penuh paket Pro tanpa kartu kredit',
  },
  {
    value: '2 Tahap',
    label: 'Approval Finance & Direktur anti self-approval',
  },
  {
    value: 'SHA-256',
    label: 'Rantai audit log tahan ubah & hapus mundur',
  },
  {
    value: 'Rp 0',
    label: 'Paket Lite gratis selamanya untuk usaha mikro',
  },
] as const;

const PAIN_HOOKS = [
  {
    number: '01',
    hook: '“Nominalnya receh, tapi pas dihitung akhir bulan kok habis jutaan?”',
    detail:
      'Bensin, parkir, beli galon, sampai kebutuhan dadakan outlet sering tercecer karena cuma dicatat di chat atau kertas bon yang luntur.',
  },
  {
    number: '02',
    hook: '“Kasbon keluar cepat, giliran minta struk realisasinya susah.”',
    detail:
      'Tanpa kontrol jatuh tempo dan status gantung, uang muka karyawan menumpuk dan saldo kas nyata tidak pernah sama dengan catatan.',
  },
  {
    number: '03',
    hook: '“Akhir bulan bukannya baca profit, malah lembur salin Excel.”',
    detail:
      'Tim finance habis berjam-jam mencocokkan mutasi, mengejar approval direktur, dan input ulang satu per satu ke software akuntansi.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Foto struk saat belanja — tanpa kirim ke grup WA',
    description:
      'Staf langsung input klaim petty cash, pecah multi-kategori dalam 1 nota, atau ajukan kasbon (DP) dari browser. Tidak ada lagi bon terlipat di saku.',
  },
  {
    step: '02',
    title: 'Sistem saring kecurangan sebelum Anda setujui',
    description:
      'Guard Anti-Fraud otomatis mendeteksi nomor nota ganda, indikasi pecah nota, dan batas plafon—baru masuk ke antrean klik Finance & Direktur.',
  },
  {
    step: '03',
    title: 'Tutup kas cocok & jurnal langsung siap impor',
    description:
      'Hitung pecahan uang tunai saat opname harian, kunci periode agar data lama tak bisa diubah, lalu export jurnal ke Accurate, Jurnal.id, Odoo, ERPNext, SAP B1, NetSuite, atau Xero.',
  },
] as const;

const UMKM_SCENARIOS = [
  {
    segment: 'Kuliner & Multi-Outlet',
    headline: '“Dulu tutup buku 4 cabang makan waktu seharian, sekarang beres sebelum toko tutup.”',
    before:
      'Nota belanja barista menumpuk di 4 grup WhatsApp berbeda dan baru ketahuan ada selisih kas seminggu kemudian.',
    after:
      'Saldo kas terpisah per outlet dengan approval 2 tahap. Selisih kas langsung terdeteksi saat opname harian dan owner bisa pantau real-time.',
    author: 'Nadia Kusuma',
    role: 'Manajer Operasional · Kopi Nusantara Roastery (Contoh Skenario)',
  },
  {
    segment: 'Bengkel & Distribusi',
    headline: '“Baru pakai sebulan, langsung ketahuan ada nota BBM yang nyaris diklaim dua kali.”',
    before:
      'Klaim servis & BBM lapangan sulit dicek ulang satu per satu, sementara kasbon teknisi sering lewat jatuh tempo tanpa bukti.',
    after:
      'Referensi struk duplikat langsung diblokir otomatis, biaya terikat ke aset/armada, dan QR kasbon menjaga uang muka selalu berujung realisasi.',
    author: 'Hendra Wijaya',
    role: 'Direktur · CV Karya Mandiri Motor (Contoh Skenario)',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'Apa yang terjadi setelah masa uji coba gratis 14 hari berakhir?',
    a: 'Tersedia masa tenggang 3 hari untuk memilih paket berbayar. Jika Anda belum ingin upgrade, akun otomatis beralih ke paket Lite (Gratis selamanya) dan seluruh data transaksi lama tetap aman serta dapat diekspor.',
  },
  {
    q: 'Apakah perlu kartu kredit untuk memulai?',
    a: 'Tidak perlu. Anda langsung mendapatkan akses penuh paket Pro selama 14 hari saat aktivasi akun pertama, dan pembayaran langganan mendukung Transfer Bank (BCA / Mandiri) serta QRIS.',
  },
  {
    q: 'Apakah bisa dipakai untuk bisnis dengan banyak cabang atau divisi?',
    a: 'Ya. Setiap cabang atau divisi memiliki saldo kas kecil, plafon anggaran, dan histori top-up sendiri. Paket Starter mendukung 2 cabang, Bisnis hingga 5 cabang, dan Pro tanpa batas cabang.',
  },
  {
    q: 'Software akuntansi apa saja yang didukung untuk export jurnal?',
    a: 'Mulai paket Bisnis, Anda dapat memetakan kode COA internal dan mengunduh file jurnal siap impor untuk Accurate Online, Jurnal.id / Mekari, Odoo ERP (account.move), ERPNext / Frappe, SAP Business One (DTW), Oracle NetSuite, Xero, serta format CSV standar umum.',
  },
  {
    q: 'Bagaimana keamanan data dan pencegahan kecurangan karyawan?',
    a: 'KasKu memisahkan hak akses lewat RBAC, mencegah pengguna menyetujui pengajuannya sendiri, memblokir nomor struk duplikat, serta mencatat setiap aktivitas ke dalam rantai hash SHA-256.',
  },
] as const;

export function LandingPage({
  brandTitle,
  needsInitialSetup,
  onEnterApp,
}: LandingPageProps) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const primaryAuthMode: 'setup' | 'login' = needsInitialSetup
    ? 'setup'
    : 'login';

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-black flex flex-col">
      {/* Top Bar Contract: 1-row, 3 zones, Visa Nova alternate surface + gold rule */}
      <header className="v-surface v-alternate visa-gold-rule sticky top-0 z-30 h-16 bg-[#1434cb] text-white">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#beranda"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            {brandTitle}
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-white/90"
          >
            <a
              href="#fitur"
              className="transition-colors hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Fitur
            </a>
            <a
              href="#pratinjau"
              className="transition-colors hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Pratinjau
            </a>
            <a
              href="#cara-kerja"
              className="transition-colors hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Cara Kerja
            </a>
            <a
              href="#harga"
              className="transition-colors hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Harga
            </a>
            <a
              href="#faq"
              className="transition-colors hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onEnterApp('login')}
            className="rounded-[6px] bg-white px-4 py-2 text-xs font-semibold text-[#1434cb] transition-colors hover:bg-[#f0f0f0] active:bg-[#e5e5e5] whitespace-nowrap shrink-0"
          >
            Masuk
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section: Balanced 2-column split + full-width 4-col proof strip */}
        <section id="beranda" className="border-b border-black/10 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
              <div className="flex flex-col justify-center">
                <p className="text-xs font-semibold text-[#1434cb]">
                  Kas Kecil &amp; Kasbon UMKM · Stop Kebocoran Diam-Diam
                </p>

                <h1 className="mt-4 max-w-xl font-display text-[clamp(2.15rem,3.9vw,3.3rem)] font-bold leading-[1.12] tracking-tight text-black [text-wrap:balance]">
                  Uang kas keluar terus, tapi notanya hilang di grup WhatsApp?
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4a4a4a]">
                  Bukan omzet yang kurang—sering kali profit tergerus dari kas
                  kecil yang tidak tercatat, kasbon gantung, dan nota ganda.
                  KasKu rapikan semuanya dari foto struk, approval 2 tahap,
                  opname fisik, sampai export jurnal siap pakai.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onEnterApp(primaryAuthMode)}
                    className="inline-flex items-center gap-2 rounded-[6px] bg-[#1434cb] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173be8] active:bg-[#0f2595] whitespace-nowrap shrink-0"
                  >
                    <span>
                      {needsInitialSetup
                        ? `Rapikan Kas Gratis ${TRIAL_DURATION_DAYS} Hari`
                        : 'Masuk ke Workspace'}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#fcc015]" />
                  </button>

                  <a
                    href="#pratinjau"
                    className="inline-flex items-center gap-1.5 px-2 py-2.5 text-sm font-semibold text-[#1434cb] transition-colors hover:text-[#173be8] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Coba simulasi 30 detik
                  </a>
                </div>

                <p className="mt-4 text-xs text-[#4a4a4a]">
                  Tanpa kartu kredit · Setup 2 menit · Ada paket gratis
                  selamanya
                </p>
              </div>

              <div className="overflow-hidden rounded-[6px] border border-black/10 bg-[#f0f0f0]">
                {failedImages.hero ? (
                  <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-[#1434cb]/8 p-8 text-center">
                    <Building2 className="h-10 w-10 text-[#1434cb]" />
                    <p className="mt-3 text-sm font-semibold text-black">
                      Kontrol Kas Kecil Real-Time
                    </p>
                  </div>
                ) : (
                  <img
                    src={heroFinanceImg}
                    alt="Pemilik usaha dan manajer keuangan meninjau laporan kas kecil KasKu di laptop"
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed('hero')}
                    className="h-full w-full min-h-[260px] object-cover lg:h-full"
                  />
                )}
              </div>
            </div>

            {/* Full-width 4-column quantitative proof strip */}
            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-black/10 pt-8 lg:grid-cols-4">
              {PROOF_METRICS.map((metric) => (
                <div key={metric.value} className="space-y-1">
                  <p className="font-display text-2xl font-bold tracking-tight text-[#1434cb] tabular-nums">
                    {metric.value}
                  </p>
                  <p className="text-xs leading-snug text-[#4a4a4a]">
                    {metric.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pain-Point Hook Strip */}
        <section className="border-b border-black/10 bg-[#fafafa]">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#1434cb]">
                Pernah mengalami salah satunya?
              </p>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-black sm:text-2xl [text-wrap:balance]">
                Tiga masalah klasik yang diam-diam bikin kas bisnis selalu selisih.
              </h2>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
              {PAIN_HOOKS.map((item) => (
                <div
                  key={item.number}
                  className="rounded-[6px] border border-black/10 bg-white p-5"
                >
                  <span className="font-mono text-xs font-bold text-[#1434cb]">
                    {item.number}.
                  </span>
                  <h3 className="mt-2 font-display text-sm font-bold leading-snug text-black">
                    {item.hook}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#4a4a4a]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Application Preview Section */}
        <section id="pratinjau" className="border-b border-black/10 bg-[#f5f5f5]">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#1434cb]">
                Pratinjau Interaktif · Tanpa Login
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-black sm:text-3xl [text-wrap:balance]">
                Jangan cuma percaya janji—coba sendiri alurnya dalam 30 detik.
              </h2>
              <p className="text-sm leading-relaxed text-[#4a4a4a]">
                Cek saldo per outlet, klik <strong>Setujui</strong> pada
                pengajuan kas kecil, dan lihat bagaimana nota ganda diblokir
                serta jurnal akuntansi terbentuk otomatis.
              </p>
            </div>

            <div className="mt-8">
              <LandingAppShowcase />
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Capabilities Grid */}
        <section id="fitur" className="border-b border-black/10 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#1434cb]">
                Kapabilitas Utama
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-black sm:text-3xl [text-wrap:balance]">
                Tutup semua celah bocor sebelum uang benar-benar dicairkan.
              </h2>
              <p className="text-sm leading-relaxed text-[#4a4a4a]">
                Setiap rupiah keluar punya penanggung jawab, bukti foto, dan
                jejak audit yang tidak bisa dihapus diam-diam.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Marquee Card 01 (col-span-2) with editorial image */}
              <article className="flex flex-col justify-between overflow-hidden rounded-[6px] border border-black/10 bg-[#fafafa] lg:col-span-2">
                <div className="p-6 sm:p-7">
                  <p className="font-mono text-xs font-semibold text-[#1434cb]">
                    01. Pengajuan, Kasbon &amp; Approval
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold text-black">
                    Persetujuan 2 tahap dengan batas saldo per cabang
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4a4a4a]">
                    Setiap pengajuan wajib melampirkan foto struk dan kategori
                    biaya. Mendukung pemecahan beberapa kategori dalam satu
                    nota, uang muka (kasbon) dengan verifikasi QR, serta
                    pengeluaran rutin terjadwal.
                  </p>
                </div>
                <div className="border-t border-black/8 bg-[#f0f0f0]">
                  {failedImages.workflow ? (
                    <div className="flex h-52 items-center justify-center text-xs text-[#4a4a4a]">
                      Ilustrasi alur verifikasi struk dan laporan kas
                    </div>
                  ) : (
                    <img
                      src={receiptWorkflowImg}
                      alt="Meja kerja dengan laptop dan tablet menampilkan grafik kas serta tumpukan struk rapi"
                      referrerPolicy="no-referrer"
                      onError={() => markImageFailed('workflow')}
                      className="h-56 w-full object-cover sm:h-64"
                    />
                  )}
                </div>
              </article>

              {/* Marquee Contrast Card 02 (col-span-1) — Visa Blue Alternate Surface */}
              <article className="v-surface v-alternate flex flex-col justify-between rounded-[6px] border-t-[3px] border-t-[#fcc015] bg-[#1434cb] p-6 text-white sm:p-7">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#fcc015]">
                    02. Guard Anti-Fraud
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold text-white">
                    Cegah kebocoran sebelum uang dicairkan
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/85">
                    Sistem otomatis menolak kesalahan dan celah kecurangan yang
                    paling sering terjadi di kas kecil operasional.
                  </p>
                </div>

                <ul className="mt-6 space-y-3 border-t border-white/20 pt-5 text-xs text-white/95">
                  {[
                    'Blokir nomor referensi struk duplikat lintas klaim',
                    'Deteksi indikasi pecah nota & klaim kendaraan ganda',
                    'Cegah self-approval (pemohon tidak bisa setujui sendiri)',
                    'Batas plafon transaksi tunggal & proteksi saldo minus',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#fcc015]" />
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </article>

              {/* Secondary Row: 03, 04, 05 */}
              <article className="rounded-[6px] border border-black/10 bg-white p-6">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-xs font-semibold text-[#1434cb]">
                    03. Akuntansi
                  </p>
                  <FileSpreadsheet className="h-4 w-4 text-[#4a4a4a]" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-black">
                  Mapping COA &amp; Export Jurnal
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4a4a4a]">
                  Unduh jurnal debit-kredit siap impor ke Accurate, Jurnal.id,
                  Odoo, ERPNext, SAP Business One, NetSuite, Xero, atau CSV
                  standar tanpa salin-tempel manual tiap akhir bulan.
                </p>
              </article>

              <article className="rounded-[6px] border border-black/10 bg-white p-6">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-xs font-semibold text-[#1434cb]">
                    04. Tutup Kas
                  </p>
                  <Lock className="h-4 w-4 text-[#4a4a4a]" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-black">
                  Opname Fisik &amp; Kunci Periode
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4a4a4a]">
                  Cocokkan uang fisik dengan saldo sistem, wajibkan catatan jika
                  ada selisih, lalu kunci bulan agar transaksi lama tidak
                  berubah.
                </p>
              </article>

              <article className="rounded-[6px] border border-black/10 bg-white p-6">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-xs font-semibold text-[#1434cb]">
                    05. Modul Lanjutan
                  </p>
                  <Receipt className="h-4 w-4 text-[#4a4a4a]" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-black">
                  Pajak Indonesia, Forecast &amp; WhatsApp
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4a4a4a]">
                  Aktifkan perhitungan PPN dan PPh 21/23, proyeksi ketahanan kas
                  harian, serta notifikasi approval WhatsApp sesuai kebutuhan.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* How It Works + Adjacent Proof Scenarios */}
        <section id="cara-kerja" className="border-b border-black/10 bg-[#f5f5f5]">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
              <div className="overflow-hidden rounded-[6px] border border-black/10 bg-[#e5e5e5]">
                {failedImages.branch ? (
                  <div className="flex h-full min-h-[280px] items-center justify-center p-8 text-xs text-[#4a4a4a]">
                    Operasional outlet UMKM
                  </div>
                ) : (
                  <img
                    src={umkmBranchImg}
                    alt="Suasana operasional kedai kopi modern UMKM Indonesia di pagi hari"
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed('branch')}
                    className="h-full w-full min-h-[260px] object-cover"
                  />
                )}
              </div>

              <div className="flex flex-col justify-center">
                <p className="text-xs font-semibold text-[#1434cb]">
                  Cara Kerja · 3 Langkah Simpel
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-black sm:text-3xl [text-wrap:balance]">
                  Tim lapangan cukup foto struk. Anda tinggal klik setuju.
                </h2>

                <div className="mt-8 divide-y divide-black/10 border-y border-black/10">
                  {WORKFLOW_STEPS.map((item) => (
                    <div
                      key={item.step}
                      className="grid grid-cols-[44px_1fr] gap-4 py-5"
                    >
                      <span className="font-mono text-sm font-bold text-[#1434cb] tabular-nums">
                        {item.step}.
                      </span>
                      <div>
                        <h3 className="font-display text-base font-bold text-black">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#4a4a4a]">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Adjacent Claim-to-Proof Scenarios */}
            <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-2">
              {UMKM_SCENARIOS.map((sc) => (
                <article
                  key={sc.segment}
                  className="flex flex-col justify-between rounded-[6px] border border-black/10 bg-white p-6"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#1434cb]">
                      {sc.segment}
                    </p>
                    <h3 className="mt-2 font-display text-lg font-bold text-black">
                      {sc.headline}
                    </h3>
                    <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#4a4a4a]">
                      <p>
                        <strong className="text-black">Sebelum:</strong>{' '}
                        {sc.before}
                      </p>
                      <p>
                        <strong className="text-black">Sesudah:</strong>{' '}
                        {sc.after}
                      </p>
                    </div>
                  </div>
                  <p className="mt-5 border-t border-black/8 pt-3 text-[11px] text-[#4a4a4a]">
                    <span className="font-semibold text-black">{sc.author}</span>{' '}
                    · {sc.role}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* UMKM SaaS Pricing Section (live from subscriptionPlans.ts) */}
        <section id="harga" className="border-b border-black/10 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl space-y-2">
                <p className="text-xs font-semibold text-[#1434cb]">
                  Harga Ramah UMKM · Mulai Rp 23.000/bulan
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-black sm:text-3xl [text-wrap:balance]">
                  Lebih murah dari satu kali salah hitung kas kecil.
                </h2>
                <p className="text-xs leading-relaxed text-[#4a4a4a]">
                  Coba semua fitur paket Pro gratis selama {TRIAL_DURATION_DAYS}{' '}
                  hari. Cocok baru lanjut, belum butuh otomatis turun ke paket
                  Lite gratis.
                </p>
              </div>

              <div
                className="inline-flex items-center gap-1 self-start rounded-[6px] border border-black/10 bg-[#f0f0f0] p-1"
                role="group"
                aria-label="Pilih siklus pembayaran"
              >
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  className={`rounded-[4px] px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    cycle === 'monthly'
                      ? 'bg-white text-[#1434cb] shadow-xs'
                      : 'text-[#4a4a4a] hover:text-black'
                  }`}
                >
                  Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setCycle('annual')}
                  className={`rounded-[4px] px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    cycle === 'annual'
                      ? 'bg-white text-[#1434cb] shadow-xs'
                      : 'text-[#4a4a4a] hover:text-black'
                  }`}
                >
                  Tahunan · Hemat {ANNUAL_DISCOUNT_PCT}%
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {SAAS_PLANS.map((plan) => {
                const displayMonthly =
                  cycle === 'annual'
                    ? plan.annualMonthlyPrice
                    : plan.monthlyPrice;
                const savings =
                  plan.monthlyPrice > 0
                    ? plan.monthlyPrice * 12 - plan.annualTotalPrice
                    : 0;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-[6px] border p-5 ${
                      plan.recommended
                        ? 'border-[#1434cb] border-t-[3px] border-t-[#fcc015] bg-[#f6f9ff]/40'
                        : 'border-black/12 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-black">
                          {plan.name}
                        </h3>
                        {plan.recommended && (
                          <span className="text-[11px] font-semibold text-[#1434cb]">
                            Paling Populer
                          </span>
                        )}
                      </div>
                      <p className="mt-1 min-h-[54px] text-xs leading-relaxed text-[#4a4a4a]">
                        {plan.tagline}
                      </p>

                      <div className="mt-4 border-t border-black/8 pt-4">
                        <div className="flex items-baseline gap-1">
                          <span className="font-display text-2xl font-bold tracking-tight text-black tabular-nums">
                            {formatIDR(displayMonthly)}
                          </span>
                          <span className="text-xs text-[#4a4a4a]">/bln</span>
                        </div>
                        <p className="mt-1 min-h-[16px] text-[11px] text-[#4a4a4a] tabular-nums">
                          {plan.monthlyPrice === 0
                            ? 'Gratis selamanya'
                            : cycle === 'annual'
                              ? `Ditagih ${formatIDR(plan.annualTotalPrice)}/thn · Hemat ${formatIDR(savings)}`
                              : `Atau ${formatIDR(plan.annualMonthlyPrice)}/bln jika tahunan`}
                        </p>
                      </div>

                      <ul className="mt-4 space-y-2.5 border-t border-black/8 pt-4 text-xs text-black/85">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1434cb]" />
                            <span className="leading-snug">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onEnterApp(primaryAuthMode)}
                      className={`mt-6 w-full rounded-[6px] px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        plan.recommended
                          ? 'bg-[#1434cb] text-white hover:bg-[#173be8] active:bg-[#0f2595]'
                          : 'border border-black/20 bg-white text-black hover:bg-[#f5f5f5]'
                      }`}
                    >
                      {plan.monthlyPrice === 0
                        ? 'Mulai Gratis'
                        : `Coba Gratis ${TRIAL_DURATION_DAYS} Hari`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-col gap-2 border-t border-black/8 pt-4 text-xs text-[#4a4a4a] sm:flex-row sm:items-center sm:justify-between">
              <span>
                Pembayaran via Transfer Bank (BCA / Mandiri) atau QRIS · Invoice
                PDF siap cetak.
              </span>
              <span>Bisa upgrade atau downgrade paket kapan saja.</span>
            </div>
          </div>
        </section>

        {/* Interactive FAQ Accordion */}
        <section id="faq" className="border-b border-black/10 bg-[#f5f5f5]">
          <div className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1434cb]">
                Pertanyaan Umum
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-black sm:text-3xl">
                Hal yang sering ditanyakan pemilik UMKM.
              </h2>
            </div>

            <div className="mt-8 divide-y divide-black/10 overflow-hidden rounded-[6px] border border-black/10 bg-white">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-black transition-colors hover:bg-[#fafafa]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#1434cb] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs leading-relaxed text-[#4a4a4a]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Conversion Band (Visa Blue Alternate Surface) */}
        <section className="v-surface v-alternate border-t-[3px] border-t-[#fcc015] bg-[#1434cb] text-white">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#fcc015]">
                Satu nota hilang saja bisa lebih mahal dari biaya langganan sebulan
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                Jangan tunggu selisih kas jutaan baru mulai merapikan pembukuan.
              </h2>
              <p className="text-sm text-white/85">
                Aktifkan workspace dalam 2 menit dan uji seluruh fitur paket Pro
                gratis selama {TRIAL_DURATION_DAYS} hari—tanpa kartu kredit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterApp(primaryAuthMode)}
              className="inline-flex items-center gap-2 rounded-[6px] bg-white px-6 py-3 text-sm font-semibold text-[#1434cb] transition-colors hover:bg-[#f0f0f0] active:bg-[#e5e5e5] whitespace-nowrap shrink-0"
            >
              <span>
                {needsInitialSetup
                  ? `Coba Gratis ${TRIAL_DURATION_DAYS} Hari`
                  : 'Masuk Sekarang'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-black/10 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-[#4a4a4a] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-black">
              {brandTitle}
            </span>
            <span aria-hidden="true">·</span>
            <span>PT KasKu Digital Nusantara</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#fitur" className="hover:text-black hover:underline">
              Fitur
            </a>
            <a href="#pratinjau" className="hover:text-black hover:underline">
              Pratinjau
            </a>
            <a href="#harga" className="hover:text-black hover:underline">
              Harga
            </a>
            <a href="#faq" className="hover:text-black hover:underline">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onEnterApp('login')}
              className="font-semibold text-[#1434cb] hover:underline"
            >
              Masuk
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
