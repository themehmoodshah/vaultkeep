import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  FileText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  advanceDateByCycle,
  formatMoney,
  formatShortDate,
  getAmountInCurrency,
  getAnnualEquivalent,
  getMonthlyEquivalent,
  getUserShareInCurrency,
  todayISO,
} from '../data/presets';
import type { CurrencyCode, VaultCategory, VaultItem } from '../types';
import { MonthlyBudgetProgress } from './MonthlyBudgetProgress';

interface InsightsTabProps {
  items: VaultItem[];
  currency: CurrencyCode;
  monthlyBudget?: number;
  onOpenDossier: () => void;
  onViewReceipt: (item: VaultItem) => void;
  onConfigureBudget?: () => void;
}

const CHART_PALETTE = [
  '#0F766E',
  '#0284C7',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#059669',
  '#334155',
];

interface CategoryDatum {
  category: VaultCategory;
  amount: number;
  monthlyAmount: number;
  annualAmount: number;
  percent: number;
  color: string;
  count: number;
}

interface ForecastMonthDatum {
  monthKey: string;
  label: string;
  amount: number;
  renewals: number;
}

export function InsightsTab({
  items,
  currency,
  monthlyBudget,
  onOpenDossier,
  onViewReceipt,
  onConfigureBudget,
}: InsightsTabProps) {
  const [chartMode, setChartMode] = useState<'subscriptions' | 'assets'>('subscriptions');
  const [recurringCadence, setRecurringCadence] = useState<'monthly' | 'annual'>('monthly');
  const [activeCategory, setActiveCategory] = useState<VaultCategory | null>(null);

  const activeInsuredItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.status === 'active' &&
          (item.type === 'warranty' || item.type === 'return' || Boolean(item.warrantyExpiry))
      ),
    [items]
  );

  const totalInsuredAssetValue = useMemo(
    () =>
      activeInsuredItems.reduce(
        (sum, item) => sum + getAmountInCurrency(item, currency),
        0
      ),
    [activeInsuredItems, currency]
  );

  const activePaidSubscriptions = useMemo(
    () =>
      items.filter(
        (i) => i.status === 'active' && i.type === 'subscription' && !i.isFreeTrial
      ),
    [items]
  );

  const monthlySubscriptionSpend = useMemo(
    () =>
      activePaidSubscriptions.reduce(
        (sum, i) => sum + getMonthlyEquivalent(i, currency),
        0
      ),
    [activePaidSubscriptions, currency]
  );

  const annualSubscriptionSpend = useMemo(
    () =>
      activePaidSubscriptions.reduce(
        (sum, i) => sum + getAnnualEquivalent(i, currency),
        0
      ),
    [activePaidSubscriptions, currency]
  );

  const forecastMonths = useMemo<ForecastMonthDatum[]>(() => {
    const now = new Date();
    const months: ForecastMonthDatum[] = [];
    const monthIndex = new Map<string, ForecastMonthDatum>();

    for (let i = 0; i < 12; i += 1) {
      const dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const datum: ForecastMonthDatum = {
        monthKey: key,
        label: dt.toLocaleDateString('en-GB', { month: 'short' }),
        amount: 0,
        renewals: 0,
      };
      months.push(datum);
      monthIndex.set(key, datum);
    }

    const startKey = months[0].monthKey;
    const endKey = months[months.length - 1].monthKey;
    const today = todayISO();

    for (const item of activePaidSubscriptions) {
      if (item.billingCycle === 'one-off') continue;
      let cursor = item.nextRenewalDate || item.purchaseDate || today;
      const chargeAmount = getUserShareInCurrency(item, currency);
      if (chargeAmount <= 0) continue;

      let guard = 0;
      while (cursor.slice(0, 7) < startKey && guard < 120) {
        cursor = advanceDateByCycle(cursor, item.billingCycle);
        guard += 1;
      }

      while (cursor.slice(0, 7) <= endKey && guard < 240) {
        const bucket = monthIndex.get(cursor.slice(0, 7));
        if (bucket) {
          bucket.amount += chargeAmount;
          bucket.renewals += 1;
        }
        cursor = advanceDateByCycle(cursor, item.billingCycle);
        guard += 1;
      }
    }

    return months.map((m) => ({ ...m, amount: Number(m.amount.toFixed(2)) }));
  }, [activePaidSubscriptions, currency]);

  const peakForecastMonth = useMemo(() => {
    return forecastMonths.reduce<ForecastMonthDatum | null>((peak, curr) => {
      if (!peak || curr.amount > peak.amount) return curr;
      return peak;
    }, null);
  }, [forecastMonths]);

  const overlapGroups = useMemo(() => {
    const byCategory = new Map<string, VaultItem[]>();
    for (const sub of activePaidSubscriptions) {
      const list = byCategory.get(sub.category) ?? [];
      list.push(sub);
      byCategory.set(sub.category, list);
    }
    return Array.from(byCategory.entries())
      .filter(([, list]) => list.length >= 2)
      .map(([category, list]) => {
        const sorted = [...list].sort(
          (a, b) => getMonthlyEquivalent(b, currency) - getMonthlyEquivalent(a, currency)
        );
        const totalMonthly = sorted.reduce(
          (s, i) => s + getMonthlyEquivalent(i, currency),
          0
        );
        const potentialMonthlySaving = totalMonthly - getMonthlyEquivalent(sorted[0], currency);
        return {
          category,
          items: sorted,
          totalMonthly,
          potentialAnnualSaving: potentialMonthlySaving * 12,
        };
      })
      .sort((a, b) => b.potentialAnnualSaving - a.potentialAnnualSaving);
  }, [activePaidSubscriptions, currency]);

  const priceHikeItems = useMemo(() => {
    return activePaidSubscriptions.filter(
      (item) =>
        item.priceHistory &&
        item.priceHistory.length > 0 &&
        item.amount > item.priceHistory[item.priceHistory.length - 1].amount + 0.009
    );
  }, [activePaidSubscriptions]);

  const breakdown = useMemo(() => {
    const map = new Map<
      VaultCategory,
      { monthly: number; annual: number; asset: number; count: number }
    >();

    for (const item of items) {
      if (item.status !== 'active') continue;
      if (chartMode === 'subscriptions') {
        if (item.type !== 'subscription' || item.isFreeTrial) continue;
        const curr = map.get(item.category) ?? { monthly: 0, annual: 0, asset: 0, count: 0 };
        curr.monthly += getMonthlyEquivalent(item, currency);
        curr.annual += getAnnualEquivalent(item, currency);
        curr.count += 1;
        map.set(item.category, curr);
      } else {
        if (item.type === 'subscription') continue;
        const curr = map.get(item.category) ?? { monthly: 0, annual: 0, asset: 0, count: 0 };
        curr.asset += getAmountInCurrency(item, currency);
        curr.count += 1;
        map.set(item.category, curr);
      }
    }

    const total = Array.from(map.values()).reduce((sum, v) => {
      if (chartMode === 'subscriptions') {
        return sum + (recurringCadence === 'monthly' ? v.monthly : v.annual);
      }
      return sum + v.asset;
    }, 0);

    const entries: CategoryDatum[] = Array.from(map.entries())
      .map(([category, vals], idx) => {
        const amount =
          chartMode === 'subscriptions'
            ? recurringCadence === 'monthly'
              ? vals.monthly
              : vals.annual
            : vals.asset;
        return {
          category,
          amount,
          monthlyAmount: vals.monthly,
          annualAmount: vals.annual,
          percent: total > 0 ? (amount / total) * 100 : 0,
          color: CHART_PALETTE[idx % CHART_PALETTE.length],
          count: vals.count,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { total, entries };
  }, [items, chartMode, recurringCadence, currency]);

  const highlightedEntry = useMemo(
    () => breakdown.entries.find((e) => e.category === activeCategory) ?? null,
    [breakdown.entries, activeCategory]
  );

  const effectiveActiveCategory = highlightedEntry ? activeCategory : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Monthly Subscription Budget Progress */}
      <MonthlyBudgetProgress
        monthlySpend={monthlySubscriptionSpend}
        monthlyBudget={monthlyBudget}
        currency={currency}
        activePlanCount={activePaidSubscriptions.length}
        onConfigureBudget={onConfigureBudget}
      />

      {/* Total Insured Asset Value Card */}
      <section
        aria-label="Total insured asset value"
        className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 shadow-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Insured Asset Value
            </p>
            <p className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {formatMoney(totalInsuredAssetValue, currency)}
            </p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span className="tabular-nums">
            {activeInsuredItems.length} protected items
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {activeInsuredItems.filter((i) => Boolean(i.receiptImage)).length} receipts stored
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenDossier}
          className="mt-3.5 w-full min-h-[44px] px-4 rounded-2xl bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#0d655e] transition-colors"
        >
          <FileText className="h-4 w-4" />
          <span>Export Insurance &amp; Warranty Dossier</span>
        </button>
      </section>

      {/* Recurring Expense & Category Breakdown Chart (Recharts) */}
      <section
        aria-label="Recurring expense breakdown by category"
        className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {chartMode === 'subscriptions'
                ? 'Recurring Expense Breakdown'
                : 'Insured Assets Breakdown'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {chartMode === 'subscriptions'
                ? `${formatMoney(monthlySubscriptionSpend, currency)}/mo · ${formatMoney(
                    annualSubscriptionSpend,
                    currency
                  )}/yr`
                : `${formatMoney(totalInsuredAssetValue, currency)} documented value`}
            </p>
          </div>

          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => {
                setChartMode('subscriptions');
                setActiveCategory(null);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                chartMode === 'subscriptions'
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Recurring
            </button>
            <button
              type="button"
              onClick={() => {
                setChartMode('assets');
                setActiveCategory(null);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                chartMode === 'assets'
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Assets
            </button>
          </div>
        </div>

        {chartMode === 'subscriptions' && breakdown.entries.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Distribution by category
            </span>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setRecurringCadence('monthly')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  recurringCadence === 'monthly'
                    ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-teal-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setRecurringCadence('annual')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  recurringCadence === 'annual'
                    ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-teal-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Annual
              </button>
            </div>
          </div>
        )}

        {breakdown.entries.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <Wallet className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No active {chartMode === 'subscriptions' ? 'recurring plans' : 'warranted assets'} to chart yet.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Recharts Donut Chart */}
            <div className="relative h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={breakdown.entries}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                    onClick={(entry) => {
                      const clickedCat = (entry as { category?: VaultCategory })?.category;
                      if (!clickedCat) return;
                      setActiveCategory((prev) => (prev === clickedCat ? null : clickedCat));
                    }}
                  >
                    {breakdown.entries.map((entry) => {
                      const dimmed =
                        effectiveActiveCategory !== null &&
                        effectiveActiveCategory !== entry.category;
                      return (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={dimmed ? 0.3 : 1}
                          className="cursor-pointer outline-none"
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const datum = payload[0]?.payload as CategoryDatum | undefined;
                      if (!datum) return null;
                      return (
                        <div className="rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-3 py-2 text-xs shadow-lg border border-white/10">
                          <p className="font-semibold flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: datum.color }}
                            />
                            <span>{datum.category}</span>
                          </p>
                          <p className="mt-1 tabular-nums font-bold">
                            {formatMoney(datum.amount, currency)}
                            {chartMode === 'subscriptions'
                              ? recurringCadence === 'monthly'
                                ? ' / mo'
                                : ' / yr'
                              : ''}
                            <span className="font-normal text-slate-300">
                              {' '}
                              ({datum.percent.toFixed(0)}%)
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-300 tabular-nums mt-0.5">
                            {datum.count} {datum.count === 1 ? 'item' : 'items'}
                          </p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              {/* Center Summary inside Donut */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate max-w-[92px]">
                  {highlightedEntry ? highlightedEntry.category : 'Total'}
                </span>
                <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums truncate max-w-[100px]">
                  {formatMoney(
                    highlightedEntry ? highlightedEntry.amount : breakdown.total,
                    currency
                  )}
                </span>
                {chartMode === 'subscriptions' && (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    {recurringCadence === 'monthly' ? 'per month' : 'per year'}
                  </span>
                )}
              </div>
            </div>

            {/* Category Distribution Legend & Progress Bars */}
            <div className="space-y-2.5">
              {breakdown.entries.map((entry) => {
                const isSelected = activeCategory === entry.category;
                return (
                  <button
                    key={entry.category}
                    type="button"
                    onClick={() =>
                      setActiveCategory((prev) =>
                        prev === entry.category ? null : entry.category
                      )
                    }
                    className={`w-full text-left rounded-xl p-2 -mx-2 px-2 transition-colors space-y-1 ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="truncate">{entry.category}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                          ({entry.count})
                        </span>
                      </span>
                      <span className="text-slate-900 dark:text-white font-semibold tabular-nums shrink-0">
                        {formatMoney(entry.amount, currency)}
                        <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          · {entry.percent.toFixed(0)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, entry.percent)}%`,
                          backgroundColor: entry.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 12-Month Renewal Cashflow Forecast */}
      {activePaidSubscriptions.length > 0 && (
        <section
          aria-label="12 month renewal cashflow forecast"
          className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CalendarRange className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
                <span>12-Month Renewal Forecast</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Projected billing spikes across the next 12 months
              </p>
            </div>
            {peakForecastMonth && peakForecastMonth.amount > 0 && (
              <span className="shrink-0 rounded-lg bg-teal-50 dark:bg-teal-950/60 px-2 py-1 text-[10px] font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums">
                Peak: {peakForecastMonth.label} ({formatMoney(peakForecastMonth.amount, currency)})
              </span>
            )}
          </div>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={forecastMonths} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.5} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 118, 110, 0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const datum = payload[0]?.payload as ForecastMonthDatum | undefined;
                    if (!datum) return null;
                    return (
                      <div className="rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-3 py-2 text-xs shadow-lg border border-white/10">
                        <p className="font-semibold">{datum.monthKey}</p>
                        <p className="font-bold tabular-nums mt-0.5">
                          {formatMoney(datum.amount, currency)}
                        </p>
                        <p className="text-[10px] text-slate-300 tabular-nums">
                          {datum.renewals} scheduled charge{datum.renewals === 1 ? '' : 's'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {forecastMonths.map((entry) => {
                    const isPeak =
                      peakForecastMonth &&
                      entry.monthKey === peakForecastMonth.monthKey &&
                      entry.amount > 0;
                    return (
                      <Cell
                        key={entry.monthKey}
                        fill={isPeak ? '#D97706' : '#0F766E'}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Overlap & Waste Savings Opportunities */}
      {(overlapGroups.length > 0 || priceHikeItems.length > 0) && (
        <section
          aria-label="Overlap and savings opportunities"
          className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Savings Opportunities</span>
            </h2>
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {overlapGroups.length + priceHikeItems.length} flagged
            </span>
          </div>

          <div className="space-y-2.5">
            {overlapGroups.map((group) => (
              <div
                key={group.category}
                className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {group.items.length} overlapping {group.category} plans
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Consolidating could save up to{' '}
                        <span className="font-bold text-amber-800 dark:text-amber-300">
                          {formatMoney(group.potentialAnnualSaving, currency)}/yr
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {group.items.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onViewReceipt(sub)}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-2 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-[#0F766E] transition-colors"
                    >
                      {sub.name} ({formatMoney(getMonthlyEquivalent(sub, currency), currency)}/mo)
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {priceHikeItems.map((item) => {
              const prev = item.priceHistory![item.priceHistory!.length - 1].amount;
              const diff = item.amount - prev;
              const itemCurr = item.currency ?? currency;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewReceipt(item)}
                  className="w-full text-left rounded-2xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900 p-3 flex items-center justify-between gap-2 hover:border-rose-300 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <TrendingUp className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Price hike detected: {item.name}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Up +{formatMoney(diff, itemCurr)} from {formatMoney(prev, itemCurr)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 shrink-0">
                    Review
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Warranties & Serials Preview */}
      <section
        aria-label="Active insured assets"
        className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Insured Assets Registry
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {activeInsuredItems.length} items
          </span>
        </div>

        {activeInsuredItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scan a receipt or add a warranty item to build your insurance registry.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {activeInsuredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewReceipt(item)}
                className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    <span className="font-mono-num">
                      {item.serialNumber ? `SN: ${item.serialNumber}` : 'No serial'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      Exp {formatShortDate(item.warrantyExpiry || item.returnDeadline)}
                    </span>
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {formatMoney(item.amount, item.currency ?? currency)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
