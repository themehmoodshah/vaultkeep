import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  FileSpreadsheet,
  FileUp,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FREE_ITEM_LIMIT,
  formatMoney,
  getAvailableCategories,
  todayISO,
} from '../data/presets';
import type {
  BillingCycle,
  VaultCategory,
  VaultItem,
  VaultSettings,
} from '../types';
import {
  buildSampleBankCsv,
  parseBankCsv,
  type DetectedCsvSubscription,
} from '../utils/csvImport';
import { MerchantAvatar } from './MerchantAvatar';

interface CsvImportModalProps {
  open: boolean;
  items: VaultItem[];
  settings: VaultSettings;
  userItemCount: number;
  onClose: () => void;
  onImportSubscriptions: (newItems: VaultItem[]) => void;
  onUpgradeRequired: (reason: string) => void;
}

export function CsvImportModal({
  open,
  items,
  settings,
  userItemCount,
  onClose,
  onImportSubscriptions,
  onUpgradeRequired,
}: CsvImportModalProps) {
  const [detected, setDetected] = useState<DetectedCsvSubscription[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [hasParsed, setHasParsed] = useState(false);

  if (!open) return null;

  const availableCategories = getAvailableCategories(settings.categories, items);

  const runCsvParse = (text: string) => {
    setError(null);
    const parsed = parseBankCsv(text, settings.currency, items);
    setHasParsed(true);
    setDetected(parsed);
    if (parsed.length === 0) {
      setError(
        'No recurring charges detected. Ensure the CSV has Date, Description/Merchant, and Amount columns.'
      );
      setSelectedKeys(new Set());
      return;
    }
    setSelectedKeys(
      new Set(parsed.filter((d) => !d.alreadyInVault).map((d) => d.key))
    );
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runCsvParse(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const updateRowField = (
    key: string,
    patch: Partial<Pick<DetectedCsvSubscription, 'billingCycle' | 'category'>>
  ) => {
    setDetected((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const selectedRows = detected.filter((d) => selectedKeys.has(d.key));

  const handleImport = () => {
    if (selectedRows.length === 0) return;

    if (
      settings.proTier === 'free' &&
      userItemCount + selectedRows.length > FREE_ITEM_LIMIT
    ) {
      onClose();
      onUpgradeRequired(
        `Importing ${selectedRows.length} items would exceed the Free limit of ${FREE_ITEM_LIMIT} items. Upgrade to VaultKeep Pro for unlimited items.`
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const newItems: VaultItem[] = selectedRows.map((row, idx) => ({
      id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name: row.name,
      merchant: row.merchant,
      amount: row.amount,
      currency: row.currency !== settings.currency ? row.currency : undefined,
      type: 'subscription',
      billingCycle: row.billingCycle,
      category: availableCategories.includes(row.category)
        ? row.category
        : availableCategories[0] || 'Other',
      purchaseDate: row.lastChargeDate || todayISO(),
      nextRenewalDate: row.nextRenewalDate,
      cancelUrl: row.cancelUrl,
      cancelGuide: row.cancelGuide,
      accentColor: row.accentColor,
      status: 'active',
      notes: 'Imported from bank/card CSV statement.',
      createdAt: nowIso,
    }));

    onImportSubscriptions(newItems);
    setDetected([]);
    setSelectedKeys(new Set());
    setHasParsed(false);
    onClose();
  };

  const handleClose = () => {
    setDetected([]);
    setSelectedKeys(new Set());
    setError(null);
    setHasParsed(false);
    onClose();
  };

  return (
    <div
      className="no-print absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Import subscriptions from bank CSV"
    >
      <div className="w-full max-h-[92%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Bank &amp; Card CSV Importer
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Detects recurring subscriptions 100% offline on-device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close CSV importer"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4 text-center space-y-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Upload a CSV export from Monzo, Revolut, Starling, Chase, Amex, or any bank statement.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#0d655e] transition-colors">
                <FileUp className="h-3.5 w-3.5" />
                <span>Choose CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => runCsvParse(buildSampleBankCsv())}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-[#0F766E] transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                <span>Try Sample CSV</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {hasParsed && detected.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Detected Subscriptions ({detected.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedKeys.size === detected.length) {
                      setSelectedKeys(new Set());
                    } else {
                      setSelectedKeys(new Set(detected.map((d) => d.key)));
                    }
                  }}
                  className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                >
                  {selectedKeys.size === detected.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>

              {detected.map((row) => {
                const isSelected = selectedKeys.has(row.key);
                return (
                  <div
                    key={row.key}
                    className={`rounded-2xl border p-3 space-y-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#0F766E] bg-teal-50/40 dark:bg-teal-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 opacity-75'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSelect(row.key)}
                        aria-label={`Select ${row.name}`}
                        className={`mt-1 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#0F766E] border-[#0F766E] text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <MerchantAvatar
                        merchant={row.merchant}
                        category={row.category}
                        accentColor={row.accentColor}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {row.name}
                          </p>
                          <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                            {formatMoney(row.amount, row.currency)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{row.merchant}</span>
                          <span>·</span>
                          <span>
                            {row.occurrences} charge{row.occurrences === 1 ? '' : 's'}
                          </span>
                          {row.alreadyInVault && (
                            <span className="rounded-md bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                              Already in vault
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pl-7">
                      <select
                        aria-label={`Billing cycle for ${row.name}`}
                        value={row.billingCycle}
                        onChange={(e) =>
                          updateRowField(row.key, {
                            billingCycle: e.target.value as Exclude<
                              BillingCycle,
                              'one-off'
                            >,
                          })
                        }
                        className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-200"
                      >
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="annual">Annual</option>
                      </select>

                      <select
                        aria-label={`Category for ${row.name}`}
                        value={
                          availableCategories.includes(row.category)
                            ? row.category
                            : availableCategories[0] || 'Other'
                        }
                        onChange={(e) =>
                          updateRowField(row.key, {
                            category: e.target.value as VaultCategory,
                          })
                        }
                        className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-200"
                      >
                        {availableCategories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedRows.length === 0}
            onClick={handleImport}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] disabled:opacity-40 transition-colors"
          >
            Import {selectedRows.length > 0 ? `${selectedRows.length} ` : ''}
            Subscription{selectedRows.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
