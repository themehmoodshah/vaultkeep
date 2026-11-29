import { useEffect, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  Camera,
  Check,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Plus,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CURRENCIES,
  FREE_ITEM_LIMIT,
  FREE_MONTHLY_SCAN_LIMIT,
  POPULAR_PRESETS,
  SAMPLE_RECEIPT_PATHS,
  addDaysISO,
  addMonthsISO,
  convertCurrencyAmount,
  formatMoney,
  getAvailableCategories,
  todayISO,
  type SubscriptionPreset,
} from '../data/presets';
import { Capacitor } from '@capacitor/core';
import {
  decodeBarcodeFromImageUrl,
  runOfflineReceiptScan,
} from '../services/offlineScanner';
import { compressReceiptImage } from '../utils/imageCompress';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import type {
  BillingCycle,
  CurrencyCode,
  ItemType,
  ScannedReceiptResult,
  VaultAttachment,
  VaultCategory,
  VaultItem,
  VaultSettings,
} from '../types';

interface AddItemModalProps {
  open: boolean;
  settings: VaultSettings;
  userItemCount?: number;
  editingItem?: VaultItem | null;
  onClose: () => void;
  onAddItem: (item: VaultItem) => void;
  onUpdateItem?: (item: VaultItem) => void;
  onRecordAiScan?: () => void;
  onUpgradeRequired?: (reason: string) => void;
  onOpenCsvImport?: () => void;
}

type AddMode = 'scan' | 'presets' | 'manual';

