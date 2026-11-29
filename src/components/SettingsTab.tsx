import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  Lock,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sun,
  Tags,
  Trash2,
  Upload,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CURRENCIES,
  FREE_ITEM_LIMIT,
  FREE_MONTHLY_SCAN_LIMIT,
  getAvailableCategories,
  todayISO,
} from '../data/presets';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isBiometricUnlockAvailable } from '../services/biometrics';
import {
  countUpcomingAlerts,
  requestAlertPermissions,
} from '../services/notifications';
import type { CurrencyCode, VaultItem, VaultSettings } from '../types';
import {
  decryptVaultBackup,
  encryptVaultBackup,
  isEncryptedBackupText,
} from '../utils/backupCrypto';
import { createPinVerifier } from '../utils/pinSecurity';
import { buildVaultCsv } from '../utils/csvExport';
import { measureVaultStorageFootprint } from '../utils/attachmentStorage';
import { exportOrShareTextFile } from '../utils/fileShare';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsTabProps {
  settings: VaultSettings;
  items: VaultItem[];
  onUpdateSettings: (patch: Partial<VaultSettings>) => void;
  onImportItems: (importedItems: VaultItem[], importedSettings?: Partial<VaultSettings>) => void;
  onOpenProModal: (reason?: string) => void;
  onOpenPrivacyPolicy: () => void;
  onReplayOnboarding: () => void;
  onRenameCategory: (oldName: string, newName: string) => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (name: string) => void;
  onOpenCsvImport?: () => void;
  onBackupCompleted?: () => void;
}

