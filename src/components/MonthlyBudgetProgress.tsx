import { AlertTriangle, CheckCircle2, Settings2, Wallet } from 'lucide-react';
import { formatMoney } from '../data/presets';
import type { CurrencyCode } from '../types';

interface MonthlyBudgetProgressProps {
  monthlySpend: number;
  monthlyBudget?: number;
  currency: CurrencyCode;
  activePlanCount: number;
  onConfigureBudget?: () => void;
}

export function MonthlyBudgetProgress({
  monthlySpend,
  monthlyBudget,
  currency,
  activePlanCount,
  onConfigureBudget,
}: MonthlyBudgetProgressProps) {
  const hasBudget = Boolean(monthlyBudget && monthlyBudget > 0);
  const budgetValue = hasBudget ? monthlyBudget! : 0;
  const rawPct = hasBudget ? (monthlySpend / budgetValue) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, rawPct));
  const isOver = hasBudget && monthlySpend > budgetValue;
  const isNear = hasBudget && !isOver && rawPct >= 85;
  const diff = hasBudget ? Math.abs(budgetValue - monthlySpend) : 0;

  return (
    <section
      aria-label="Monthly subscription budget progress"
      className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
              isOver
                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                : isNear
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                : 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400'
            }`}
          >
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Monthly Subscription Budget
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activePlanCount} active {activePlanCount === 1 ? 'subscription' : 'subscriptions'}
            </p>
          </div>
        </div>

        {hasBudget ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
              isOver
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                : isNear
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
            }`}
          >
            {isOver ? (
              <AlertTriangle className="h-3 w-3 shrink-0" />
            ) : (
              <CheckCircle2 className="h-3 w-3 shrink-0" />
            )}
            <span>{isOver ? 'Over Budget' : isNear ? 'Near Limit' : 'On Track'}</span>
          </span>
        ) : (
          onConfigureBudget && (
            <button
              type="button"
              onClick={onConfigureBudget}
              className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-[#0F766E] transition-colors shrink-0"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>Set Budget</span>
            </button>
          )
        )}
      </div>

      {hasBudget ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <div>
              <span className="text-xl font-bold text-slate-900 dark:text-white">
                {formatMoney(monthlySpend, currency)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                / {formatMoney(budgetValue, currency)}
              </span>
            </div>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {Math.round(rawPct)}% used
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Current month spending against monthly budget"
            aria-valuemin={0}
            aria-valuemax={budgetValue}
            aria-valuenow={Number(monthlySpend.toFixed(2))}
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOver
                  ? 'bg-rose-500'
                  : isNear
                  ? 'bg-amber-500'
                  : 'bg-[#0F766E]'
              }`}
              style={{ width: `${clampedPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span
              className={
                isOver
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {isOver
                ? `Over monthly limit by ${formatMoney(diff, currency)}`
                : `${formatMoney(diff, currency)} remaining this month`}
            </span>
            {onConfigureBudget && (
              <button
                type="button"
                onClick={onConfigureBudget}
                className="font-semibold text-[#0F766E] dark:text-teal-400 hover:underline shrink-0"
              >
                Adjust
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-bold text-slate-900 dark:text-white">
              {formatMoney(monthlySpend, currency)}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {' '}
                / month
              </span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              No cap set
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-0 rounded-full bg-[#0F766E]" />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Set a monthly budget in Settings to track subscription spending limits here.
          </p>
        </div>
      )}
    </section>
  );
}
