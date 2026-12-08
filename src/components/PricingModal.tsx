import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { BillingCycle } from '../types/pettycash.ts';
import {
  ANNUAL_DISCOUNT_PCT,
  SAAS_PLANS,
  TRIAL_DURATION_DAYS,
} from '../utils/subscriptionPlans.ts';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
  onStartTrial?: () => void;
  showStartTrialCta?: boolean;
}

function formatRp(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function PricingModal({
  open,
  onClose,
  onStartTrial,
  showStartTrialCta = false,
}: PricingModalProps) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
              Gratis Uji Coba {TRIAL_DURATION_DAYS} Hari · Akses Penuh Paket Pro
            </p>
            <h2
              id="pricing-modal-title"
              className="font-display text-xl font-bold tracking-tight text-slate-900"
            >
              Paket &amp; Harga Terjangkau untuk UMKM
            </h2>
            <p className="text-xs text-slate-600">
              Tanpa kartu kredit. Setelah trial berakhir, akun otomatis beralih
              ke paket Lite (Gratis) dan seluruh data Anda tetap aman.
            </p>
          </div>
          <div className="flex items-center gap-3 self-end sm:self-start">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Siklus penagihan"
            >
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  cycle === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  cycle === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tahunan · -{ANNUAL_DISCOUNT_PCT}%
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup daftar paket"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-6 py-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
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
                  className={`flex flex-col justify-between rounded-xl border p-5 ${
                    plan.recommended
                      ? 'border-emerald-600 bg-emerald-50/30 ring-1 ring-emerald-600/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {plan.name}
                      </h3>
                      {plan.recommended && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Paling Populer
                        </span>
                      )}
                    </div>
                    <p className="mt-1 min-h-[54px] text-xs leading-relaxed text-slate-600">
                      {plan.tagline}
                    </p>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <div className="flex items-baseline gap-1">
                        <span className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                          {formatRp(displayMonthly)}
                        </span>
                        <span className="text-xs text-slate-500">/bln</span>
                      </div>
                      <p className="mt-1 min-h-[16px] text-[11px] text-slate-500 tabular-nums">
                        {plan.monthlyPrice === 0
                          ? 'Gratis selamanya'
                          : cycle === 'annual'
                            ? `Ditagih ${formatRp(plan.annualTotalPrice)}/thn · Hemat ${formatRp(savings)}`
                            : `Atau ${formatRp(plan.annualMonthlyPrice)}/bln jika tahunan`}
                      </p>
                    </div>

                    <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span className="leading-snug">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {showStartTrialCta && onStartTrial && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartTrial();
                      }}
                      className={`mt-5 w-full rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        plan.recommended
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {plan.monthlyPrice === 0
                        ? 'Mulai Gratis'
                        : `Coba Gratis ${TRIAL_DURATION_DAYS} Hari`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Pembayaran fleksibel via Transfer Bank (BCA / Mandiri) atau QRIS ·
              Invoice PDF siap cetak.
            </span>
            <span>Bisa upgrade atau downgrade paket kapan saja.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
