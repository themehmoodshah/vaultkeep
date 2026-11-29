import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  Loader2,
  RotateCcw,
  Shield,
  X,
} from 'lucide-react';
import { PRO_PLANS } from '../data/presets';
import {
  fetchPlayOfferings,
  isLivePlayBillingConfigured,
  purchasePlayPlan,
  restorePlayPurchases,
  type BillingOfferingPrice,
  type PaidProTier,
} from '../services/billing';
import type { ProTier } from '../types';

interface ProPreviewModalProps {
  open: boolean;
  currentTier: ProTier;
  limitReason?: string | null;
  onClose: () => void;
  onSelectTier: (tier: ProTier) => void;
}

const COMPARISON_ROWS = [
  { label: 'Tracked subscriptions & warranties', free: 'Up to 15 items', pro: 'Unlimited' },
  { label: 'AI Smart Receipt Scans', free: '5 / month', pro: 'Unlimited scans' },
  { label: 'Insurance & Warranty Dossier', free: 'Standard ledger', pro: 'Full photo dossier' },
  { label: 'Offline PIN & Biometric Lock', free: 'Not included', pro: 'PIN + Fingerprint/Face' },
  { label: 'Encrypted .vkeep & CSV Export', free: 'JSON & .ics only', pro: 'AES-256 + CSV + Share' },
];

export function ProPreviewModal({
  open,
  currentTier,
  limitReason = null,
  onClose,
  onSelectTier,
}: ProPreviewModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PaidProTier>(
    currentTier === 'free' ? 'annual' : currentTier
  );
  const [prices, setPrices] = useState<Record<PaidProTier, BillingOfferingPrice>>({
    monthly: {
      tier: 'monthly',
      priceString: PRO_PLANS[0].fallbackPrice,
      packageAvailable: false,
    },
    annual: {
      tier: 'annual',
      priceString: PRO_PLANS[1].fallbackPrice,
      packageAvailable: false,
    },
    lifetime: {
      tier: 'lifetime',
      priceString: PRO_PLANS[2].fallbackPrice,
      packageAvailable: false,
    },
  });
  const [processing, setProcessing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [billingMessage, setBillingMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const liveBilling = isLivePlayBillingConfigured();

  useEffect(() => {
    if (!open) return;
    setBillingMessage(null);
    if (currentTier !== 'free') {
      setSelectedPlan(currentTier);
    }
    void fetchPlayOfferings().then(setPrices);
  }, [open, currentTier]);

  if (!open) return null;

  const activePlan = PRO_PLANS.find((p) => p.id === selectedPlan) ?? PRO_PLANS[1];
  const activePrice = prices[selectedPlan]?.priceString ?? activePlan.fallbackPrice;

  const handleCheckout = async () => {
    setProcessing(true);
    setBillingMessage(null);
    try {
      const result = await purchasePlayPlan(selectedPlan);
      if (result.status === 'purchased' || result.status === 'preview') {
        onSelectTier(result.activeTier ?? selectedPlan);
        onClose();
        return;
      }
      if (result.status === 'error') {
        setBillingMessage({
          type: 'err',
          text: result.message || 'Purchase could not be completed.',
        });
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    setBillingMessage(null);
    try {
      const result = await restorePlayPurchases();
      if (result.status === 'restored' && result.activeTier) {
        onSelectTier(result.activeTier);
        setBillingMessage({
          type: 'ok',
          text: 'Your VaultKeep Pro purchase has been restored.',
        });
      } else {
        setBillingMessage({
          type: result.status === 'error' ? 'err' : 'ok',
          text: result.message || 'No active purchases found.',
        });
      }
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="VaultKeep Pro plan comparison"
    >
      <div className="w-full max-h-[92%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center">
              <Crown className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                VaultKeep Pro
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {liveBilling
                  ? 'Secure Google Play Billing'
                  : 'Monthly, Annual & Lifetime Plans'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close Pro modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {limitReason && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <Crown className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{limitReason}</span>
            </div>
          )}

          {/* Monthly / Annual / Lifetime Selector */}
          <div className="grid grid-cols-3 gap-2">
            {PRO_PLANS.map((plan) => {
              const selected = selectedPlan === plan.id;
              const displayPrice =
                prices[plan.id]?.priceString ?? plan.fallbackPrice;

              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`relative text-left rounded-2xl p-3 border transition-all flex flex-col justify-between ${
                    selected
                      ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-[#0F766E]'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {plan.name}
                      </span>
                    </div>
                    {plan.badge && (
                      <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#0F766E]/15 dark:bg-teal-500/20 text-[10px] font-bold text-[#0F766E] dark:text-teal-300">
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <div className="mt-2">
                    <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums block">
                      {displayPrice}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      {plan.cadenceLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            Selected: <strong className="text-slate-900 dark:text-slate-200">{activePlan.name}</strong> ({activePrice} {activePlan.cadenceLabel}) · {activePlan.sublabel}
          </p>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="grid grid-cols-[1.3fr_0.85fr_0.85fr] bg-slate-50 dark:bg-slate-900/80 px-3 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <span>Feature</span>
              <span>Free</span>
              <span className="text-[#0F766E] dark:text-teal-400">Pro</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1.3fr_0.85fr_0.85fr] items-center px-3 py-2.5 text-xs gap-2"
                >
                  <span className="text-slate-700 dark:text-slate-200 font-medium leading-snug">
                    {row.label}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    {row.free}
                  </span>
                  <span className="text-slate-900 dark:text-white font-semibold text-[11px] flex items-center gap-1">
                    <Check className="h-3 w-3 text-[#0F766E] dark:text-teal-400 shrink-0" />
                    <span>{row.pro}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {billingMessage && (
            <div
              role="status"
              className={`rounded-xl px-3 py-2.5 text-xs flex items-start gap-2 ${
                billingMessage.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              {billingMessage.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{billingMessage.text}</span>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-400">
            <Shield className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" />
            <span>
              {liveBilling
                ? `Connected to Google Play Billing (${activePlan.productId}). Cancel or manage subscriptions anytime in Google Play.`
                : `Play Billing SDK is wired for ${activePlan.productId}. Add VITE_REVENUECAT_ANDROID_KEY before building for Google Play; test Pro locally right now using preview activation below.`}
            </span>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2">
            {currentTier !== 'free' && !liveBilling && (
              <button
                type="button"
                onClick={() => {
                  onSelectTier('free');
                  onClose();
                }}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Free
              </button>
            )}
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleCheckout()}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {processing && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {liveBilling
                  ? `Subscribe / Buy ${activePlan.name} (${activePrice} ${activePlan.cadenceLabel})`
                  : `Activate ${activePlan.name} Preview (${activePrice} ${activePlan.cadenceLabel})`}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={restoring}
            onClick={() => void handleRestore()}
            className="w-full min-h-[36px] rounded-xl text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center gap-1.5 transition-colors"
          >
            {restoring ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            <span>Restore Google Play Purchases</span>
          </button>
        </div>
      </div>
    </div>
  );
}
