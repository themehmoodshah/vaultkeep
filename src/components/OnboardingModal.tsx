import { useState } from 'react';
import {
  BellRing,
  Calendar,
  Camera,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

const SLIDES = [
  {
    icon: ShieldCheck,
    title: 'Your Offline Receipt & Warranty Vault',
    body: 'Track every subscription, free trial, return window, and product warranty completely offline. Receipts and serial numbers stay private on your device.',
  },
  {
    icon: Camera,
    title: 'Scan Receipts & Box Barcodes',
    body: 'Snap receipts with on-device OCR or AI Smart Scan, attach multiple photos or PDF invoices, and scan product barcodes straight into your vault.',
  },
  {
    icon: BellRing,
    title: 'Stop Paying for Forgotten Plans',
    body: 'Get automatic local push alerts before trials renew or return windows close, check your monthly bill calendar, and export Insurance Dossiers anytime.',
  },
];

export function OnboardingModal({ open, onComplete }: OnboardingModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div
      className="absolute inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to VaultKeep"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E] dark:text-teal-400">
            <Calendar className="h-3.5 w-3.5" />
            <span>Step {step + 1} of {SLIDES.length}</span>
          </span>
          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-1 py-0.5"
          >
            Skip
          </button>
        </div>

        <div className="py-2 text-center space-y-3">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shadow-md shadow-teal-900/20">
            <Icon className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
            {current.title}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {current.body}
          </p>
        </div>

        <div className="flex items-center justify-center gap-1.5">
          {SLIDES.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === step
                  ? 'w-6 bg-[#0F766E]'
                  : 'w-1.5 bg-slate-200 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isLast) {
              setStep(0);
              onComplete();
            } else {
              setStep((s) => s + 1);
            }
          }}
          className="w-full min-h-[46px] rounded-2xl bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#0d655e] transition-colors"
        >
          <span>{isLast ? 'Open My Vault' : 'Continue'}</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
