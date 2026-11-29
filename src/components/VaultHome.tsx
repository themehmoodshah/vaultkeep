import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  PauseCircle,
  Pencil,
  PlayCircle,
  Receipt,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  daysUntil,
  formatMoney,
  formatShortDate,
  getAnnualEquivalent,
  getMonthlyEquivalent,
  getUserShareAmount,
  getUserShareInCurrency,
} from '../data/presets';
import type { BillingCycle, CurrencyCode, ItemType, VaultItem } from '../types';
import { MerchantAvatar } from './MerchantAvatar';

interface VaultHomeProps {
  items: VaultItem[];
  currency: CurrencyCode;
  monthlyBudget?: number;
  showBackupNudge?: boolean;
  onBackupNow?: () => void;
  onDismissBackupNudge?: () => void;
  onCancelSubscription: (id: string) => void;
  onRestoreSubscription: (id: string) => void;
  onPauseSubscription?: (id: string) => void;
  onResumeSubscription?: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onEditItem: (item: VaultItem) => void;
  onViewReceipt: (item: VaultItem) => void;
  onClearSampleData: () => void;
  onOpenAddModal: () => void;
  onOpenCalendar: () => void;
}

type FilterOption = 'all' | 'subscription' | 'warranty' | 'return';
type StatusFilter = 'all' | 'active' | 'paused' | 'archived';
type SortOption = 'default' | 'due_soon' | 'highest_cost' | 'newest' | 'name';

function getItemTargetDate(item: VaultItem): string | undefined {
  if (item.type === 'subscription') {
    if (item.isFreeTrial && item.trialEndDate) return item.trialEndDate;
    return item.nextRenewalDate;
  }
  if (item.type === 'return') return item.returnDeadline ?? item.warrantyExpiry;
  return item.warrantyExpiry ?? item.returnDeadline;
}

function formatCycleLabel(cycle: BillingCycle): string {
  if (cycle === 'weekly') return '/ week';
  if (cycle === 'monthly') return '/ month';
  if (cycle === 'quarterly') return '/ quarter';
  if (cycle === 'annual') return '/ year';
  return 'One-off';
}

