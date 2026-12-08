import { useState } from 'react';
import {
  AlertTriangle,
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
}

export function AuthScreen({
  authStatus,
  checkingStatus,
  statusError,
  expiredNotice,
  onRetryStatus,
  onLogin,
  onBootstrap,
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
      if (typeof window !== 'undefined' && window.location.hash === '#login') {
        return 'login';
      }
      return null;
    }
  );

  const canSetup = Boolean(authStatus?.needsInitialSetup);
  const isSetupMode = canSetup && modeOverride !== 'login';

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[6px] bg-[#1434cb] text-white font-display text-xl font-bold shadow-sm">
            {(authStatus?.companyName || DEFAULT_BUSINESS_NAME)
              .trim()
              .charAt(0)
              .toUpperCase() || 'K'}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {authStatus?.companyName || DEFAULT_BUSINESS_NAME}
          </h1>
          <p className="text-xs text-[#4a4a4a]">
            Sistem Manajemen Petty Cash &amp; Approval Terkontrol · Visa Nova Design System
          </p>
        </div>

        {expiredNotice && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900"
          >
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Sesi Berakhir Otomatis</p>
              <p className="mt-0.5 leading-relaxed">{expiredNotice}</p>
            </div>
          </div>
        )}

        {checkingStatus ? (
          <div className="rounded-[6px] border border-slate-200 bg-white p-8 text-center space-y-3 shadow-sm">
            <div className="h-6 w-6 mx-auto rounded-full border-2 border-[#1434cb] border-t-transparent animate-spin" />
            <p className="text-xs text-[#4a4a4a]">
              Memeriksa status keamanan server...
            </p>
          </div>
        ) : statusError ? (
          <div className="rounded-[6px] border border-rose-200 bg-white p-6 text-center space-y-3 shadow-sm">
            <p className="text-xs font-semibold text-rose-700">{statusError}</p>
            <button
              type="button"
              onClick={onRetryStatus}
              className="rounded-[6px] bg-[#1434cb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173be8]"
            >
              Coba Hubungkan Ulang
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-[6px] border border-slate-200 bg-white p-6 sm:p-7 shadow-sm space-y-5"
          >
            <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#f5f9ff] text-[#1434cb]">
                {isSetupMode ? (
                  <UserPlus className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {isSetupMode
                    ? 'Aktivasi Direktur Pertama (Setup Awal)'
                    : 'Masuk ke Akun Anda'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  {isSetupMode
                    ? 'Belum ada akun terdaftar. Buat akun Direktur (Super Admin) pertama untuk mengamankan aplikasi.'
                    : 'Masuk menggunakan email dan kata sandi. Anda akan diarahkan ke halaman terakhir yang diakses.'}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {error}
              </div>
            )}

            <div className="space-y-4">
              {isSetupMode && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-company-name"
                        className="block text-xs font-semibold text-slate-700 mb-1"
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
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-industry-preset"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Preset Industri
                      </label>
                      <select
                        id="auth-industry-preset"
                        value={industryPreset}
                        onChange={(e) =>
                          setIndustryPreset(e.target.value as IndustryPresetId)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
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
                      className="block text-xs font-semibold text-slate-700 mb-1"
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
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isSetupMode ? 8 : 1}
                    autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isSetupMode
                        ? 'Minimal 8 karakter (huruf & angka)'
                        : 'Masukkan kata sandi'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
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
                    className="block text-xs font-semibold text-slate-700 mb-1"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                  />
                </div>
              )}

              {isSetupMode && authStatus?.hasEnvAdminPasscode && (
                <div>
                  <label
                    htmlFor="auth-bootstrap-passcode"
                    className="block text-xs font-semibold text-slate-700 mb-1"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-[6px] bg-[#1434cb] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173be8] disabled:opacity-60 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Memproses...'
                  : isSetupMode
                  ? 'Aktifkan Akun Super Admin & Masuk'
                  : `Masuk ke ${authStatus?.companyName || DEFAULT_BUSINESS_NAME}`}
              </span>
            </button>

            {canSetup && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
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

            <div className="rounded-[6px] bg-[#f5f5f5] border border-slate-200 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#4a4a4a]">
              <ShieldCheck className="h-4 w-4 text-[#1434cb] shrink-0 mt-0.5" />
              <span>
                Dilindungi rotasi Refresh Token, Rate Limiter anti-bruteforce, RBAC dinamis, dan Audit Trail SHA-256 (Visa Nova Theme).
              </span>
            </div>
          </form>
        )}

        <div className="text-center text-xs text-[#4a4a4a]">
          <span>Gratis uji coba {TRIAL_DURATION_DAYS} hari · Paket mulai Rp 29.000/bln · </span>
          <button
            type="button"
            onClick={() => setPricingOpen(true)}
            className="font-semibold text-[#1434cb] underline-offset-4 hover:text-[#173be8] hover:underline"
          >
            Lihat Paket &amp; Harga UMKM
          </button>
        </div>
      </div>

      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        showStartTrialCta={canSetup}
        onStartTrial={() => switchAuthMode('setup')}
      />
    </div>
  );
}
