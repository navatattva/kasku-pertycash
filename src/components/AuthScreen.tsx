import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { AuthStatusInfo, IndustryPresetId } from '../types/pettycash.ts';
import {
  DEFAULT_BUSINESS_NAME,
  INDUSTRY_PRESETS,
} from '../utils/pettycashLogic.ts';
import { TRIAL_DURATION_DAYS } from '../utils/subscriptionPlans.ts';
import { PricingModal } from './PricingModal.tsx';

interface AuthScreenProps {
  authStatus: AuthStatusInfo | null;
  checkingStatus: boolean;
  statusError: string;
  expiredNotice: string;
  onRetryStatus: () => void;
  onLogin: (payload: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onBootstrap: (payload: {
    name: string;
    email: string;
    password: string;
    passcode?: string;
    companyName?: string;
    industryPreset?: IndustryPresetId;
  }) => Promise<{ ok: boolean; error?: string }>;
  initialMode?: 'setup' | 'login' | null;
  onBackToLanding?: () => void;
  onOpenPlatformPortal?: () => void;
}

const VALUE_POINTS = [
  'Approval kas kecil & kasbon real-time dengan kontrol saldo per unit',
  'Guard Anti-Fraud otomatis: blokir nota ganda, pecah nota & self-approval',
  'Export jurnal siap impor (Accurate, Jurnal.id, Odoo, ERPNext, SAP B1, NetSuite, Xero) & audit trail SHA-256',
] as const;

export function AuthScreen({
  authStatus,
  checkingStatus,
  statusError,
  expiredNotice,
  onRetryStatus,
  onLogin,
  onBootstrap,
  initialMode = null,
  onBackToLanding,
  onOpenPlatformPortal,
}: AuthScreenProps) {
  const [name, setName] = useState('Hendra Kusuma');
  const [companyName, setCompanyName] = useState(DEFAULT_BUSINESS_NAME);
  const [industryPreset, setIndustryPreset] =
    useState<IndustryPresetId>('general');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pricingOpen, setPricingOpen] = useState(false);
  const [modeOverride, setModeOverride] = useState<'setup' | 'login' | null>(
    () => {
      if (initialMode) return initialMode;
      if (typeof window !== 'undefined' && window.location.hash === '#login') {
        return 'login';
      }
      return null;
    }
  );

  const canSetup = Boolean(authStatus?.needsInitialSetup);
  const isSetupMode = canSetup && modeOverride !== 'login';
  const brandTitle = authStatus?.companyName || DEFAULT_BUSINESS_NAME;
  const brandInitial = brandTitle.trim().charAt(0).toUpperCase() || 'K';