export function AddItemModal({
  open,
  settings,
  userItemCount = 0,
  editingItem = null,
  onClose,
  onAddItem,
  onUpdateItem,
  onRecordAiScan,
  onUpgradeRequired,
  onOpenCsvImport,
}: AddItemModalProps) {
  const isEditing = Boolean(editingItem);
  const [mode, setMode] = useState<AddMode>('scan');

  // Smart Scan states
  const [isDragging, setIsDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStatusLabel, setScanStatusLabel] = useState('Reading receipt...');
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccessNote, setScanSuccessNote] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | undefined>(undefined);
  const [attachments, setAttachments] = useState<VaultAttachment[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);

  // Popular presets state
  const [addedPresetIds, setAddedPresetIds] = useState<string[]>([]);

  // Form states (shared by Manual Entry & Scanned Review)
  const initialDate = todayISO();
  const [itemType, setItemType] = useState<ItemType>('warranty');
  const [name, setName] = useState('');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [itemCurrency, setItemCurrency] = useState<CurrencyCode>(settings.currency);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('one-off');
  const [category, setCategory] = useState<VaultCategory>('Electronics');
  const [purchaseDate, setPurchaseDate] = useState(initialDate);
  const [returnDeadline, setReturnDeadline] = useState(
    addDaysISO(initialDate, settings.defaultReturnDays)
  );
  const [warrantyExpiry, setWarrantyExpiry] = useState(
    addMonthsISO(initialDate, settings.defaultWarrantyMonths)
  );
  const [nextRenewalDate, setNextRenewalDate] = useState(addMonthsISO(initialDate, 1));
  const [reminderDaysBefore, setReminderDaysBefore] = useState<string>('');
  const [isFreeTrial, setIsFreeTrial] = useState(false);
  const [trialEndDate, setTrialEndDate] = useState(addDaysISO(initialDate, 7));
  const [splitCount, setSplitCount] = useState(1);
  const [cancelGuide, setCancelGuide] = useState('');
  const [cancelUrl, setCancelUrl] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setMode('manual');
      setItemType(editingItem.type);
      setName(editingItem.name);
      setMerchant(editingItem.merchant);
      setAmount(String(editingItem.amount));
      setItemCurrency(editingItem.currency ?? settings.currency);
      setBillingCycle(editingItem.billingCycle);
      setCategory(editingItem.category);
      setPurchaseDate(editingItem.purchaseDate);
      setReturnDeadline(
        editingItem.returnDeadline ||
          addDaysISO(editingItem.purchaseDate, settings.defaultReturnDays)
      );
      setWarrantyExpiry(
        editingItem.warrantyExpiry ||
          addMonthsISO(editingItem.purchaseDate, settings.defaultWarrantyMonths)
      );
      setNextRenewalDate(
        editingItem.nextRenewalDate || addMonthsISO(editingItem.purchaseDate, 1)
      );
      setReminderDaysBefore(
        typeof editingItem.reminderDaysBefore === 'number'
          ? String(editingItem.reminderDaysBefore)
          : ''
      );
      setIsFreeTrial(Boolean(editingItem.isFreeTrial));
      setTrialEndDate(
        editingItem.trialEndDate || addDaysISO(editingItem.purchaseDate, 7)
      );
      setSplitCount(editingItem.splitCount && editingItem.splitCount > 1 ? editingItem.splitCount : 1);
      setCancelGuide(editingItem.cancelGuide || '');
      setCancelUrl(editingItem.cancelUrl || '');
      setSerialNumber(editingItem.serialNumber || '');
      setNotes(editingItem.notes || '');
      setReceiptPreview(editingItem.receiptImage);
      setAttachments(editingItem.attachments ?? []);
      setAttachError(null);
      setScanError(null);
      setScanSuccessNote(null);
    } else {
      setItemCurrency(settings.currency);
    }
  }, [open, editingItem, settings.currency, settings.defaultReturnDays, settings.defaultWarrantyMonths]);

  if (!open) return null;

  const availableCategories = getAvailableCategories(
    settings.categories,
    editingItem ? [editingItem] : undefined
  );
  const currencySymbol = CURRENCIES[itemCurrency]?.symbol ?? '£';

  const resetForm = () => {
    const today = todayISO();
    setMode('scan');
    setName('');
    setMerchant('');
    setAmount('');
    setItemCurrency(settings.currency);
    setItemType('warranty');
    setBillingCycle('one-off');
    setCategory('Electronics');
    setPurchaseDate(today);
    setReturnDeadline(addDaysISO(today, settings.defaultReturnDays));
    setWarrantyExpiry(addMonthsISO(today, settings.defaultWarrantyMonths));
    setNextRenewalDate(addMonthsISO(today, 1));
    setReminderDaysBefore('');
    setIsFreeTrial(false);
    setTrialEndDate(addDaysISO(today, 7));
    setSplitCount(1);
    setCancelGuide('');
    setCancelUrl('');
    setSerialNumber('');
    setNotes('');
    setReceiptPreview(undefined);
    setAttachments([]);
    setAttachError(null);
    setScanError(null);
    setScanSuccessNote(null);
  };

  const handleClose = () => {
    setAddedPresetIds([]);
    resetForm();
    onClose();
  };

  const handlePurchaseDateChange = (newDate: string) => {
    setPurchaseDate(newDate);
    setReturnDeadline(addDaysISO(newDate, settings.defaultReturnDays));
    setWarrantyExpiry(addMonthsISO(newDate, settings.defaultWarrantyMonths));
    setNextRenewalDate(addMonthsISO(newDate, 1));
  };

  const handleTypeChange = (nextType: ItemType) => {
    setItemType(nextType);
    if (nextType === 'subscription') {
      setBillingCycle('monthly');
    } else {
      setBillingCycle('one-off');
    }
  };

  const runReceiptScan = async (rawDataUrl: string, mimeType: string) => {
    setScanning(true);
    setScanError(null);
    setScanSuccessNote(null);

    const dataUrl = await compressReceiptImage(rawDataUrl);
    setReceiptPreview(dataUrl);

    const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const isNativeWithoutApi = Capacitor.isNativePlatform() && !apiBase;
    const currentMonth = todayISO().slice(0, 7);
    const scansUsedThisMonth =
      settings.aiScanMonthKey === currentMonth ? settings.aiScansThisMonth : 0;
    const hitFreeScanLimit =
      settings.proTier === 'free' && scansUsedThisMonth >= FREE_MONTHLY_SCAN_LIMIT;

    if (
      settings.offlineOnly ||
      isNativeWithoutApi ||
      hitFreeScanLimit ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      setScanStatusLabel('Running offline OCR & barcode scanner...');
      const offline = await runOfflineReceiptScan(
        dataUrl,
        settings.defaultReturnDays,
        settings.defaultWarrantyMonths
      );
      if (offline.merchantName) setMerchant(offline.merchantName);
      if (offline.itemName) setName(offline.itemName);
      if (offline.totalAmount > 0) setAmount(String(offline.totalAmount));
      setPurchaseDate(offline.purchaseDate);
      setCategory(offline.category);
      if (offline.serialNumber) setSerialNumber(offline.serialNumber);
      setReturnDeadline(offline.suggestedReturnDeadline);
      setWarrantyExpiry(offline.suggestedWarrantyExpiry);
      setNextRenewalDate(addMonthsISO(offline.purchaseDate, 1));
      setScanSuccessNote(
        hitFreeScanLimit
          ? `Free cloud AI limit reached (${FREE_MONTHLY_SCAN_LIMIT}/${FREE_MONTHLY_SCAN_LIMIT}). ${offline.note}`
          : offline.note
      );
      setScanning(false);
      setMode('manual');
      return;
    }

    setScanStatusLabel('Reading receipt with Gemini AI...');
    try {
      const [response, barcode] = await Promise.all([
        fetch(`${apiBase}/api/scan-receipt`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            defaultWarrantyMonths: settings.defaultWarrantyMonths,
            defaultReturnDays: settings.defaultReturnDays,
          }),
        }),
        decodeBarcodeFromImageUrl(dataUrl),
      ]);

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Could not scan receipt.');
      }

      const result = payload as ScannedReceiptResult;
      setMerchant(result.merchantName);
      setName(result.itemName);
      setAmount(result.totalAmount ? String(result.totalAmount) : '');
      setPurchaseDate(result.purchaseDate);
      setCategory(
        availableCategories.includes(result.category)
          ? result.category
          : CATEGORIES.includes(result.category)
          ? result.category
          : availableCategories[0] || 'Electronics'
      );
      setItemType(result.itemType);
      setBillingCycle(result.itemType === 'subscription' ? 'monthly' : 'one-off');
      setSerialNumber(result.serialNumber || barcode || '');
      setReturnDeadline(result.suggestedReturnDeadline);
      setWarrantyExpiry(result.suggestedWarrantyExpiry);
      setNextRenewalDate(addMonthsISO(result.purchaseDate, 1));
      setNotes(result.confidenceNote || '');
      setScanSuccessNote(
        `Detected ${result.merchantName} · Return by ${result.suggestedReturnDeadline} or Warranty until ${result.suggestedWarrantyExpiry}${
          barcode && !result.serialNumber ? ` · Barcode ${barcode}` : ''
        }`
      );
      onRecordAiScan?.();
      setMode('manual');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to process receipt image.';
      setScanError(message);
    } finally {
      setScanning(false);
    }
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setScanError('Please select a PNG, JPG, or WEBP receipt image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runReceiptScan(reader.result, file.type);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleScanSampleReceipt = async (path: string) => {
    setScanning(true);
    setScanError(null);
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error('Sample receipt could not be loaded.');
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Failed to read image'));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(blob);
      });
      await runReceiptScan(dataUrl, blob.type || 'image/jpeg');
    } catch (err: unknown) {
      setScanning(false);
      setScanError(err instanceof Error ? err.message : 'Sample scan failed.');
    }
  };

  const handlePresetTap = (preset: SubscriptionPreset) => {
    if (
      settings.proTier === 'free' &&
      userItemCount + addedPresetIds.length >= FREE_ITEM_LIMIT
    ) {
      handleClose();
      onUpgradeRequired?.(
        `Free plan supports up to ${FREE_ITEM_LIMIT} tracked items. Upgrade to VaultKeep Pro for unlimited items.`
      );
      return;
    }

    const today = todayISO();
    const newItem: VaultItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: preset.name,
      merchant: preset.merchant,
      amount: preset.amount,
      type: 'subscription',
      billingCycle: preset.billingCycle,
      category: preset.category,
      purchaseDate: today,
      nextRenewalDate: addMonthsISO(today, 1),
      cancelUrl: preset.cancelUrl,
      cancelGuide: preset.cancelGuide,
      status: 'active',
      accentColor: preset.accentColor,
      createdAt: new Date().toISOString(),
    };
    onAddItem(newItem);
    setAddedPresetIds((prev) => [...prev, preset.id]);
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number.parseFloat(amount);
    if (!name.trim() || !merchant.trim() || Number.isNaN(numericAmount)) return;

    if (!editingItem && settings.proTier === 'free' && userItemCount >= FREE_ITEM_LIMIT) {
      handleClose();
      onUpgradeRequired?.(
        `Free plan supports up to ${FREE_ITEM_LIMIT} tracked items. Upgrade to VaultKeep Pro for unlimited items.`
      );
      return;
    }

    const firstImg =
      receiptPreview ||
      attachments.find((att) => att.mimeType.startsWith('image/'))?.dataUrl;

    if (editingItem && onUpdateItem) {
      const sanitizedAmount = Math.max(0, numericAmount);
      const priceChanged = Math.abs(sanitizedAmount - editingItem.amount) > 0.009;
      const nextPriceHistory = priceChanged
        ? [
            ...(editingItem.priceHistory ?? []),
            { date: todayISO(), amount: editingItem.amount },
          ]
        : editingItem.priceHistory;

      const parsedReminder =
        reminderDaysBefore === '' ? undefined : Number.parseInt(reminderDaysBefore, 10);

      const updatedItem: VaultItem = {
        ...editingItem,
        name: name.trim(),
        merchant: merchant.trim(),
        amount: sanitizedAmount,
        currency: itemCurrency !== settings.currency ? itemCurrency : undefined,
        type: itemType,
        billingCycle: itemType === 'subscription' ? billingCycle : 'one-off',
        category,
        purchaseDate,
        nextRenewalDate: itemType === 'subscription' ? nextRenewalDate : undefined,
        reminderDaysBefore:
          parsedReminder !== undefined && !Number.isNaN(parsedReminder)
            ? parsedReminder
            : undefined,
        isFreeTrial: itemType === 'subscription' ? isFreeTrial : undefined,
        trialEndDate:
          itemType === 'subscription' && isFreeTrial ? trialEndDate : undefined,
        splitCount:
          itemType === 'subscription' && splitCount > 1 ? splitCount : undefined,
        cancelGuide:
          itemType === 'subscription' && cancelGuide.trim()
            ? cancelGuide.trim()
            : undefined,
        cancelUrl:
          itemType === 'subscription' && cancelUrl.trim()
            ? cancelUrl.trim()
            : undefined,
        priceHistory: nextPriceHistory,
        returnDeadline:
          itemType === 'return' || itemType === 'warranty' ? returnDeadline : undefined,
        warrantyExpiry:
          itemType === 'warranty' || itemType === 'return' ? warrantyExpiry : undefined,
        serialNumber: serialNumber.trim() || undefined,
        receiptImage: firstImg,
        attachments: attachments.length > 0 ? attachments : undefined,
        notes: notes.trim() || undefined,
      };
      onUpdateItem(updatedItem);
      handleClose();
      return;
    }

    const parsedReminder =
      reminderDaysBefore === '' ? undefined : Number.parseInt(reminderDaysBefore, 10);

    const newItem: VaultItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      merchant: merchant.trim(),
      amount: Math.max(0, numericAmount),
      currency: itemCurrency !== settings.currency ? itemCurrency : undefined,
      type: itemType,
      billingCycle: itemType === 'subscription' ? billingCycle : 'one-off',
      category,
      purchaseDate,
      nextRenewalDate: itemType === 'subscription' ? nextRenewalDate : undefined,
      reminderDaysBefore:
        parsedReminder !== undefined && !Number.isNaN(parsedReminder)
          ? parsedReminder
          : undefined,
      isFreeTrial: itemType === 'subscription' ? isFreeTrial : undefined,
      trialEndDate:
        itemType === 'subscription' && isFreeTrial ? trialEndDate : undefined,
      splitCount:
        itemType === 'subscription' && splitCount > 1 ? splitCount : undefined,
      cancelGuide:
        itemType === 'subscription' && cancelGuide.trim()
          ? cancelGuide.trim()
          : undefined,
      cancelUrl:
        itemType === 'subscription' && cancelUrl.trim()
          ? cancelUrl.trim()
          : undefined,
      returnDeadline:
        itemType === 'return' || itemType === 'warranty' ? returnDeadline : undefined,
      warrantyExpiry:
        itemType === 'warranty' || itemType === 'return' ? warrantyExpiry : undefined,
      serialNumber: serialNumber.trim() || undefined,
      receiptImage: firstImg,
      attachments: attachments.length > 0 ? attachments : undefined,
      status: 'active',
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    onAddItem(newItem);
    handleClose();
  };

  const handleManualReceiptAttach = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setAttachError(null);

    for (const file of files) {
      if (file.type === 'application/pdf') {
        if (file.size > 2 * 1024 * 1024) {
          setAttachError('PDF files must be under 2 MB for offline storage.');
          continue;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            const nextAtt: VaultAttachment = {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              mimeType: 'application/pdf',
              dataUrl: reader.result,
            };
            setAttachments((prev) => [...prev, nextAtt]);
          }
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = async () => {
          if (typeof reader.result === 'string') {
            const compressed = await compressReceiptImage(reader.result);
            const nextAtt: VaultAttachment = {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              mimeType: 'image/jpeg',
              dataUrl: compressed,
            };
            setReceiptPreview((prev) => prev || compressed);
            setAttachments((prev) => [...prev, nextAtt]);
          }
        };
        reader.readAsDataURL(file);
      }
    }
    e.target.value = '';
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add or scan vault item"
    >
      <div className="w-full max-h-[93%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEditing ? 'Edit Vault Item' : 'Add to VaultKeep'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Update pricing, coverage dates, serial number, or receipt'
                : 'Scan a receipt, pick a preset, or enter manually'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        {!isEditing && (
        <div className="px-4 pt-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setMode('scan')}
              className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                mode === 'scan'
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Smart Scan
            </button>
            <button
              type="button"
              onClick={() => setMode('presets')}
              className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                mode === 'presets'
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Popular Presets
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                mode === 'manual'
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Manual Entry
            </button>
          </div>
        </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {mode === 'scan' && (
            <div className="space-y-3.5">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`block rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/30'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 hover:border-[#0F766E]/60'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileInput}
                  className="sr-only"
                  disabled={scanning}
                />
                {scanning ? (
                  <div className="py-4 space-y-2.5">
                    <Loader2 className="h-8 w-8 text-[#0F766E] dark:text-teal-400 animate-spin mx-auto" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {scanStatusLabel}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Extracting merchant, total amount, purchase date &amp; barcode serials
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="mx-auto h-12 w-12 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shadow-xs">
                      <Camera className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Upload or drop receipt photo
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Auto-fills merchant, amount, date, barcode &amp; +{settings.defaultWarrantyMonths}mo warranty
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <FileUp className="h-3.5 w-3.5" />
                      <span>Choose Image</span>
                    </span>
                  </div>
                )}
              </label>

              <button
                type="button"
                disabled={scanning}
                onClick={() => setBarcodeModalOpen(true)}
                className="w-full min-h-[44px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 hover:border-[#0F766E] transition-colors"
              >
                <QrCode className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                <span>Scan Product Barcode / QR Code (100% Offline)</span>
              </button>

              {scanError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                  <span>Test AI Scanner Instantly</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  No receipt photo handy? Run a live extraction on a realistic UK receipt:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => handleScanSampleReceipt(SAMPLE_RECEIPT_PATHS.johnLewis)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F766E] transition-colors disabled:opacity-50"
                  >
                    John Lewis Receipt
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => handleScanSampleReceipt(SAMPLE_RECEIPT_PATHS.currysDyson)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F766E] transition-colors disabled:opacity-50"
                  >
                    Currys UK Receipt
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'presets' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap any subscription to add it directly.
                </p>
                {onOpenCsvImport && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenCsvImport();
                    }}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F766E] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Import CSV</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {POPULAR_PRESETS.map((preset) => {
                  const isAdded = addedPresetIds.includes(preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetTap(preset)}
                      className={`text-left rounded-2xl border p-3 transition-all active:scale-[0.98] ${
                        isAdded
                          ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/40'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="h-7 w-7 rounded-lg text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: preset.accentColor }}
                        >
                          {preset.shortCode}
                        </span>
                        {isAdded ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0F766E] dark:text-teal-400">
                            <Check className="h-3.5 w-3.5" />
                            Added
                          </span>
                        ) : (
                          <Plus className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-2">
                        {preset.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {formatMoney(preset.amount, settings.currency)} / mo
                      </p>
                    </button>
                  );
                })}
              </div>
              {addedPresetIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full min-h-[44px] rounded-2xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
                >
                  Done ({addedPresetIds.length} added)
                </button>
              )}
            </div>
          )}

          {mode === 'manual' && (
            <form id="vault-manual-form" onSubmit={handleManualSubmit} className="space-y-3.5">
              {scanSuccessNote && (
                <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-3 flex items-start gap-2 text-xs text-[#0F766E] dark:text-teal-300">
                  <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{scanSuccessNote}</span>
                </div>
              )}

              <div>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                  Item Category Type
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['warranty', 'return', 'subscription'] as ItemType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleTypeChange(t)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors capitalize ${
                        itemType === t
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Item or Plan Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      itemType === 'subscription'
                        ? 'e.g. Netflix Standard'
                        : 'e.g. Sony Bravia OLED TV'
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Merchant
                  </label>
                  <input
                    type="text"
                    required
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    placeholder="e.g. John Lewis"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                  />
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  <div className="col-span-3">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Amount ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Currency
                    </label>
                    <select
                      aria-label="Item currency"
                      value={itemCurrency}
                      onChange={(e) => setItemCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                    >
                      {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => (
                        <option key={code} value={code}>
                          {CURRENCIES[code].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {itemCurrency !== settings.currency &&
                  !Number.isNaN(Number.parseFloat(amount)) &&
                  Number.parseFloat(amount) > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums -mt-1">
                      Approx.{' '}
                      {formatMoney(
                        convertCurrencyAmount(
                          Number.parseFloat(amount),
                          itemCurrency,
                          settings.currency
                        ),
                        settings.currency
                      )}{' '}
                      in your {settings.currency} vault display currency
                    </p>
                  )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as VaultCategory)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                    >
                      {availableCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Purchase Date
                    </label>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => handlePurchaseDateChange(e.target.value)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                    />
                  </div>
                </div>

                {itemType === 'subscription' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          Billing Cycle
                        </label>
                        <select
                          value={billingCycle}
                          onChange={(e) =>
                            setBillingCycle(e.target.value as BillingCycle)
                          }
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        >
                          <option value="weekly">Weekly</option>
                          <option value="monthly">Monthly</option>
                          <option value="quarterly">Quarterly</option>
                          <option value="annual">Annual</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          {isFreeTrial ? 'Trial Ends On' : 'Next Renewal'}
                        </label>
                        <input
                          type="date"
                          value={isFreeTrial ? trialEndDate : nextRenewalDate}
                          onChange={(e) =>
                            isFreeTrial
                              ? setTrialEndDate(e.target.value)
                              : setNextRenewalDate(e.target.value)
                          }
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        />
                      </div>
                    </div>

                    {/* Free Trial & Split Cost Controls */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsFreeTrial((v) => !v)}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${
                          isFreeTrial
                            ? 'border-[#0F766E] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span>Free Trial</span>
                        <span>{isFreeTrial ? 'On' : 'Off'}</span>
                      </button>

                      <div>
                        <select
                          aria-label="Split subscription cost"
                          value={splitCount}
                          onChange={(e) => setSplitCount(Number(e.target.value))}
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        >
                          <option value={1}>Just me (100%)</option>
                          <option value={2}>Split 2 ways (50%)</option>
                          <option value={3}>Split 3 ways (33%)</option>
                          <option value={4}>Split 4 ways (25%)</option>
                        </select>
                      </div>
                    </div>

                    {splitCount > 1 && !Number.isNaN(Number.parseFloat(amount)) && (
                      <p className="text-[11px] text-[#0F766E] dark:text-teal-400 font-medium tabular-nums">
                        Your share: {formatMoney(Number.parseFloat(amount) / splitCount, settings.currency)}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        value={cancelGuide}
                        onChange={(e) => setCancelGuide(e.target.value)}
                        placeholder="Optional cancellation steps (e.g. Account → Billing → Cancel)"
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          Return Deadline (+{settings.defaultReturnDays}d)
                        </label>
                        <input
                          type="date"
                          value={returnDeadline}
                          onChange={(e) => setReturnDeadline(e.target.value)}
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          Warranty Expiry (+{settings.defaultWarrantyMonths}mo)
                        </label>
                        <input
                          type="date"
                          value={warrantyExpiry}
                          onChange={(e) => setWarrantyExpiry(e.target.value)}
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Serial / Barcode Number (Optional)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={serialNumber}
                          onChange={(e) => setSerialNumber(e.target.value)}
                          placeholder="e.g. SN-88291-UK"
                          className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                        />
                        <button
                          type="button"
                          onClick={() => setBarcodeModalOpen(true)}
                          className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:border-[#0F766E] shrink-0"
                        >
                          <QrCode className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                          <span>Scan</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1">
                    <Bell className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                    <span>Reminder Alert Timing</span>
                  </label>
                  <select
                    aria-label="Reminder alert lead time"
                    value={reminderDaysBefore}
                    onChange={(e) => setReminderDaysBefore(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
                  >
                    <option value="">
                      Auto default (2d trial/return · 3d renewal · 30d warranty)
                    </option>
                    <option value="0">On the deadline day (0 days before)</option>
                    <option value="1">1 day before deadline</option>
                    <option value="2">2 days before deadline</option>
                    <option value="3">3 days before deadline</option>
                    <option value="7">7 days before deadline</option>
                    <option value="14">14 days before deadline</option>
                    <option value="30">30 days before deadline</option>
                  </select>
                </div>

                <div className="space-y-2">
                  {(receiptPreview || attachments.length > 0) && (
                    <div className="space-y-1.5">
                      {receiptPreview && attachments.length === 0 && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 flex items-center gap-3 bg-slate-50 dark:bg-slate-900/50">
                          <img
                            src={receiptPreview}
                            alt="Attached receipt preview"
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                              Receipt image attached
                            </p>
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(undefined)}
                              className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              Remove photo
                            </button>
                          </div>
                        </div>
                      )}

                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 flex items-center gap-3 bg-slate-50 dark:bg-slate-900/50"
                        >
                          {att.mimeType.startsWith('image/') ? (
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="h-10 w-10 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                              PDF
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                              {att.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachments((prev) => {
                                  const next = prev.filter((p) => p.id !== att.id);
                                  if (att.dataUrl === receiptPreview) {
                                    setReceiptPreview(
                                      next.find((n) => n.mimeType.startsWith('image/'))?.dataUrl
                                    );
                                  }
                                  return next;
                                });
                              }}
                              className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {attachError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">
                      {attachError}
                    </p>
                  )}

                  <label className="min-h-[42px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 cursor-pointer hover:border-[#0F766E] transition-colors">
                    <FileUp className="h-3.5 w-3.5" />
                    <span>
                      {receiptPreview || attachments.length > 0
                        ? 'Add Another Photo or PDF Invoice'
                        : 'Attach Receipt Photos or PDF (Optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      multiple
                      onChange={handleManualReceiptAttach}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </form>
          )}
        </div>

        {mode === 'manual' && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vault-manual-form"
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
            >
              {isEditing ? 'Save Changes' : 'Save to Vault'}
            </button>
          </div>
        )}
      </div>
      <BarcodeScannerModal
        open={barcodeModalOpen}
        onClose={() => setBarcodeModalOpen(false)}
        onDetected={(code) => {
          setSerialNumber(code);
          setMode('manual');
          setScanSuccessNote(`Barcode scanned offline: ${code}`);
        }}
      />
    </div>
  );
}
