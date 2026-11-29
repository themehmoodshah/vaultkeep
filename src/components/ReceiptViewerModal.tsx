import { useEffect, useState, type ChangeEvent } from 'react';
import {
  CalendarPlus,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileImage,
  FileText,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatMoney,
  formatShortDate,
  getUserShareAmount,
  getUserShareInCurrency,
  todayISO,
} from '../data/presets';
import type {
  ClaimInfo,
  CurrencyCode,
  ItemStatus,
  VaultAttachment,
  VaultItem,
} from '../types';
import { downloadCalendarReminder, getItemDeadlineInfo } from '../utils/calendar';
import { compressReceiptImage } from '../utils/imageCompress';

interface ReceiptViewerModalProps {
  item: VaultItem | null;
  currency: CurrencyCode;
  onClose: () => void;
  onAddAttachment: (itemId: string, attachment: VaultAttachment) => void;
  onRemoveAttachment: (itemId: string, attachmentId: string) => void;
  onEditItem: (item: VaultItem) => void;
  onSaveClaim?: (itemId: string, claimInfo: ClaimInfo, nextStatus: ItemStatus) => void;
}

export function ReceiptViewerModal({
  item,
  currency,
  onClose,
  onAddAttachment,
  onRemoveAttachment,
  onEditItem,
  onSaveClaim,
}: ReceiptViewerModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [calendarAdded, setCalendarAdded] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [claimFormOpen, setClaimFormOpen] = useState(false);
  const [claimRef, setClaimRef] = useState('');
  const [claimStatusLabel, setClaimStatusLabel] =
    useState<ClaimInfo['statusLabel']>('Submitted');
  const [claimOutcome, setClaimOutcome] = useState<'claimed' | 'returned' | 'active'>(
    'claimed'
  );
  const [claimNotes, setClaimNotes] = useState('');

  useEffect(() => {
    if (!item) return;
    setClaimFormOpen(false);
    setClaimRef(item.claimInfo?.referenceNumber ?? '');
    setClaimStatusLabel(item.claimInfo?.statusLabel ?? 'Submitted');
    setClaimOutcome(
      item.status === 'returned'
        ? 'returned'
        : item.status === 'claimed'
        ? 'claimed'
        : item.type === 'return'
        ? 'returned'
        : 'claimed'
    );
    setClaimNotes(item.claimInfo?.notes ?? '');
  }, [item]);

  if (!item) return null;
  const deadlineInfo = getItemDeadlineInfo(item);

  const imageAttachments: VaultAttachment[] = [];
  const seenUrls = new Set<string>();
  if (item.receiptImage) {
    seenUrls.add(item.receiptImage);
    imageAttachments.push({
      id: 'primary-receipt',
      name: 'Receipt Photo',
      mimeType: 'image/jpeg',
      dataUrl: item.receiptImage,
    });
  }
  for (const att of item.attachments ?? []) {
    if (att.mimeType.startsWith('image/') && !seenUrls.has(att.dataUrl)) {
      seenUrls.add(att.dataUrl);
      imageAttachments.push(att);
    }
  }
  const pdfAttachments = (item.attachments ?? []).filter(
    (att) => att.mimeType === 'application/pdf'
  );

  const safeIndex = Math.min(selectedImageIndex, Math.max(0, imageAttachments.length - 1));
  const activeImage = imageAttachments[safeIndex];

  const handleCopySerial = async () => {
    if (!item.serialNumber) return;
    try {
      await navigator.clipboard.writeText(item.serialNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadNotice(null);

    for (const file of files) {
      if (file.type === 'application/pdf') {
        if (file.size > 2 * 1024 * 1024) {
          setUploadNotice('PDF invoices must be under 2 MB for offline device storage.');
          continue;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onAddAttachment(item.id, {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              mimeType: 'application/pdf',
              dataUrl: reader.result,
            });
          }
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = async () => {
          if (typeof reader.result === 'string') {
            const compressed = await compressReceiptImage(reader.result);
            setImageError(false);
            onAddAttachment(item.id, {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              mimeType: 'image/jpeg',
              dataUrl: compressed,
            });
          }
        };
        reader.readAsDataURL(file);
      }
    }
    e.target.value = '';
  };

  const itemCurrency = item.currency ?? currency;
  const userShare = getUserShareAmount(item);
  const convertedShare = getUserShareInCurrency(item, currency);

  return (
    <div
      className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt details for ${item.name}`}
    >
      <div className="w-full max-h-[90%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0 pr-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {item.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {item.merchant} ·{' '}
              <span className="tabular-nums">{formatMoney(userShare, itemCurrency)}</span>
              {itemCurrency !== currency
                ? ` (≈ ${formatMoney(convertedShare, currency)})`
                : ''}
              {item.splitCount && item.splitCount > 1
                ? ` (1/${item.splitCount} of ${formatMoney(item.amount, itemCurrency)})`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close receipt viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeImage && !imageError ? (
            <div className="space-y-2">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <div className={zoomed ? 'overflow-auto max-h-96' : 'overflow-hidden max-h-72'}>
                  <img
                    src={activeImage.dataUrl}
                    alt={`Receipt ${safeIndex + 1} for ${item.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className={`w-full object-contain transition-transform duration-200 ${
                      zoomed ? 'scale-150 origin-top' : 'scale-100'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="absolute bottom-2.5 right-2.5 min-h-[40px] px-3 rounded-xl bg-slate-900/80 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-slate-900 transition-colors"
                >
                  {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  <span>{zoomed ? 'Reset' : 'Zoom'}</span>
                </button>
              </div>

              {imageAttachments.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {imageAttachments.map((img, idx) => (
                    <div key={img.id} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedImageIndex(idx);
                          setZoomed(false);
                        }}
                        className={`h-14 w-14 rounded-xl overflow-hidden border-2 transition-all ${
                          idx === safeIndex
                            ? 'border-[#0F766E]'
                            : 'border-slate-200 dark:border-slate-700 opacity-70'
                        }`}
                      >
                        <img
                          src={img.dataUrl}
                          alt={img.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      {img.id !== 'primary-receipt' && (
                        <button
                          type="button"
                          onClick={() => onRemoveAttachment(item.id, img.id)}
                          aria-label={`Remove ${img.name}`}
                          className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-6 text-center space-y-2.5">
              <div className="mx-auto h-11 w-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
                <FileImage className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No receipt photo attached
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attach multiple photos or PDF invoices to include in your vault.
                </p>
              </div>
            </div>
          )}

          {uploadNotice && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{uploadNotice}</p>
          )}

          {/* PDF Invoices */}
          {pdfAttachments.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Attached PDF Invoices ({pdfAttachments.length})
              </p>
              {pdfAttachments.map((pdf) => (
                <div
                  key={pdf.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {pdf.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={pdf.dataUrl}
                      download={pdf.name}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Save PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(item.id, pdf.id)}
                      aria-label={`Remove ${pdf.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <span className="text-slate-500 dark:text-slate-400 block">Purchase Date</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 block">
                {formatShortDate(item.purchaseDate)}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <span className="text-slate-500 dark:text-slate-400 block">
                {item.type === 'subscription'
                  ? item.isFreeTrial
                    ? 'Free Trial Ends'
                    : 'Next Renewal'
                  : item.type === 'return'
                  ? 'Return By'
                  : 'Warranty Expiry'}
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 block">
                {formatShortDate(
                  item.type === 'subscription'
                    ? item.isFreeTrial && item.trialEndDate
                      ? item.trialEndDate
                      : item.nextRenewalDate
                    : item.type === 'return'
                    ? item.returnDeadline
                    : item.warrantyExpiry
                )}
              </span>
            </div>
          </div>

          {item.priceHistory && item.priceHistory.length > 0 && (
            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                <span>Price Change Log</span>
              </div>
              <div className="space-y-1 text-[11px] text-amber-800 dark:text-amber-200 tabular-nums">
                {item.priceHistory.map((entry, idx) => (
                  <p key={`${entry.date}-${idx}`}>
                    {formatShortDate(entry.date)}: Previously {formatMoney(entry.amount, currency)} → Now {formatMoney(item.amount, currency)}
                  </p>
                ))}
              </div>
            </div>
          )}

          {item.serialNumber && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Serial / Reference Number
                </span>
                <span className="text-xs font-mono-num font-medium text-slate-900 dark:text-slate-100 truncate block">
                  {item.serialNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopySerial}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}

          {(item.cancelGuide || item.cancelUrl) && (
            <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-900 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                How to Cancel
              </p>
              {item.cancelGuide && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.cancelGuide}
                </p>
              )}
              {item.cancelUrl && (
                <a
                  href={item.cancelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-teal-300 hover:underline"
                >
                  <span>Open Official Manage Page</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          {item.notes && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                <span>Coverage Note</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.notes}
              </p>
            </div>
          )}

          {(item.type === 'warranty' || item.type === 'return' || item.claimInfo) &&
            onSaveClaim && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <ClipboardCheck className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                    <span>Warranty Claim / Return RMA</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClaimFormOpen((v) => !v)}
                    className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                  >
                    {claimFormOpen
                      ? 'Close'
                      : item.claimInfo
                      ? 'Update Claim'
                      : 'Log Claim / RMA'}
                  </button>
                </div>

                {item.claimInfo && !claimFormOpen && (
                  <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-md bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] dark:text-teal-300">
                        {item.claimInfo.statusLabel}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Updated {formatShortDate(item.claimInfo.updatedAt)}
                      </span>
                    </div>
                    {item.claimInfo.referenceNumber && (
                      <p className="text-[11px] font-mono-num text-slate-800 dark:text-slate-200">
                        Ref / RMA: {item.claimInfo.referenceNumber}
                      </p>
                    )}
                    {item.claimInfo.notes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.claimInfo.notes}
                      </p>
                    )}
                  </div>
                )}

                {claimFormOpen && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={claimRef}
                        onChange={(e) => setClaimRef(e.target.value)}
                        placeholder="RMA / Claim Ref #"
                        aria-label="Claim or RMA reference number"
                        className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                      />
                      <select
                        aria-label="Claim progress status"
                        value={claimStatusLabel}
                        onChange={(e) =>
                          setClaimStatusLabel(e.target.value as ClaimInfo['statusLabel'])
                        }
                        className="min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Submitted">Submitted</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Approved / Refunded">Approved / Refunded</option>
                      </select>
                    </div>
                    <select
                      aria-label="Item vault status"
                      value={claimOutcome}
                      onChange={(e) =>
                        setClaimOutcome(
                          e.target.value as 'claimed' | 'returned' | 'active'
                        )
                      }
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="claimed">Mark item as Warranty Claimed</option>
                      <option value="returned">Mark item as Returned / Refunded</option>
                      <option value="active">Keep item Active</option>
                    </select>
                    <input
                      type="text"
                      value={claimNotes}
                      onChange={(e) => setClaimNotes(e.target.value)}
                      placeholder="Optional tracking or courier note..."
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveClaim(
                          item.id,
                          {
                            referenceNumber: claimRef.trim() || undefined,
                            statusLabel: claimStatusLabel,
                            updatedAt: todayISO(),
                            notes: claimNotes.trim() || undefined,
                          },
                          claimOutcome
                        );
                        setClaimFormOpen(false);
                      }}
                      className="w-full min-h-[38px] rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
                    >
                      Save Claim Update
                    </button>
                  </div>
                )}
              </div>
            )}

          {deadlineInfo && (
            <button
              type="button"
              onClick={() => {
                if (downloadCalendarReminder(item)) {
                  setCalendarAdded(true);
                  setTimeout(() => setCalendarAdded(false), 2500);
                }
              }}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {calendarAdded ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Calendar Reminder Downloaded (.ics)</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                  <span>Add Deadline Reminder to Calendar (.ics)</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditItem(item);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
          <label className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Add Photo / PDF</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