export function VaultHome({
  items,
  currency,
  monthlyBudget,
  showBackupNudge = false,
  onBackupNow,
  onDismissBackupNudge,
  onCancelSubscription,
  onRestoreSubscription,
  onPauseSubscription,
  onResumeSubscription,
  onDeleteItem,
  onEditItem,
  onViewReceipt,
  onClearSampleData,
  onOpenAddModal,
  onOpenCalendar,
}: VaultHomeProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterOption>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  const hasSampleData = useMemo(() => items.some((i) => i.isSample), [items]);

  const metrics = useMemo(() => {
    let monthlyRecurring = 0;
    let annualisedSpend = 0;
    let savedThisYear = 0;

    for (const item of items) {
      if (item.type === 'subscription') {
        const monthlyEq = item.isFreeTrial ? 0 : getMonthlyEquivalent(item, currency);
        const annualEq = getAnnualEquivalent(item, currency);

        if (item.status === 'active') {
          monthlyRecurring += monthlyEq;
          annualisedSpend += annualEq;
        } else if (item.status === 'cancelled') {
          savedThisYear += item.annualSavingsLogged ?? annualEq;
        }
      }
    }

    return { monthlyRecurring, annualisedSpend, savedThisYear };
  }, [items, currency]);

  const urgentItems = useMemo(() => {
    return items
      .filter((item) => item.status === 'active')
      .map((item) => {
        const trialDays =
          item.isFreeTrial && item.trialEndDate ? daysUntil(item.trialEndDate) : null;
        const returnDays = item.returnDeadline ? daysUntil(item.returnDeadline) : null;
        const warrantyDays = item.warrantyExpiry ? daysUntil(item.warrantyExpiry) : null;
        const renewalDays = item.nextRenewalDate ? daysUntil(item.nextRenewalDate) : null;

        let urgentDays: number | null = null;
        let urgentLabel = '';

        if (trialDays !== null && trialDays >= 0 && trialDays <= 7) {
          urgentDays = trialDays;
          urgentLabel = 'Trial ends';
        } else if (returnDays !== null && returnDays >= 0 && returnDays <= 7) {
          urgentDays = returnDays;
          urgentLabel = 'Return closes';
        } else if (renewalDays !== null && renewalDays >= 0 && renewalDays <= 7) {
          urgentDays = renewalDays;
          urgentLabel = 'Renews';
        } else if (warrantyDays !== null && warrantyDays >= 0 && warrantyDays <= 7) {
          urgentDays = warrantyDays;
          urgentLabel = 'Warranty ends';
        }

        return urgentDays !== null ? { item, urgentDays, urgentLabel } : null;
      })
      .filter((entry): entry is { item: VaultItem; urgentDays: number; urgentLabel: string } => entry !== null)
      .sort((a, b) => a.urgentDays - b.urgentDays);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = items.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false;
      if (statusFilter === 'active' && item.status !== 'active') return false;
      if (statusFilter === 'paused' && item.status !== 'paused') return false;
      if (
        statusFilter === 'archived' &&
        item.status !== 'cancelled' &&
        item.status !== 'returned' &&
        item.status !== 'claimed'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.merchant.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.serialNumber?.toLowerCase().includes(q) ?? false) ||
        (item.claimInfo?.referenceNumber?.toLowerCase().includes(q) ?? false)
      );
    });

    if (sortBy === 'default') return matched;

    return [...matched].sort((a, b) => {
      if (sortBy === 'highest_cost') {
        return (
          getUserShareInCurrency(b, currency) - getUserShareInCurrency(a, currency)
        );
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'newest') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      // due_soon
      const dA = daysUntil(getItemTargetDate(a));
      const dB = daysUntil(getItemTargetDate(b));
      const rankA = a.status !== 'active' ? 99999 : dA === null || dA < 0 ? 90000 : dA;
      const rankB = b.status !== 'active' ? 99999 : dB === null || dB < 0 ? 90000 : dB;
      return rankA - rankB;
    });
  }, [items, filter, statusFilter, searchQuery, sortBy, currency]);

  const filterOptions: { key: FilterOption; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: items.length },
    {
      key: 'subscription',
      label: 'Subscriptions',
      count: items.filter((i) => i.type === 'subscription').length,
    },
    {
      key: 'warranty',
      label: 'Warranties',
      count: items.filter((i) => i.type === 'warranty').length,
    },
    {
      key: 'return',
      label: 'Returns',
      count: items.filter((i) => i.type === 'return').length,
    },
  ];

  const getDaysRemainingLabel = (item: VaultItem): { text: string; tone: 'urgent' | 'warn' | 'normal' | 'muted' } => {
    if (item.status === 'cancelled') {
      return { text: 'Cancelled · Savings logged', tone: 'muted' };
    }
    if (item.status === 'paused') {
      return { text: 'Paused · Excluded from budget', tone: 'muted' };
    }
    if (item.status === 'claimed') {
      return {
        text: item.claimInfo?.statusLabel
          ? `Claim: ${item.claimInfo.statusLabel}`
          : 'Warranty Claimed',
        tone: 'normal',
      };
    }
    if (item.status === 'returned') {
      return { text: 'Returned · Refunded', tone: 'muted' };
    }
    const targetDate = getItemTargetDate(item);
    const diff = daysUntil(targetDate);
    if (diff === null) return { text: formatShortDate(item.purchaseDate), tone: 'normal' };

    if (item.type === 'subscription') {
      if (item.isFreeTrial) {
        if (diff === 0) return { text: 'Trial ends today', tone: 'urgent' };
        if (diff < 0) return { text: 'Trial ended', tone: 'warn' };
        if (diff <= 3) return { text: `Trial ends in ${diff}d`, tone: 'urgent' };
        return { text: `Trial ends in ${diff}d`, tone: 'warn' };
      }
      if (diff === 0) return { text: 'Renews today', tone: 'urgent' };
      if (diff < 0) return { text: 'Renewal due', tone: 'warn' };
      if (diff <= 7) return { text: `Renews in ${diff}d`, tone: 'warn' };
      return { text: `Renews in ${diff}d`, tone: 'normal' };
    }

    if (item.type === 'return') {
      if (diff < 0) return { text: 'Return window closed', tone: 'muted' };
      if (diff === 0) return { text: 'Return due today', tone: 'urgent' };
      if (diff <= 2) return { text: `${diff}d left to return`, tone: 'urgent' };
      if (diff <= 7) return { text: `${diff}d left to return`, tone: 'warn' };
      return { text: `${diff}d return window`, tone: 'normal' };
    }

    if (diff < 0) return { text: 'Warranty expired', tone: 'muted' };
    if (diff <= 7) return { text: `${diff}d warranty left`, tone: 'warn' };
    if (diff > 365) {
      const years = (diff / 365).toFixed(1);
      return { text: `${years} yrs warranty left`, tone: 'normal' };
    }
    return { text: `${diff}d warranty left`, tone: 'normal' };
  };

  const getTypeLabel = (type: ItemType) => {
    if (type === 'subscription') return 'Subscription';
    if (type === 'return') return 'Returnable';
    return 'Warranty';
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top Hero Spend Card */}
      <section
        aria-label="Recurring spend overview"
        className="rounded-3xl bg-[#0F766E] text-white p-4 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-teal-100/90">
              Monthly Recurring Spend
            </p>
            <p className="text-3xl font-bold tracking-tight tabular-nums mt-0.5">
              {formatMoney(metrics.monthlyRecurring, currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-teal-100/90">Annualised Spend</p>
            <p className="text-base font-semibold tabular-nums mt-1">
              {formatMoney(metrics.annualisedSpend, currency)}
              <span className="text-xs font-normal text-teal-100/80"> / yr</span>
            </p>
          </div>
        </div>

        {monthlyBudget && monthlyBudget > 0 && (
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-teal-100/90 tabular-nums">
              <span>
                Monthly Budget: {formatMoney(metrics.monthlyRecurring, currency)} /{' '}
                {formatMoney(monthlyBudget, currency)}
              </span>
              <span className="font-semibold">
                {metrics.monthlyRecurring > monthlyBudget
                  ? `Over by ${formatMoney(metrics.monthlyRecurring - monthlyBudget, currency)}`
                  : `${Math.round((metrics.monthlyRecurring / monthlyBudget) * 100)}%`}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  metrics.monthlyRecurring > monthlyBudget
                    ? 'bg-rose-300'
                    : metrics.monthlyRecurring >= monthlyBudget * 0.85
                    ? 'bg-amber-300'
                    : 'bg-emerald-300'
                }`}
                style={{
                  width: `${Math.min(100, (metrics.monthlyRecurring / monthlyBudget) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        <div className="mt-3.5 pt-3 border-t border-white/15 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/30 px-2.5 py-1 text-xs font-semibold text-emerald-50">
            <TrendingDown className="h-3.5 w-3.5 text-emerald-200 shrink-0" />
            <span className="tabular-nums">
              Saved: {formatMoney(metrics.savedThisYear, currency)}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Calendar</span>
          </button>
        </div>
      </section>

      {/* Gentle Backup Nudge Banner */}
      {showBackupNudge && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200 leading-snug">
              You have added several new items. Back up your encrypted vault to stay safe.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onBackupNow && (
              <button
                type="button"
                onClick={onBackupNow}
                className="px-2.5 py-1.5 rounded-lg bg-amber-700 text-white text-[11px] font-semibold hover:bg-amber-800 transition-colors"
              >
                Backup
              </button>
            )}
            {onDismissBackupNudge && (
              <button
                type="button"
                onClick={onDismissBackupNudge}
                aria-label="Dismiss backup reminder"
                className="p-1 text-amber-700 dark:text-amber-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Urgent Deadlines Strip */}
      <section aria-label="Urgent deadlines within 7 days" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Urgent Deadlines (7 Days)
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {urgentItems.length} {urgentItems.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {urgentItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] px-3.5 py-3 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
            <span>No urgent renewals, returns, or warranties expiring in the next 7 days.</span>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
            {urgentItems.map(({ item, urgentDays, urgentLabel }) => {
              const isCritical = urgentDays <= 2;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewReceipt(item)}
                  className="shrink-0 w-52 text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isCritical
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}
                    >
                      {isCritical ? (
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                      ) : (
                        <Clock className="h-3 w-3 shrink-0" />
                      )}
                      <span>
                        {urgentDays === 0 ? 'Due today' : `${urgentDays}d left`}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatMoney(item.amount, currency)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-2">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {urgentLabel} · {item.merchant}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Search & Filter Controls */}
      <section aria-label="Search and filter vault items" className="space-y-2.5">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items, merchants, or serials..."
            aria-label="Search vault items"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40 focus:border-[#0F766E]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto no-scrollbar">
          {filterOptions.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`flex-1 min-h-[38px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                  active
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Status Filter & Sort Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: 'All Status' },
                { key: 'active', label: 'Active' },
                { key: 'paused', label: 'Paused' },
                { key: 'archived', label: 'Archived' },
              ] as { key: StatusFilter; label: string }[]
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                  statusFilter === s.key
                    ? 'border-[#0F766E] bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="relative shrink-0">
            <ArrowUpDown className="h-3 w-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Sort vault items"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[32px] pl-6 pr-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="default">Default</option>
              <option value="due_soon">Due Soonest</option>
              <option value="highest_cost">Highest Cost</option>
              <option value="newest">Newest</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
        </div>
      </section>

      {/* Vault Item List */}
      <section aria-label="Vault items list" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Vault Ledger ({filteredItems.length})
          </h2>
          {hasSampleData && (
            <button
              type="button"
              onClick={onClearSampleData}
              className="text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Clear Sample Data
            </button>
          )}
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {items.length === 0 ? 'Your Vault is Empty' : 'No matching items'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {items.length === 0
                ? 'Scan a store receipt with Gemini AI or pick from popular subscriptions to begin.'
                : 'Try adjusting your search query or filter category.'}
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
              >
                Add First Item
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const countdown = getDaysRemainingLabel(item);
              const isCancelled = item.status === 'cancelled';
              const isPaused = item.status === 'paused';
              const isArchivedOutcome =
                isCancelled || item.status === 'returned' || item.status === 'claimed';
              const itemCurrency = item.currency ?? currency;
              const nativeShare = getUserShareAmount(item);
              const convertedShare = getUserShareInCurrency(item, currency);
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 transition-opacity ${
                    isArchivedOutcome || isPaused ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <MerchantAvatar
                      merchant={item.merchant}
                      category={item.category}
                      accentColor={item.accentColor}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          className={`text-sm font-semibold text-slate-900 dark:text-slate-100 truncate ${
                            isCancelled ? 'line-through' : ''
                          }`}
                        >
                          {item.name}
                        </h3>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatMoney(nativeShare, itemCurrency)}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            {itemCurrency !== currency
                              ? `≈ ${formatMoney(convertedShare, currency)} `
                              : ''}
                            {formatCycleLabel(item.billingCycle)}
                            {item.splitCount && item.splitCount > 1
                              ? ` · 1/${item.splitCount}`
                              : ''}
                          </span>
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate max-w-[140px]">{item.merchant}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.isFreeTrial ? 'Free Trial' : getTypeLabel(item.type)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`tabular-nums font-medium ${
                            countdown.tone === 'urgent'
                              ? 'text-rose-600 dark:text-rose-400'
                              : countdown.tone === 'warn'
                              ? 'text-amber-600 dark:text-amber-400'
                              : countdown.tone === 'muted'
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-[#0F766E] dark:text-teal-400'
                          }`}
                        >
                          {countdown.text}
                        </span>
                        {item.claimInfo?.referenceNumber && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E] dark:text-teal-300 font-mono-num">
                            <ClipboardCheck className="h-2.5 w-2.5" />
                            {item.claimInfo.referenceNumber}
                          </span>
                        )}
                        {item.priceHistory &&
                          item.priceHistory.length > 0 &&
                          item.amount >
                            item.priceHistory[item.priceHistory.length - 1].amount + 0.009 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                              <TrendingUp className="h-2.5 w-2.5" />
                              +
                              {formatMoney(
                                item.amount -
                                  item.priceHistory[item.priceHistory.length - 1].amount,
                                itemCurrency
                              )}
                            </span>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Quick-action buttons */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.type === 'subscription' && item.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCancelSubscription(item.id)}
                            className="min-h-[36px] px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
                          >
                            Cancel &amp; Save
                          </button>
                          {onPauseSubscription && (
                            <button
                              type="button"
                              onClick={() => onPauseSubscription(item.id)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                            >
                              <PauseCircle className="h-3 w-3" />
                              <span>Pause</span>
                            </button>
                          )}
                        </>
                      )}
                      {item.type === 'subscription' && isPaused && onResumeSubscription && (
                        <button
                          type="button"
                          onClick={() => onResumeSubscription(item.id)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-300 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap"
                        >
                          <PlayCircle className="h-3 w-3" />
                          <span>Resume</span>
                        </button>
                      )}
                      {item.type === 'subscription' && isCancelled && (
                        <button
                          type="button"
                          onClick={() => onRestoreSubscription(item.id)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restore Plan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewReceipt(item)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <Receipt className="h-3 w-3" />
                        <span>
                          {item.attachments && item.attachments.length > 1
                            ? `Receipt (${item.attachments.length})`
                            : item.cancelGuide || item.cancelUrl
                            ? 'Details & Cancel'
                            : item.type === 'warranty' || item.type === 'return'
                            ? 'Receipt & Claim'
                            : 'View Receipt'}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        aria-label={`Edit ${item.name}`}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg text-slate-400 hover:text-[#0F766E] dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 inline-flex items-center justify-center transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
