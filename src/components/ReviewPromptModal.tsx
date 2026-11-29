import { Star, X } from 'lucide-react';
import { formatMoney } from '../data/presets';
import type { CurrencyCode } from '../types';

interface ReviewPromptModalProps {
  open: boolean;
  savedAnnualAmount: number;
  currency: CurrencyCode;
  onLater: () => void;
  onDismissForever: () => void;
}

const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.vaultkeep.app';

export function ReviewPromptModal({
  open,
  savedAnnualAmount,
  currency,
  onLater,
  onDismissForever,
}: ReviewPromptModalProps) {
  if (!open) return null;

  return (
    <div
      className="absolute inset-0 z-[65] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rate VaultKeep on Google Play"
    >
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="h-11 w-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center">
            <Star className="h-5 w-5 fill-current" />
          </div>
          <button
            type="button"
            onClick={onLater}
            aria-label="Close rating prompt"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            You just logged {formatMoney(savedAnnualAmount, currency)}/yr saved!
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            If VaultKeep helped you catch an unwanted charge, a quick Google Play rating helps others discover the app.
          </p>
        </div>

        <div className="space-y-2">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onDismissForever}
            className="w-full min-h-[44px] rounded-2xl bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#0d655e] transition-colors"
          >
            <Star className="h-4 w-4 fill-current" />
            <span>Rate VaultKeep on Google Play</span>
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onLater}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Maybe Later
            </button>
            <button
              type="button"
              onClick={onDismissForever}
              className="min-h-[40px] rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Don&apos;t Ask Again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
