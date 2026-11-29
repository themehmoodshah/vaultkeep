import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Vault,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AddItemModal } from './components/AddItemModal';
import { CsvImportModal } from './components/CsvImportModal';
import { DossierModal } from './components/DossierModal';
import { InsightsTab } from './components/InsightsTab';
import { OnboardingModal } from './components/OnboardingModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { ProPreviewModal } from './components/ProPreviewModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptViewerModal } from './components/ReceiptViewerModal';
import { RenewalCalendarModal } from './components/RenewalCalendarModal';
import { ReviewPromptModal } from './components/ReviewPromptModal';
import { SettingsTab } from './components/SettingsTab';
import { VaultHome } from './components/VaultHome';
import {
  DEFAULT_SETTINGS,
  FREE_ITEM_LIMIT,
  createSampleItems,
  formatMoney,
  getAnnualEquivalent,
  getAvailableCategories,
  rollForwardExpiredRenewals,
  todayISO,
} from './data/presets';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { initPlayBilling } from './services/billing';
import { syncOfflineReminders } from './services/notifications';
import {
  dehydrateItemsToIndexedDb,
  hydrateItemsFromIndexedDb,
} from './utils/attachmentStorage';
import { nativeVault, loadSecureVault, saveSecureVault } from './utils/secureVault';
import type {
  ActiveTab,
  ClaimInfo,
  ItemStatus,
  ProTier,
  VaultAttachment,
  VaultItem,
  VaultSettings,
} from './types';

const STORAGE_ITEMS_KEY = 'vaultkeep_items_v1';
const STORAGE_SETTINGS_KEY = 'vaultkeep_settings_v1';

function loadInitialItems(): VaultItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_ITEMS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return rollForwardExpiredRenewals(parsed as VaultItem[]).items;
      }
    }
  } catch {
    // Fallback to sample data if localStorage is unavailable or corrupt
  }
  return rollForwardExpiredRenewals(createSampleItems()).items;
}

function loadInitialSettings(): VaultSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          ...DEFAULT_SETTINGS,
          hasCompletedOnboarding: true,
          ...parsed,
        };
      }
    }
  } catch {
    // Ignore storage read error
  }
  return DEFAULT_SETTINGS;
}

