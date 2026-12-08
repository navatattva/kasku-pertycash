import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ApiError, pettycashApi } from '../api/pettycashApi.ts';
import type {
  PlatformAuthBundle,
  PlatformAuthStatus,
} from '../types/pettycash.ts';

interface SuperAdminAuthScreenProps {
  onAuthenticated: (bundle: PlatformAuthBundle) => void;
  onBackToTenantLogin: () => void;
  onBackToLanding: () => void;
}

export function SuperAdminAuthScreen({
  onAuthenticated,
  onBackToTenantLogin,
  onBackToLanding,
}: SuperAdminAuthScreenProps) {
  const [status, setStatus] = useState<PlatformAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      setLoadingStatus(true);
      setError('');
      const info = await pettycashApi.superadmin.getAuthStatus();
      setStatus(info);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memuat status Portal Platform Super Admin.'
      );
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!status) return;
    setError('');

    if (status.needsClaim && password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const bundle = status.needsClaim
        ? await pettycashApi.superadmin.claim({ name, email, password })
        : await pettycashApi.superadmin.login({ email, password });
      onAuthenticated(bundle);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Autentikasi Platform Super Admin gagal.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isClaimMode = Boolean(status?.needsClaim);

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col">
      {/* Top bar */}
      <header className="h-16 bg-slate-950 text-white border-b-2 border-[#fcc015] px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-[6px] bg-[#fcc015] text-slate-950 flex items-center justify-center">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight leading-none">
              KasKu Platform Control
            </p>
            <p className="text-[11px] text-white/60 mt-0.5">
              Portal Khusus Pemilik Platform (Terpisah dari Tenant)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToLanding}
            className="text-xs font-medium text-white/75 hover:text-white transition-colors"
          >
            Beranda
          </button>
          <button
            type="button"
            onClick={onBackToTenantLogin}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Login Tenant
          </button>
        </div>
      </header>

      {/* Center card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="bg-slate-950 px-6 py-5 text-white border-b border-slate-800">
            <div className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#fcc015] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950 mb-2">
              <Lock className="h-3 w-3" />
              {isClaimMode ? 'Setup Pertama Kali' : 'Platform Owner Only'}
            </div>
            <h1 className="text-lg font-bold tracking-tight">
              {isClaimMode
                ? 'Klaim Akun Platform Super Admin'
                : 'Masuk Console Super Admin'}
            </h1>
            <p className="text-xs text-white/70 mt-1 leading-relaxed">
              {isClaimMode
                ? 'Buat kredensial khusus pemilik platform untuk mengelola seluruh tenant dan melakukan audit read-only. Form ini otomatis terkunci setelah diklaim.'
                : 'Gunakan kredensial Platform Super Admin Anda. Akun Direktur / user tenant tidak dapat masuk melalui portal ini.'}
            </p>
          </div>

          <div className="p-6">
            {loadingStatus ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Memeriksa status portal platform...
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
                  >
                    {error}
                  </div>
                )}

                {status?.hasEnvCredentials && (
                  <div className="rounded-[6px] border border-[#1434cb]/20 bg-[#f6f9ff] px-3 py-2 text-xs text-slate-700 flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#1434cb] shrink-0 mt-0.5" />
                    <span>
                      Kredensial dikelola via environment server
                      {status.envEmailHint
                        ? ` (${status.envEmailHint})`
                        : ''}
                      .
                    </span>
                  </div>
                )}

                {isClaimMode && (
                  <div>
                    <label
                      htmlFor="platform-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nama Pemilik Platform *
                    </label>
                    <input
                      id="platform-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Danu Denny"
                      className="w-full rounded-[6px] border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#1434cb] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="platform-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Platform Super Admin *
                  </label>
                  <input
                    id="platform-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@domainplatform.id"
                    className="w-full rounded-[6px] border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#1434cb] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="platform-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kata Sandi *
                  </label>
                  <div className="relative">
                    <input
                      id="platform-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={isClaimMode ? 8 : 1}
                      autoComplete={
                        isClaimMode ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isClaimMode
                          ? 'Min. 8 karakter (huruf besar, kecil, angka)'
                          : 'Masukkan kata sandi platform'
                      }
                      className="w-full rounded-[6px] border border-slate-300 pl-3 pr-10 py-2.5 text-sm text-slate-900 focus:border-[#1434cb] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? 'Sembunyikan kata sandi'
                          : 'Tampilkan kata sandi'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isClaimMode && (
                  <div>
                    <label
                      htmlFor="platform-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Konfirmasi Kata Sandi *
                    </label>
                    <input
                      id="platform-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className="w-full rounded-[6px] border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#1434cb] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-[6px] bg-[#1434cb] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173be8] active:bg-[#0f2595] transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? isClaimMode
                      ? 'Menyimpan akun platform...'
                      : 'Memverifikasi...'
                    : isClaimMode
                      ? 'Aktifkan Akun Platform Super Admin'
                      : 'Masuk ke Console Platform'}
                </button>

                {isClaimMode && (
                  <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                    Tips produksi: Anda juga bisa menetapkan{' '}
                    <span className="font-mono text-slate-700">
                      PLATFORM_SUPERADMIN_EMAIL
                    </span>{' '}
                    dan{' '}
                    <span className="font-mono text-slate-700">
                      PLATFORM_SUPERADMIN_PASSWORD
                    </span>{' '}
                    di Settings → Secrets (selalu memprioritaskan env server).
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