export function SettingsTab({
  settings,
  items,
  onUpdateSettings,
  onImportItems,
  onOpenProModal,
  onOpenPrivacyPolicy,
  onReplayOnboarding,
  onRenameCategory,
  onAddCategory,
  onDeleteCategory,
  onOpenCsvImport,
  onBackupCompleted,
}: SettingsTabProps) {
  const { isInstalled, isNativeApp } = usePWAInstall();
  const [copiedPrivacyUrl, setCopiedPrivacyUrl] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [backupNotice, setBackupNotice] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  const managedCategories = getAvailableCategories(settings.categories, items);
  const categoryUsageMap = new Map<string, number>();
  for (const item of items) {
    categoryUsageMap.set(item.category, (categoryUsageMap.get(item.category) ?? 0) + 1);
  }

  useEffect(() => {
    void isBiometricUnlockAvailable().then(setBiometricSupported);
  }, []);

  const upcomingAlertCount = countUpcomingAlerts(items);

  const footprint = measureVaultStorageFootprint(items);
  const formatBytes = (bytes: number) =>
    bytes < 1024
      ? `${bytes} B`
      : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  const localSizeLabel = formatBytes(footprint.totalBytes);
  const receiptCount = footprint.attachmentCount;
  const userItemCount = items.filter((i) => !i.isSample).length;
  const currentMonth = todayISO().slice(0, 7);
  const scansUsedThisMonth =
    settings.aiScanMonthKey === currentMonth ? settings.aiScansThisMonth : 0;

  const handleExportJson = async () => {
    if (!window.confirm('This JSON backup is not encrypted. Anyone with the file can read your financial records and receipts. Continue?')) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'VaultKeep',
      settings: { ...settings, pinCode: undefined, biometricEnabled: false },
      items,
    };
    const filename = `vaultkeep-backup-${todayISO()}.json`;
    const result = await exportOrShareTextFile(
      filename,
      JSON.stringify(payload, null, 2),
      'application/json',
      false
    );
    setBackupNotice({
      type: 'ok',
      message: `${
        result === 'shared' ? 'Shared' : 'Exported'
      } ${items.length} vault items to JSON backup.`,
    });
    onBackupCompleted?.();
  };

  const handleExportEncrypted = async () => {
    if (settings.proTier === 'free') {
      onOpenProModal(
        'Password-encrypted .vkeep backups & Share Sheet export are included in VaultKeep Pro.'
      );
      return;
    }
    if (backupPassword.trim().length < 12) {
      setBackupNotice({
        type: 'err',
        message: 'Enter a backup password of at least 12 characters.',
      });
      return;
    }

    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'VaultKeep',
        settings: { ...settings, pinCode: undefined, biometricEnabled: false },
        items,
      };
      const encrypted = await encryptVaultBackup(payload, backupPassword.trim());
      const filename = `vaultkeep-encrypted-${todayISO()}.vkeep`;
      const result = await exportOrShareTextFile(
        filename,
        encrypted,
        'application/octet-stream',
        true
      );
      setBackupPassword('');
      setBackupNotice({
        type: 'ok',
        message: `${
          result === 'shared' ? 'Shared' : 'Exported'
        } AES-256 encrypted backup (${items.length} items).`,
      });
      onBackupCompleted?.();
    } catch (err: unknown) {
      setBackupNotice({
        type: 'err',
        message: err instanceof Error ? err.message : 'Encryption failed.',
      });
    }
  };

  const handleExportCsv = async () => {
    if (settings.proTier === 'free') {
      onOpenProModal('CSV Spreadsheet Export is included in VaultKeep Pro.');
      return;
    }
    const csv = buildVaultCsv(items, settings.currency);
    const filename = `vaultkeep-ledger-${todayISO()}.csv`;
    const result = await exportOrShareTextFile(filename, csv, 'text/csv', true);
    setBackupNotice({
      type: 'ok',
      message: `${
        result === 'shared' ? 'Shared' : 'Downloaded'
      } CSV spreadsheet (${items.length} items).`,
    });
    onBackupCompleted?.();
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupNotice(null);
    setPendingEncryptedRaw(null);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result);
        if (isEncryptedBackupText(text)) {
          setPendingEncryptedRaw(text);
          setDecryptPassword('');
          return;
        }
        const raw = JSON.parse(text);
        const parsedItems = Array.isArray(raw) ? raw : raw?.items;
        if (!Array.isArray(parsedItems)) {
          throw new Error('Invalid VaultKeep backup format.');
        }
        onImportItems(parsedItems as VaultItem[], raw?.settings);
        setBackupNotice({
          type: 'ok',
          message: `Restored ${parsedItems.length} items from backup.`,
        });
      } catch (err: unknown) {
        setBackupNotice({
          type: 'err',
          message: err instanceof Error ? err.message : 'Could not import backup file.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDecryptRestore = async () => {
    if (!pendingEncryptedRaw) return;
    try {
      const restored = await decryptVaultBackup(pendingEncryptedRaw, decryptPassword);
      onImportItems(restored.items, restored.settings);
      setPendingEncryptedRaw(null);
      setDecryptPassword('');
      setBackupNotice({
        type: 'ok',
        message: `Decrypted & restored ${restored.items.length} items.`,
      });
    } catch (err: unknown) {
      setBackupNotice({
        type: 'err',
        message: err instanceof Error ? err.message : 'Incorrect password.',
      });
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Pro Membership Banner */}
      <section className="rounded-3xl bg-slate-900 dark:bg-slate-800/90 text-white p-4 space-y-3 border border-slate-800 dark:border-slate-700">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-teal-300 text-xs font-semibold">
              <Crown className="h-4 w-4" />
              <span>
                {settings.proTier === 'free'
                  ? 'VaultKeep Free Plan'
                  : settings.proTier === 'monthly'
                  ? 'VaultKeep Pro (Monthly)'
                  : settings.proTier === 'annual'
                  ? 'VaultKeep Pro (Annual)'
                  : 'VaultKeep Pro (Lifetime)'}
              </span>
            </div>
            <h2 className="text-base font-bold mt-1">
              {settings.proTier === 'free'
                ? 'Unlock Unlimited Vault & Photo Dossiers'
                : 'Pro Membership Active'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {settings.proTier === 'free'
                ? `Free usage: ${userItemCount}/${FREE_ITEM_LIMIT} items · ${scansUsedThisMonth}/${FREE_MONTHLY_SCAN_LIMIT} AI scans this month`
                : 'Unlimited items, unlimited AI scans, full photo dossier & PIN lock'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              £2.49/mo · £19.99/yr · £34.99 Lifetime
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenProModal()}
          className="w-full min-h-[44px] px-4 rounded-2xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
        >
          {settings.proTier === 'free' ? 'Upgrade to Pro' : 'Manage Pro Plan'}
        </button>
      </section>

      {/* Currency & Theme */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
            Display Currency
          </h3>
          <div className="grid grid-cols-5 gap-1.5">
            {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => {
              const active = settings.currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onUpdateSettings({ currency: code })}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {CURRENCIES[code].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Appearance Theme
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Switch between Light and Dark mode
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {settings.theme === 'dark' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-teal-400" />
                <span>Dark</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                <span>Light</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Default Coverage Rules */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Smart Scan &amp; Coverage Defaults
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
              Default Warranty (Months)
            </label>
            <select
              value={settings.defaultWarrantyMonths}
              onChange={(e) =>
                onUpdateSettings({ defaultWarrantyMonths: Number(e.target.value) })
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
            >
              <option value={6}>6 months</option>
              <option value={12}>12 months</option>
              <option value={24}>24 months</option>
              <option value={36}>36 months</option>
              <option value={60}>60 months</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
              Default Return Window (Days)
            </label>
            <select
              value={settings.defaultReturnDays}
              onChange={(e) =>
                onUpdateSettings({ defaultReturnDays: Number(e.target.value) })
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
            >
              <option value={14}>14 days</option>
              <option value={28}>28 days</option>
              <option value={30}>30 days</option>
              <option value={35}>35 days</option>
              <option value={60}>60 days</option>
              <option value={90}>90 days</option>
            </select>
          </div>
        </div>
      </section>

      {/* Monthly Subscription Budget Cap */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Monthly Subscription Budget</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Track monthly recurring spend against a target limit on Home.
            </p>
          </div>
          <div className="w-28 shrink-0">
            <input
              type="number"
              min="0"
              step="5"
              aria-label="Monthly subscription budget"
              value={settings.monthlyBudget && settings.monthlyBudget > 0 ? settings.monthlyBudget : ''}
              onChange={(e) => {
                const raw = e.target.value;
                const val = raw === '' ? undefined : Math.max(0, Number.parseFloat(raw));
                onUpdateSettings({
                  monthlyBudget: val && !Number.isNaN(val) ? val : undefined,
                });
              }}
              placeholder="Off"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-right tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
            />
          </div>
        </div>
      </section>

      {/* Category Management */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Tags className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Category Management</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Rename or add categories. Existing items and Insights charts update automatically.
            </p>
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
            {managedCategories.length} total
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-3">
          {managedCategories.map((cat) => {
            const count = categoryUsageMap.get(cat) ?? 0;
            const isEditing = editingCategory === cat;

            return (
              <div key={cat} className="py-2.5 flex items-center justify-between gap-2">
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={categoryDraft}
                      onChange={(e) => setCategoryDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = categoryDraft.trim();
                          if (trimmed && trimmed !== cat) {
                            onRenameCategory(cat, trimmed);
                          }
                          setEditingCategory(null);
                        } else if (e.key === 'Escape') {
                          setEditingCategory(null);
                        }
                      }}
                      autoFocus
                      maxLength={32}
                      aria-label={`Rename category ${cat}`}
                      className="flex-1 min-h-[36px] px-2.5 rounded-xl border border-[#0F766E] bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = categoryDraft.trim();
                        if (trimmed && trimmed !== cat) {
                          onRenameCategory(cat, trimmed);
                        }
                        setEditingCategory(null);
                      }}
                      aria-label="Save category name"
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCategory(null)}
                      aria-label="Cancel rename"
                      className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {cat}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {count} {count === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategory(cat);
                          setCategoryDraft(cat);
                        }}
                        aria-label={`Edit ${cat}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:border-[#0F766E] transition-colors"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Rename</span>
                      </button>
                      {count === 0 && managedCategories.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat)}
                          aria-label={`Delete unused category ${cat}`}
                          className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (newCategoryName.trim()) {
                  onAddCategory(newCategoryName);
                  setNewCategoryName('');
                }
              }
            }}
            maxLength={32}
            placeholder="New category name (e.g. Utilities)"
            aria-label="New category name"
            className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
          />
          <button
            type="button"
            disabled={!newCategoryName.trim()}
            onClick={() => {
              if (!newCategoryName.trim()) return;
              onAddCategory(newCategoryName);
              setNewCategoryName('');
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
      </section>

      {/* Backups, Encrypted Export & CSV */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Vault Backups, Share &amp; CSV
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Export plain JSON, AES-256 password-encrypted <code className="font-mono-num">.vkeep</code> backups, or CSV spreadsheets.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </button>

          <label className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <Upload className="h-4 w-4" />
            <span>Restore File</span>
            <input
              type="file"
              accept="application/json,.json,.vkeep"
              onChange={handleImportFile}
              className="sr-only"
            />
          </label>
        </div>

        {/* Pro Encrypted Backup + Share Sheet */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>Encrypted Backup (.vkeep · Pro)</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder="Backup password (min 12 chars)"
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
            />
            <button
              type="button"
              onClick={() => void handleExportEncrypted()}
              className="min-h-[40px] px-3 rounded-xl bg-[#0F766E] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0d655e] shrink-0"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Encrypt</span>
            </button>
          </div>
        </div>

        {pendingEncryptedRaw && (
          <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Enter password to unlock encrypted backup:
            </p>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={decryptPassword}
                onChange={(e) => setDecryptPassword(e.target.value)}
                placeholder="Backup password"
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleDecryptRestore()}
                className="min-h-[38px] px-3 rounded-xl bg-[#0F766E] text-white text-xs font-semibold"
              >
                Unlock
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          {onOpenCsvImport && (
            <button
              type="button"
              onClick={onOpenCsvImport}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Upload className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>Import Bank CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className={`${
              onOpenCsvImport ? '' : 'col-span-2'
            } min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
            <span>Export CSV (Pro)</span>
          </button>
        </div>

        {backupNotice && (
          <div
            className={`rounded-xl px-3 py-2 text-xs flex items-center gap-2 ${
              backupNotice.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{backupNotice.message}</span>
          </div>
        )}
      </section>

      {/* PWA Install & Play Store Packaging */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Mobile App &amp; Offline Mode
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isNativeApp
                ? 'VaultKeep is running as a native Android offline app with on-device storage.'
                : isInstalled
                ? 'VaultKeep is running in standalone app mode with offline caching.'
                : 'Install VaultKeep to your home screen or package via Capacitor / PWABuilder.'}
            </p>
          </div>
        </div>

        {isInstalled ? (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isNativeApp
                ? 'Native Android app active (100% on-device)'
                : 'Installed & running fullscreen'}
            </span>
          </div>
        ) : (
          <PWAInstallButton variant="full" />
        )}

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span>Offline-Only Mode</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Keep all receipt scans 100% on-device (disables cloud AI).
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.offlineOnly}
            onClick={() => onUpdateSettings({ offlineOnly: !settings.offlineOnly })}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
              settings.offlineOnly
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
            }`}
          >
            {settings.offlineOnly ? 'On' : 'Off'}
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          On-device vault: {localSizeLabel} ({receiptCount}{' '}
          {receiptCount === 1 ? 'attachment' : 'attachments'}
          {footprint.usingIndexedDb ? ' · IndexedDB active' : ''})
          {settings.lastBackupAt ? ` · Last backup ${settings.lastBackupAt}` : ''}
        </p>

        {/* Offline Deadline Push Reminders */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Deadline Push Reminders</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {settings.notificationsEnabled
                ? `${upcomingAlertCount} upcoming offline alerts armed`
                : 'Alerts paused for trials, returns & renewals'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.notificationsEnabled}
            onClick={async () => {
              const next = !settings.notificationsEnabled;
              if (next) {
                await requestAlertPermissions();
              }
              onUpdateSettings({ notificationsEnabled: next });
            }}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
              settings.notificationsEnabled
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
            }`}
          >
            {settings.notificationsEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Offline Vault PIN & Biometric Lock (Pro) */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                <span>Offline Vault PIN Lock</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Require a 4-digit passcode (plus biometrics on Android).
              </p>
            </div>
            {settings.proTier === 'free' ? (
              <button
                type="button"
                onClick={() =>
                  onOpenProModal('Offline Vault PIN & Biometric Lock is included in VaultKeep Pro.')
                }
                className="min-h-[34px] px-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-300 text-[11px] font-semibold shrink-0"
              >
                Pro
              </button>
            ) : settings.pinCode ? (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ pinCode: undefined, biometricEnabled: false });
                  setPinInput('');
                }}
                className="min-h-[34px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-[11px] font-semibold shrink-0"
              >
                Remove PIN
              </button>
            ) : null}
          </div>

          {settings.proTier !== 'free' && !settings.pinCode && (
            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Enter 4-digit PIN"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
              />
              <button
                type="button"
                disabled={pinInput.length !== 4}
                onClick={async () => {
                  try {
                    const verifier = await createPinVerifier(pinInput);
                    onUpdateSettings({ pinCode: verifier });
                    setPinInput('');
                  } catch { setBackupNotice({ type: 'err', message: 'Unable to secure PIN. Please retry.' }); }
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-40"
              >
                Save PIN
              </button>
            </div>
          )}

          {settings.proTier !== 'free' && settings.pinCode && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Fingerprint className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                  <span>Fingerprint / Face Unlock</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {biometricSupported
                    ? 'Unlock automatically with Android biometrics.'
                    : 'Active on Android devices with enrolled biometrics.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.biometricEnabled}
                onClick={() =>
                  onUpdateSettings({ biometricEnabled: !settings.biometricEnabled })
                }
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  settings.biometricEnabled
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                {settings.biometricEnabled ? 'On' : 'Off'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Privacy Policy & Play Store Legal */}
      <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Privacy Policy &amp; Play Store URL
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Dedicated public <code className="font-mono-num">/privacy</code> page ready for Google Play Console.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenPrivacyPolicy}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Read Policy
          </button>
          <button
            type="button"
            onClick={async () => {
              const url = `${window.location.origin}/privacy`;
              try {
                await navigator.clipboard.writeText(url);
                setCopiedPrivacyUrl(true);
                setTimeout(() => setCopiedPrivacyUrl(false), 2000);
              } catch {
                // Ignore clipboard denial
              }
            }}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {copiedPrivacyUrl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Copied URL</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy /privacy</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onReplayOnboarding}
          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Replay Welcome Tour</span>
        </button>
      </section>
    </div>
  );
}