export default function App() {
  const [initial, setInitial] = useState<{items: VaultItem[]; settings: VaultSettings} | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!nativeVault) return;
    let active = true;
    void loadSecureVault({items: createSampleItems(), settings: DEFAULT_SETTINGS})
      .then(snapshot => { if (active) setInitial(snapshot); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (nativeVault && !initial && window.location.pathname !== '/privacy') {
    return <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[#F8FAFC]">
      <h1 className="font-bold text-lg">VaultKeep</h1>
      <p role="status" className="text-sm mt-3">{failed ? 'Unable to open your secure vault. Existing data has not been reset. Restart the app to retry.' : 'Opening your secure vault…'}</p>
      {failed && <button className="mt-4 rounded-xl bg-[#0F766E] text-white px-4 py-2" onClick={() => window.location.reload()}>Retry</button>}
    </main>;
  }
  if (nativeVault && !initial) return <PrivacyPolicyModal open={true} standalonePage={true} onClose={() => { window.location.href = '/'; }} />;
  return <VaultApp initial={initial} />;
}

function VaultApp({initial}: {initial: {items: VaultItem[]; settings: VaultSettings} | null}) {
  const [items, setItems] = useState<VaultItem[]>(() => initial ? rollForwardExpiredRenewals(initial.items).items : loadInitialItems());
  const [settings, setSettings] = useState<VaultSettings>(() => initial ? {...DEFAULT_SETTINGS, ...initial.settings} : loadInitialSettings());
  const [storageError, setStorageError] = useState(false);
  const [saveRetry, setSaveRetry] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('vault');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);
  const [receiptItemId, setReceiptItemId] = useState<string | null>(null);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [backupNudgeDismissed, setBackupNudgeDismissed] = useState(false);
  const [reviewSavingsAmount, setReviewSavingsAmount] = useState<number | null>(null);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [proLimitReason, setProLimitReason] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const unlockPin = useCallback(() => setPinUnlocked(true), []);
  useEffect(() => {
    const lock = () => { if (document.hidden && settings.pinCode) setPinUnlocked(false); };
    document.addEventListener('visibilitychange', lock);
    return () => document.removeEventListener('visibilitychange', lock);
  }, [settings.pinCode]);
  const [isPrivacyRoute, setIsPrivacyRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname === '/privacy';
  });
  const { isInstalled: isStandalone } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [toast, setToast] = useState<{
    message: string;
    undoItem?: VaultItem;
  } | null>(null);

  // Hydrate any IndexedDB-offloaded receipt photos/PDFs on startup
  useEffect(() => {
    if (nativeVault) return;
    let active = true;
    void hydrateItemsFromIndexedDb(items).then((hydrated) => {
      if (!active) return;
      const changed = hydrated.some((h, idx) => h !== items[idx]);
      if (changed) {
        setItems(hydrated);
      }
    });
    return () => {
      active = false;
    };
    // Run once on mount to resolve idb://blob/... references
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Check active Google Play Billing entitlements on native Android startup
  useEffect(() => {
    void initPlayBilling().then((entitledTier) => {
      if (entitledTier) {
        setSettings((prev) =>
          prev.proTier === entitledTier ? prev : { ...prev, proTier: entitledTier }
        );
      }
    });
  }, []);

  // Persist items (offloading base64 blobs to IndexedDB) & settings automatically
  useEffect(() => {
    if (nativeVault) return;
    let cancelled = false;
    void dehydrateItemsToIndexedDb(items).then((lightweight) => {
      if (cancelled) return;
      try {
        localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(lightweight));
      } catch {
        // Ignore quota errors cleanly
      }
    });
    return () => {
      cancelled = true;
    };
  }, [items]);

  useEffect(() => {
    try {
      if (!nativeVault) localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota errors cleanly
    }
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings]);

  useEffect(() => {
    if (!nativeVault) return;
    let active = true;
    void saveSecureVault({items, settings}).then(() => { if (active) setStorageError(false); })
      .catch(() => { if (active) setStorageError(true); });
    return () => { active = false; };
  }, [items, settings, saveRetry]);

  // Sync offline local notification reminders whenever items or notification preference change
  useEffect(() => {
    void syncOfflineReminders(items, settings.notificationsEnabled);
  }, [items, settings.notificationsEnabled]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, undoItem?: VaultItem) => {
    setToast({ message, undoItem });
  };

  const handleUpdateSettings = (patch: Partial<VaultSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleRenameCategory = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;

    let updatedItemsCount = 0;
    const nextItems = items.map((item) => {
      if (item.category !== oldName) return item;
      updatedItemsCount += 1;
      return { ...item, category: trimmed };
    });

    const existingList = getAvailableCategories(settings.categories, items);
    const replaced = existingList.map((c) => (c === oldName ? trimmed : c));
    const deduped: string[] = [];
    for (const c of replaced) {
      if (!deduped.includes(c)) deduped.push(c);
    }

    setItems(nextItems);
    setSettings((prev) => ({ ...prev, categories: deduped }));
    showToast(
      updatedItemsCount > 0
        ? `Renamed "${oldName}" to "${trimmed}" (${updatedItemsCount} ${
            updatedItemsCount === 1 ? 'item' : 'items'
          } updated)`
        : `Renamed category "${oldName}" to "${trimmed}"`
    );
  };

  const handleAddCategory = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const existingList = getAvailableCategories(settings.categories, items);
    if (existingList.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      showToast(`Category "${trimmed}" already exists`);
      return;
    }
    setSettings((prev) => ({
      ...prev,
      categories: [...existingList, trimmed],
    }));
    showToast(`Added category "${trimmed}"`);
  };

  const handleDeleteCategory = (name: string) => {
    const existingList = getAvailableCategories(settings.categories, items);
    if (existingList.length <= 1) return;
    const usedCount = items.filter((i) => i.category === name).length;
    if (usedCount > 0) return;
    setSettings((prev) => ({
      ...prev,
      categories: existingList.filter((c) => c !== name),
    }));
    showToast(`Removed category "${name}"`);
  };

  const handleAddItem = (newItem: VaultItem) => {
    setItems((prev) => [newItem, ...prev]);
    setSettings((prev) => ({
      ...prev,
      itemsAddedSinceBackup: (prev.itemsAddedSinceBackup ?? 0) + 1,
    }));
    showToast(`Added ${newItem.name} to Vault`);
  };

  const handleBulkImportSubscriptions = (newItems: VaultItem[]) => {
    if (newItems.length === 0) return;
    setItems((prev) => [...newItems, ...prev]);
    setSettings((prev) => ({
      ...prev,
      itemsAddedSinceBackup: (prev.itemsAddedSinceBackup ?? 0) + newItems.length,
    }));
    showToast(
      `Imported ${newItems.length} subscription${newItems.length === 1 ? '' : 's'} from CSV`
    );
  };

  const handleUpdateItem = (updatedItem: VaultItem) => {
    setItems((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
    showToast(`Updated ${updatedItem.name}`);
  };

  const handleCancelSubscription = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (!target) return;

    const annualEq = getAnnualEquivalent(target, settings.currency);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'cancelled',
              cancelledAt: new Date().toISOString(),
              annualSavingsLogged: annualEq,
            }
          : item
      )
    );

    showToast(
      `Cancelled ${target.name} · Logged ${formatMoney(annualEq, settings.currency)}/yr saved`
    );

    if (annualEq > 0 && !settings.reviewPromptDismissed) {
      setTimeout(() => {
        setReviewSavingsAmount(annualEq);
      }, 900);
    }
  };

  const handlePauseSubscription = (id: string) => {
    const target = items.find((i) => i.id === id);
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'paused' } : item))
    );
    if (target) showToast(`Paused ${target.name} (excluded from budget)`);
  };

  const handleResumeSubscription = (id: string) => {
    const target = items.find((i) => i.id === id);
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'active' } : item))
    );
    if (target) showToast(`Resumed ${target.name}`);
  };

  const handleSaveClaim = (
    itemId: string,
    claimInfo: ClaimInfo,
    nextStatus: ItemStatus
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, claimInfo, status: nextStatus }
          : item
      )
    );
    showToast('Saved warranty/return claim update');
  };

  const handleRestoreSubscription = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'active',
              cancelledAt: undefined,
              annualSavingsLogged: undefined,
            }
          : item
      )
    );
    showToast('Subscription restored to active plans');
  };

  const handleDeleteItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (receiptItemId === id) setReceiptItemId(null);
    if (target) {
      showToast(`Removed ${target.name}`, target);
    }
  };

  const handleUndoDelete = () => {
    if (!toast?.undoItem) return;
    const restored = toast.undoItem;
    setItems((prev) => [restored, ...prev]);
    setToast(null);
  };

  const handleClearSampleData = () => {
    setItems((prev) => prev.filter((i) => !i.isSample));
    showToast('Sample UK items cleared');
  };

  const handleAddAttachment = (itemId: string, attachment: VaultAttachment) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const existing = item.attachments ?? [];
        const updatedAttachments = [...existing, attachment];
        const nextReceiptImage =
          item.receiptImage ||
          (attachment.mimeType.startsWith('image/') ? attachment.dataUrl : undefined);
        return {
          ...item,
          attachments: updatedAttachments,
          receiptImage: nextReceiptImage,
        };
      })
    );
    showToast('Attachment saved');
  };

  const handleRemoveAttachment = (itemId: string, attachmentId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const existing = item.attachments ?? [];
        const target = existing.find((a) => a.id === attachmentId);
        const remaining = existing.filter((a) => a.id !== attachmentId);
        let nextReceiptImage = item.receiptImage;
        if (target && item.receiptImage === target.dataUrl) {
          const nextImg = remaining.find((a) => a.mimeType.startsWith('image/'));
          nextReceiptImage = nextImg?.dataUrl;
        }
        if (attachmentId === 'legacy-receipt') {
          nextReceiptImage = remaining.find((a) => a.mimeType.startsWith('image/'))?.dataUrl;
        }
        return {
          ...item,
          attachments: remaining,
          receiptImage: nextReceiptImage,
        };
      })
    );
    showToast('Attachment removed');
  };

  const handleImportItems = (
    importedItems: VaultItem[],
    importedSettings?: Partial<VaultSettings>
  ) => {
    setItems(importedItems);
    if (importedSettings) {
      setSettings((prev) => ({ ...prev, ...importedSettings, pinCode: prev.pinCode, biometricEnabled: prev.biometricEnabled, proTier: prev.proTier }));
    }
    showToast(`Imported ${importedItems.length} vault items`);
  };

  const userItemCount = items.filter((i) => !i.isSample).length;

  const openProModalWithReason = (reason?: string) => {
    setProLimitReason(reason ?? null);
    setProModalOpen(true);
  };

  const openAddItemOrUpgrade = () => {
    if (settings.proTier === 'free' && userItemCount >= FREE_ITEM_LIMIT) {
      openProModalWithReason(
        `Free plan supports up to ${FREE_ITEM_LIMIT} tracked items. Upgrade to VaultKeep Pro for unlimited items.`
      );
      return;
    }
    setEditingItem(null);
    setAddModalOpen(true);
  };

  const handleRecordAiScan = () => {
    const currentMonth = todayISO().slice(0, 7);
    setSettings((prev) => ({
      ...prev,
      aiScanMonthKey: currentMonth,
      aiScansThisMonth:
        prev.aiScanMonthKey === currentMonth ? prev.aiScansThisMonth + 1 : 1,
    }));
  };

  const activeReceiptItem = items.find((i) => i.id === receiptItemId) ?? null;

  if (isPrivacyRoute) {
    return (
      <PrivacyPolicyModal
        open={true}
        standalonePage={true}
        onClose={() => {
          window.history.pushState({}, '', '/');
          setIsPrivacyRoute(false);
        }}
      />
    );
  }

  return (
    <div
      className={
        isStandalone
          ? 'print-reset-wrapper min-h-[100dvh] w-full bg-[#F8FAFC] dark:bg-[#0B0F19] flex flex-col'
          : 'print-reset-wrapper min-h-screen w-full bg-slate-200/80 dark:bg-[#050810] transition-colors duration-200 flex items-center justify-center sm:p-6'
      }
    >
      {/* Smartphone Frame Wrapper (auto-expands fullscreen in standalone PWA/TWA mode) */}
      <div
        className={
          isStandalone
            ? 'print-reset-wrapper relative w-full h-[100dvh] flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F19]'
            : 'print-reset-wrapper relative w-full h-[100dvh] sm:h-[820px] sm:max-h-[92vh] sm:w-[404px] flex flex-col sm:rounded-[52px] sm:p-[11px] bg-slate-900 dark:bg-slate-800 sm:shadow-[0_30px_80px_-15px_rgba(15,23,42,0.45)] sm:ring-1 sm:ring-black/20 dark:sm:ring-white/10'
        }
      >
        {/* Realistic hardware side buttons (desktop smartphone frame only) */}
        {!isStandalone && (
          <div className="no-print" aria-hidden="true">
            <div
              className="hidden sm:block absolute -left-[3px] top-28 h-8 w-[3px] rounded-l bg-slate-700"
            />
            <div
              className="hidden sm:block absolute -left-[3px] top-40 h-14 w-[3px] rounded-l bg-slate-700"
            />
            <div
              className="hidden sm:block absolute -left-[3px] top-56 h-14 w-[3px] rounded-l bg-slate-700"
            />
            <div
              className="hidden sm:block absolute -right-[3px] top-44 h-20 w-[3px] rounded-r bg-slate-700"
            />
          </div>
        )}

        {/* Inner Smartphone Screen */}
        <div
          className={
            isStandalone
              ? 'print-reset-wrapper relative flex-1 flex flex-col w-full h-full bg-[#F8FAFC] dark:bg-[#0B0F19] overflow-hidden'
              : 'print-reset-wrapper relative flex-1 flex flex-col w-full h-full bg-[#F8FAFC] dark:bg-[#0B0F19] sm:rounded-[41px] overflow-hidden'
          }
        >
          {/* Realistic Mobile Status Bar & Dynamic Island (desktop preview only) */}
          {!isStandalone && (
            <div className="no-print hidden sm:flex items-center justify-between px-7 pt-3 pb-1.5 bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 select-none shrink-0">
            <span className="text-xs font-semibold tabular-nums tracking-tight">
              9:41
            </span>
            <div
              aria-hidden="true"
              className="h-6 w-24 rounded-full bg-slate-950 flex items-center justify-end pr-2.5"
            >
              <span className="h-2 w-2 rounded-full bg-slate-800 ring-1 ring-slate-700" />
            </div>
            <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
              <div className="flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
                <span className="w-[2px] h-1 bg-current rounded-xs" />
                <span className="w-[2px] h-1.5 bg-current rounded-xs" />
                <span className="w-[2px] h-2 bg-current rounded-xs" />
                <span className="w-[2px] h-2.5 bg-current rounded-xs" />
              </div>
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              <div
                aria-hidden="true"
                className="w-5 h-2.5 rounded-[3px] border border-current p-[1.5px] flex items-center"
              >
                <div className="w-full h-full bg-current rounded-[1px]" />
              </div>
            </div>
          </div>
          )}

          {/* App Header */}
          <header className="no-print shrink-0 px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800/80 bg-[#F8FAFC]/90 dark:bg-[#0B0F19]/90 backdrop-blur-md z-20">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                VaultKeep
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() =>
                  handleUpdateSettings({
                    theme: settings.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                aria-label={
                  settings.theme === 'dark'
                    ? 'Switch to light mode'
                    : 'Switch to dark mode'
                }
                className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="h-4.5 w-4.5 text-amber-400" />
                ) : (
                  <Moon className="h-4.5 w-4.5 text-slate-700" />
                )}
              </button>
            </div>
          </header>

          {(!isOnline || settings.offlineOnly) && (
            <div
              role="status"
              className="no-print shrink-0 px-4 py-1.5 bg-amber-100 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1.5"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>
                {settings.offlineOnly
                  ? 'Offline-only mode · All data & receipts stay 100% on-device'
                  : 'Offline mode · Local vault & receipt capture active'}
              </span>
            </div>
          )}

          {/* Main Scrollable Viewport */}
          <main className="no-print flex-1 overflow-y-auto no-scrollbar px-4 pt-4">
            {activeTab === 'vault' && (
              <VaultHome
                items={items}
                currency={settings.currency}
                monthlyBudget={settings.monthlyBudget}
                showBackupNudge={
                  !backupNudgeDismissed && (settings.itemsAddedSinceBackup ?? 0) >= 10
                }
                onBackupNow={() => setActiveTab('settings')}
                onDismissBackupNudge={() => setBackupNudgeDismissed(true)}
                onCancelSubscription={handleCancelSubscription}
                onRestoreSubscription={handleRestoreSubscription}
                onPauseSubscription={handlePauseSubscription}
                onResumeSubscription={handleResumeSubscription}
                onDeleteItem={handleDeleteItem}
                onEditItem={(item) => {
                  setEditingItem(item);
                  setAddModalOpen(true);
                }}
                onViewReceipt={(item) => setReceiptItemId(item.id)}
                onClearSampleData={handleClearSampleData}
                onOpenAddModal={openAddItemOrUpgrade}
                onOpenCalendar={() => setCalendarOpen(true)}
              />
            )}

            {activeTab === 'insights' && (
              <InsightsTab
                items={items}
                currency={settings.currency}
                monthlyBudget={settings.monthlyBudget}
                onOpenDossier={() => setDossierOpen(true)}
                onViewReceipt={(item) => setReceiptItemId(item.id)}
                onConfigureBudget={() => setActiveTab('settings')}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                settings={settings}
                items={items}
                onUpdateSettings={handleUpdateSettings}
                onImportItems={handleImportItems}
                onOpenProModal={openProModalWithReason}
                onOpenPrivacyPolicy={() => setPrivacyOpen(true)}
                onReplayOnboarding={() =>
                  handleUpdateSettings({ hasCompletedOnboarding: false })
                }
                onRenameCategory={handleRenameCategory}
                onAddCategory={handleAddCategory}
                onDeleteCategory={handleDeleteCategory}
                onOpenCsvImport={() => setCsvImportOpen(true)}
                onBackupCompleted={() =>
                  handleUpdateSettings({
                    lastBackupAt: todayISO(),
                    itemsAddedSinceBackup: 0,
                  })
                }
              />
            )}
          </main>

          {/* Transient Feedback Toast */}
          {toast && (
            <div className="no-print absolute bottom-20 left-4 right-4 z-30 flex items-center justify-between gap-2 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-3.5 py-2.5 text-xs shadow-lg border border-white/10">
              <span className="truncate font-medium">{toast.message}</span>
              {toast.undoItem && (
                <button
                  type="button"
                  onClick={handleUndoDelete}
                  className="shrink-0 inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-teal-200 px-1.5 py-1"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              )}
            </div>
          )}

          {/* Bottom Navigation Bar + Floating + Button */}
          <nav
            aria-label="Primary bottom navigation"
            className="no-print shrink-0 relative border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md px-3 pt-1.5 pb-3 sm:pb-2"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex-1 grid grid-cols-3 items-center">
                <button
                  type="button"
                  onClick={() => setActiveTab('vault')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                    activeTab === 'vault'
                      ? 'text-[#0F766E] dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Vault className="h-5 w-5" />
                  <span className="text-[11px] font-semibold">Vault</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('insights')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                    activeTab === 'insights'
                      ? 'text-[#0F766E] dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="h-5 w-5" />
                  <span className="text-[11px] font-semibold">Insights</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                    activeTab === 'settings'
                      ? 'text-[#0F766E] dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Settings className="h-5 w-5" />
                  <span className="text-[11px] font-semibold">Settings</span>
                </button>
              </div>

              {/* Floating + Action Button */}
              <button
                type="button"
                onClick={openAddItemOrUpgrade}
                aria-label="Add or scan item"
                className="h-12 w-12 -mt-4 mr-1 rounded-2xl bg-[#0F766E] text-white shadow-lg shadow-teal-900/25 flex items-center justify-center hover:bg-[#0d655e] active:scale-95 transition-all shrink-0 ring-4 ring-white dark:ring-[#111827]"
              >
                <Plus className="h-6 w-6" />
              </button>
            </div>

            {/* Realistic iPhone Home Indicator (desktop preview only) */}
            {!isStandalone && (
              <div
                aria-hidden="true"
                className="hidden sm:block mx-auto mt-2 h-1 w-28 rounded-full bg-slate-300 dark:bg-slate-700"
              />
            )}
          </nav>

          {/* Modals inside the phone viewport */}
          <AddItemModal
            open={addModalOpen}
            settings={settings}
            userItemCount={userItemCount}
            editingItem={editingItem}
            onClose={() => {
              setAddModalOpen(false);
              setEditingItem(null);
            }}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            onRecordAiScan={handleRecordAiScan}
            onUpgradeRequired={openProModalWithReason}
            onOpenCsvImport={() => setCsvImportOpen(true)}
          />

          <CsvImportModal
            open={csvImportOpen}
            items={items}
            settings={settings}
            userItemCount={userItemCount}
            onClose={() => setCsvImportOpen(false)}
            onImportSubscriptions={handleBulkImportSubscriptions}
            onUpgradeRequired={openProModalWithReason}
          />

          <ReceiptViewerModal
            item={activeReceiptItem}
            currency={settings.currency}
            onClose={() => setReceiptItemId(null)}
            onAddAttachment={handleAddAttachment}
            onRemoveAttachment={handleRemoveAttachment}
            onEditItem={(item) => {
              setEditingItem(item);
              setAddModalOpen(true);
            }}
            onSaveClaim={handleSaveClaim}
          />

          <DossierModal
            open={dossierOpen}
            items={items}
            currency={settings.currency}
            proTier={settings.proTier}
            onClose={() => setDossierOpen(false)}
            onOpenProModal={() =>
              openProModalWithReason(
                'Upgrade to VaultKeep Pro to embed full receipt proof photos inside Insurance Dossiers.'
              )
            }
          />

          <ProPreviewModal
            open={proModalOpen}
            currentTier={settings.proTier}
            limitReason={proLimitReason}
            onClose={() => {
              setProModalOpen(false);
              setProLimitReason(null);
            }}
            onSelectTier={(tier: ProTier) => {
              handleUpdateSettings({ proTier: tier });
              const label =
                tier === 'free'
                  ? 'Switched to Free plan'
                  : tier === 'monthly'
                  ? 'Activated Pro (Monthly £2.49/mo)'
                  : tier === 'annual'
                  ? 'Activated Pro (Annual £19.99/yr)'
                  : 'Activated Pro (Lifetime £34.99)';
              showToast(label);
            }}
          />

          <PrivacyPolicyModal
            open={privacyOpen}
            onClose={() => setPrivacyOpen(false)}
          />

          <RenewalCalendarModal
            open={calendarOpen}
            items={items}
            currency={settings.currency}
            onClose={() => setCalendarOpen(false)}
            onSelectItem={(item) => setReceiptItemId(item.id)}
          />

          <ReviewPromptModal
            open={reviewSavingsAmount !== null}
            savedAnnualAmount={reviewSavingsAmount ?? 0}
            currency={settings.currency}
            onLater={() => setReviewSavingsAmount(null)}
            onDismissForever={() => {
              setReviewSavingsAmount(null);
              handleUpdateSettings({ reviewPromptDismissed: true });
            }}
          />

          {storageError && <div role="alert" className="absolute top-2 inset-x-2 z-[60] rounded-xl bg-rose-100 text-rose-900 p-3 text-xs">
            Your latest changes could not be saved. Keep the app open and retry.
            <button className="ml-2 underline font-semibold" onClick={() => setSaveRetry(n => n + 1)}>Retry</button>
          </div>}
          <OnboardingModal
            open={
              !settings.hasCompletedOnboarding &&
              !(Boolean(settings.pinCode) && !pinUnlocked)
            }
            onComplete={() => handleUpdateSettings({ hasCompletedOnboarding: true })}
          />

          {Boolean(settings.pinCode) &&
            !pinUnlocked && (
              <PinLockOverlay
                expectedPin={settings.pinCode!}
                biometricEnabled={settings.biometricEnabled}
                onUnlock={unlockPin}
              />
            )}
        </div>
      </div>
    </div>
  );
}