  const switchAuthMode = (targetMode: 'setup' | 'login') => {
    setModeOverride(targetMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
    setPasscode('');
    if (typeof window !== 'undefined') {
      const base = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(
        null,
        '',
        targetMode === 'login' ? `${base}#login` : base
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetupMode) {
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setSubmitting(true);
      const res = await onBootstrap({
        name,
        email,
        password,
        passcode: authStatus?.hasEnvAdminPasscode ? passcode : undefined,
        companyName: companyName.trim() || DEFAULT_BUSINESS_NAME,
        industryPreset,
      });
      setSubmitting(false);
      if (!res.ok) setError(res.error || 'Gagal mengaktifkan akun admin.');
      return;
    }

    setSubmitting(true);
    const res = await onLogin({ email, password });
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Login gagal.');
  };

  const inputClass =
    'w-full rounded-[6px] border border-black/20 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-[#5c5c5c] transition-colors focus:border-[#1434cb] focus:outline-none focus:ring-2 focus:ring-[#1434cb]/20';

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-black flex flex-col">
      {/* Official Visa Nova alternate-palette top navigation bar */}
      <header className="v-surface v-alternate visa-gold-rule bg-[#1434cb] text-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-white text-[#1434cb] font-display text-base font-bold">
              {brandInitial}
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block font-display text-base font-bold tracking-tight text-white truncate">
                {brandTitle}
              </span>
              <span className="hidden sm:block text-[11px] text-white/80">
                Petty Cash &amp; Approval Terkontrol
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-2 text-xs font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Beranda</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPricingOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              <span className="hidden sm:inline">Lihat Paket &amp; Harga UMKM</span>
              <span className="sm:hidden">Harga</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#fcc015]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main split workspace: Alternate hero on left, default surface form on right */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          {/* Left: Alternate-palette summary hero card */}
          <section className="v-surface v-alternate rounded-[6px] bg-[#1434cb] p-8 sm:p-10 text-white shadow-xs">
            <div className="flex items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#fcc015]">
                MANAJEMEN KAS KECIL · AKSES TERAUTENTIKASI
              </p>
              <div
                className="hidden sm:block h-1.5 w-12 rounded-[2px] bg-[#fcc015]"
                aria-hidden="true"
              />
            </div>

            <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight leading-tight text-white">
              Kontrol kas kecil bisnis lebih rapi, cepat, dan aman.
            </h1>

            <p className="mt-4 text-base leading-relaxed text-white/85">
              Satu tempat untuk pengajuan biaya operasional, persetujuan
              Direktur, kasbon karyawan, opname fisik, hingga export jurnal
              akuntansi bulanan.
            </p>

            <ul className="mt-8 space-y-3.5 border-t border-white/20 pt-6 text-sm text-white/95">
              {VALUE_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-[#fcc015] text-black">
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                  <span className="leading-snug">{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-6 text-xs text-white/85">
              <div>
                <p className="font-semibold text-white">
                  Gratis Uji Coba {TRIAL_DURATION_DAYS} Hari · Paket Pro Penuh
                </p>
                <p className="mt-0.5 text-white/75">
                  Tanpa kartu kredit · Paket UMKM mulai Rp 29.000/bulan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPricingOpen(true)}
                className="font-semibold text-[#fcc015] underline underline-offset-4 hover:text-white transition-colors"
              >
                Bandingkan paket →
              </button>
            </div>
          </section>

          {/* Right: Clean white surface-1 authentication form */}
          <section className="w-full max-w-md mx-auto lg:max-w-none space-y-4">
            {expiredNotice && (
              <div
                role="alert"
                className="rounded-[6px] border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950"
              >
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Sesi Berakhir Otomatis</p>
                  <p className="mt-0.5 leading-relaxed">{expiredNotice}</p>
                </div>
              </div>
            )}

            {checkingStatus ? (
              <div className="rounded-[6px] border border-black/10 bg-white p-10 text-center space-y-3">
                <div className="h-6 w-6 mx-auto rounded-full border-2 border-[#1434cb] border-t-transparent animate-spin" />
                <p className="text-xs text-[#4a4a4a]">
                  Memeriksa status keamanan server...
                </p>
              </div>
            ) : statusError ? (
              <div className="rounded-[6px] border border-rose-200 bg-white p-6 text-center space-y-3">
                <p className="text-xs font-semibold text-rose-700">
                  {statusError}
                </p>
                <button
                  type="button"
                  onClick={onRetryStatus}
                  className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] transition-colors"
                >
                  Coba Hubungkan Ulang
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-[6px] border border-black/10 bg-white p-6 sm:p-8 space-y-5"
              >
                <div className="flex items-start gap-3 border-b border-black/10 pb-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] bg-[#f6f9ff] border border-[#1434cb]/15 text-[#1434cb]">
                    {isSetupMode ? (
                      <UserPlus className="h-4 w-4" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-semibold text-black">
                      {isSetupMode
                        ? 'Aktivasi Direktur Pertama (Setup Awal)'
                        : 'Masuk ke Akun Anda'}
                    </h2>
                    <p className="text-xs text-[#4a4a4a] mt-0.5 leading-relaxed">
                      {isSetupMode
                        ? 'Buat akun Direktur (Super Admin) pertama untuk mengamankan workspace bisnis Anda.'
                        : 'Gunakan email dan kata sandi perusahaan untuk melanjutkan sesi kerja.'}
                    </p>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-[6px] border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  {isSetupMode && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label
                            htmlFor="auth-company-name"
                            className="block text-xs font-semibold text-black mb-1.5"
                          >
                            Nama Bisnis / Perusahaan
                          </label>
                          <input
                            id="auth-company-name"
                            type="text"
                            minLength={2}
                            maxLength={60}
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="Contoh: Kopi Nusantara"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="auth-industry-preset"
                            className="block text-xs font-semibold text-black mb-1.5"
                          >
                            Preset Industri
                          </label>
                          <select
                            id="auth-industry-preset"
                            value={industryPreset}
                            onChange={(e) =>
                              setIndustryPreset(
                                e.target.value as IndustryPresetId
                              )
                            }
                            className={inputClass}
                          >
                            {INDUSTRY_PRESETS.map((preset) => (
                              <option key={preset.id} value={preset.id}>
                                {preset.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="auth-name"
                          className="block text-xs font-semibold text-black mb-1.5"
                        >
                          Nama Lengkap Direktur / Admin
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Contoh: Hendra Kusuma"
                          className={inputClass}
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-black mb-1.5"
                    >
                      Alamat Email Perusahaan
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@perusahaan.id"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-black mb-1.5"
                    >
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={isSetupMode ? 8 : 1}
                        autoComplete={
                          isSetupMode ? 'new-password' : 'current-password'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          isSetupMode
                            ? 'Minimal 8 karakter (huruf & angka)'
                            : 'Masukkan kata sandi'
                        }
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Sembunyikan kata sandi'
                            : 'Lihat kata sandi'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4a4a4a] hover:text-black p-1"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isSetupMode && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-xs font-semibold text-black mb-1.5"
                      >
                        Konfirmasi Kata Sandi
                      </label>
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className={inputClass}
                      />
                    </div>
                  )}

                  {isSetupMode && authStatus?.hasEnvAdminPasscode && (
                    <div>
                      <label
                        htmlFor="auth-bootstrap-passcode"
                        className="block text-xs font-semibold text-black mb-1.5"
                      >
                        Passcode Aktivasi Server
                      </label>
                      <input
                        id="auth-bootstrap-passcode"
                        type="password"
                        required
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Masukkan ADMIN_BOOTSTRAP_PASSCODE"
                        className={inputClass}
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-[6px] bg-[#1434cb] px-4 py-3 text-sm font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] disabled:opacity-60 transition-colors"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {submitting
                      ? 'Memproses...'
                      : isSetupMode
                        ? 'Aktifkan Akun Super Admin & Masuk'
                        : `Masuk ke ${brandTitle}`}
                  </span>
                </button>

                {canSetup && (
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/10 text-xs">
                    <span className="text-[#4a4a4a]">
                      {isSetupMode
                        ? 'Sudah memiliki akun terdaftar?'
                        : 'Belum ada akun admin awal?'}
                    </span>
                    {isSetupMode ? (
                      <a
                        href="#login"
                        data-testid="init-admin-login-link"
                        onClick={(e) => {
                          e.preventDefault();
                          switchAuthMode('login');
                        }}
                        className="font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline inline-flex items-center gap-1"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Masuk ke Login</span>
                      </a>
                    ) : (
                      <a
                        href="#setup"
                        data-testid="login-to-init-admin-link"
                        onClick={(e) => {
                          e.preventDefault();
                          switchAuthMode('setup');
                        }}
                        className="font-semibold text-[#1434cb] hover:text-[#173be8] hover:underline inline-flex items-center gap-1"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Aktivasi Admin Pertama</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="rounded-[6px] bg-[#f5f5f5] border border-black/10 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#4a4a4a]">
                  <ShieldCheck className="h-4 w-4 text-[#1434cb] shrink-0 mt-0.5" />
                  <span>
                    Dilindungi rotasi Refresh Token, Rate Limiter anti-bruteforce,
                    RBAC dinamis, dan Audit Trail SHA-256.
                  </span>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>

      <footer className="border-t border-black/10 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[#4a4a4a] sm:px-6 lg:px-8">
          <span>{brandTitle} · Manajemen Petty Cash &amp; Approval</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>Akses terenkripsi · Mendukung ekspor jurnal akuntansi</span>
            {onOpenPlatformPortal && (
              <a
                href="#superadmin"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPlatformPortal();
                }}
                className="font-semibold text-slate-600 hover:text-[#1434cb] underline underline-offset-4 transition-colors"
              >
                Portal Platform
              </a>
            )}
          </div>
        </div>
      </footer>

      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        showStartTrialCta={canSetup}
        onStartTrial={() => switchAuthMode('setup')}
      />
    </div>
  );
}
