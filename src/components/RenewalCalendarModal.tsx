import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  formatMoney,
  getUserShareAmount,
  todayISO,
} from '../data/presets';
import type { CurrencyCode, VaultItem } from '../types';

interface RenewalCalendarModalProps {
  open: boolean;
  items: VaultItem[];
  currency: CurrencyCode;
  onClose: () => void;
  onSelectItem: (item: VaultItem) => void;
}

interface CalendarEvent {
  date: string;
  item: VaultItem;
  kind: 'renewal' | 'trial' | 'return' | 'warranty';
  label: string;
}

function toISODate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function RenewalCalendarModal({
  open,
  items,
  currency,
  onClose,
  onSelectItem,
}: RenewalCalendarModalProps) {
  const today = todayISO();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const monthKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();

    const pushEvent = (ev: CalendarEvent) => {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    };

    for (const item of items) {
      if (item.status !== 'active') continue;

      if (item.type === 'subscription') {
        if (item.isFreeTrial && item.trialEndDate) {
          pushEvent({
            date: item.trialEndDate,
            item,
            kind: 'trial',
            label: 'Trial ends',
          });
        } else if (item.nextRenewalDate) {
          pushEvent({
            date: item.nextRenewalDate,
            item,
            kind: 'renewal',
            label: 'Renews',
          });
        }
      }

      if (item.returnDeadline) {
        pushEvent({
          date: item.returnDeadline,
          item,
          kind: 'return',
          label: 'Return closes',
        });
      }

      if (item.warrantyExpiry) {
        pushEvent({
          date: item.warrantyExpiry,
          item,
          kind: 'warranty',
          label: 'Warranty expires',
        });
      }
    }

    return map;
  }, [items]);

  const monthStats = useMemo(() => {
    let billsDueTotal = 0;
    let eventCount = 0;

    for (const [date, events] of eventsByDate.entries()) {
      if (!date.startsWith(monthKey)) continue;
      eventCount += events.length;
      for (const ev of events) {
        if (ev.kind === 'renewal') {
          billsDueTotal += getUserShareAmount(ev.item);
        }
      }
    }

    return { billsDueTotal, eventCount };
  }, [eventsByDate, monthKey]);

  if (!open) return null;

  const firstDayOfMonth = new Date(cursor.year, cursor.month, 1);
  // Monday-first grid (0 = Mon, 6 = Sun)
  const leadingEmpty = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();

  const monthLabel = firstDayOfMonth.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const stepMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  return (
    <div
      className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Monthly renewal calendar"
    >
      <div className="w-full max-h-[92%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Bill &amp; Deadline Calendar
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {formatMoney(monthStats.billsDueTotal, currency)} due in {monthLabel.split(' ')[0]} · {monthStats.eventCount} {monthStats.eventCount === 1 ? 'event' : 'events'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Month Switcher */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCursor({ year: now.getFullYear(), month: now.getMonth() });
                  setSelectedDate(today);
                }}
                className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
              >
                Today
              </button>
            </div>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Day Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400 uppercase">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingEmpty }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-11" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = toISODate(cursor.year, cursor.month, day);
              const events = eventsByDate.get(iso) ?? [];
              const isSelected = iso === selectedDate;
              const isToday = iso === today;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold tabular-nums transition-colors border ${
                    isSelected
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : isToday
                      ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 border-teal-200 dark:border-teal-800'
                      : 'bg-slate-50/70 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <span>{day}</span>
                  {events.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      {events.slice(0, 3).map((ev, dotIdx) => (
                        <span
                          key={`${ev.item.id}-${dotIdx}`}
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected
                              ? 'bg-white'
                              : ev.kind === 'trial'
                              ? 'bg-amber-500'
                              : ev.kind === 'return'
                              ? 'bg-rose-500'
                              : ev.kind === 'warranty'
                              ? 'bg-sky-500'
                              : 'bg-[#0F766E]'
                          }`}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
              Renewal
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Trial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Return
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              Warranty
            </span>
          </div>

          {/* Selected Day Agenda */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {selectedDate === today ? `Today (${selectedDate})` : selectedDate}
            </p>
            {selectedEvents.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No renewals, trials, or coverage deadlines on this date.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedEvents.map((ev, i) => (
                  <button
                    key={`${ev.item.id}-${ev.kind}-${i}`}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectItem(ev.item);
                    }}
                    className="w-full rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-[#0F766E]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {ev.item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {ev.label} · {ev.item.merchant}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatMoney(getUserShareAmount(ev.item), currency)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
