import { useState } from 'react';
import { Crown, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { formatMoney, formatShortDate, getAmountInCurrency } from '../data/presets';
import type { CurrencyCode, ProTier, VaultItem } from '../types';

interface DossierModalProps {
  open: boolean;
  items: VaultItem[];
  currency: CurrencyCode;
  proTier: ProTier;
  onClose: () => void;
  onOpenProModal: () => void;
}

async function toInlineDataUrl(src?: string): Promise<string | undefined> {
  if (!src) return undefined;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return src;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : src);
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getItemProofImages(item: VaultItem): string[] {
  const unique = new Set<string>();
  if (item.receiptImage) unique.add(item.receiptImage);
  for (const att of item.attachments ?? []) {
    if (att.mimeType.startsWith('image/')) {
      unique.add(att.dataUrl);
    }
  }
  return Array.from(unique);
}

export function DossierModal({
  open,
  items,
  currency,
  proTier,
  onClose,
  onOpenProModal,
}: DossierModalProps) {
  const [downloading, setDownloading] = useState(false);

  if (!open) return null;

  const isPro = proTier !== 'free';

  const warrantyItems = items.filter(
    (item) =>
      item.status === 'active' &&
      (item.type === 'warranty' || item.type === 'return' || Boolean(item.warrantyExpiry))
  );

  const totalInsuredValue = warrantyItems.reduce(
    (sum, item) => sum + getAmountInCurrency(item, currency),
    0
  );
  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const totalProofPhotos = isPro
    ? warrantyItems.reduce((sum, item) => sum + getItemProofImages(item).length, 0)
    : 0;

  const handlePrint = () => {
    const previousTitle = document.title;
    const dateStamp = new Date().toISOString().slice(0, 10);
    document.title = `VaultKeep-Insurance-Dossier-${dateStamp}`;

    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('afterprint', restoreTitle);
    window.print();
    window.setTimeout(restoreTitle, 1500);
  };

  const handleDownloadHtml = async () => {
    setDownloading(true);
    try {
      const itemsWithImages = await Promise.all(
        warrantyItems.map(async (item) => {
          if (!isPro) return { ...item, embeddedReceipts: [] as string[] };
          const rawImages = getItemProofImages(item);
          const embeddedReceipts = (
            await Promise.all(rawImages.map((src) => toInlineDataUrl(src)))
          ).filter((src): src is string => Boolean(src));
          return {
            ...item,
            embeddedReceipts,
          };
        })
      );

      const rowsHtml = itemsWithImages
        .map(
          (item) => `
          <tr>
            <td><strong>${escapeHtml(item.name)}</strong><br/><span style="color:#64748b;font-size:12px;">${escapeHtml(item.merchant)} · ${escapeHtml(item.category)}</span></td>
            <td style="font-family:monospace;">${escapeHtml(item.serialNumber || 'Not recorded')}</td>
            <td>${escapeHtml(formatShortDate(item.purchaseDate))}</td>
            <td>${escapeHtml(formatShortDate(item.warrantyExpiry || item.returnDeadline))}</td>
            <td style="text-align:right;font-weight:600;">${escapeHtml(formatMoney(item.amount, item.currency ?? currency))}</td>
          </tr>`
        )
        .join('');

      const receiptsHtml = isPro
        ? itemsWithImages
            .filter((i) => i.embeddedReceipts.length > 0)
            .map(
              (item) => `
              <div style="page-break-inside:avoid;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-top:16px;">
                <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(item.name)} — ${escapeHtml(item.merchant)}</div>
                <div style="font-size:12px;color:#475569;margin-bottom:12px;">Serial: ${escapeHtml(item.serialNumber || 'N/A')} · Value: ${escapeHtml(formatMoney(item.amount, currency))} · ${item.embeddedReceipts.length} photo(s)</div>
                ${item.embeddedReceipts
                  .map(
                    (imgSrc, idx) =>
                      `<img src="${imgSrc}" alt="Receipt ${idx + 1} for ${escapeHtml(item.name)}" style="max-width:340px;width:100%;border-radius:8px;border:1px solid #e2e8f0;margin-top:8px;display:block;" />`
                  )
                  .join('')}
              </div>`
            )
            .join('')
        : '<p style="color:#64748b;font-size:13px;">Standard Free ledger export. Upgrade to VaultKeep Pro to embed full receipt proof-of-purchase photos inside exported dossiers.</p>';

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>VaultKeep Insurance & Warranty Dossier</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 860px; margin: 40px auto; padding: 0 24px; line-height: 1.5; }
    h1 { margin: 0 0 4px 0; font-size: 24px; color: #0F766E; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
    .summary { display: flex; gap: 24px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; }
    .summary div strong { display: block; font-size: 20px; color: #0f172a; }
    .summary div span { font-size: 12px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; font-size: 13px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; font-weight: 600; color: #475569; font-size: 12px; }
  </style>
</head>
<body>
  <h1>VaultKeep Insurance &amp; Warranty Dossier</h1>
  <div class="meta">Generated on ${escapeHtml(generatedOn)} · ${warrantyItems.length} insured assets documented</div>
  <div class="summary">
    <div><span>Total Insured Value</span><strong>${escapeHtml(formatMoney(totalInsuredValue, currency))}</strong></div>
    <div><span>Active Warranties &amp; Assets</span><strong>${warrantyItems.length}</strong></div>
    <div><span>Proofs of Purchase Attached</span><strong>${itemsWithImages.reduce((sum, i) => sum + i.embeddedReceipts.length, 0)}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Asset &amp; Merchant</th>
        <th>Serial Number</th>
        <th>Purchased</th>
        <th>Coverage Expiry</th>
        <th style="text-align:right;">Value</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="5">No active warranties recorded.</td></tr>'}
    </tbody>
  </table>
  <h2 style="font-size:16px;margin-top:32px;">Attached Receipts &amp; Proof of Purchase</h2>
  ${receiptsHtml || '<p style="color:#64748b;font-size:13px;">No receipt photos attached yet.</p>'}
</body>
</html>`;

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vaultkeep-insurance-dossier-${new Date().toISOString().slice(0, 10)}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="print-reset-wrapper absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Insurance and Warranty Dossier Report"
    >
      <div className="w-full max-h-[92%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden print-only-dossier">
        <div className="no-print flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Insurance &amp; Warranty Dossier
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Printable PDF &amp; downloadable asset ledger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close dossier report"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Screen View (Mobile Vault Cards) */}
        <div className="print:hidden flex-1 overflow-y-auto p-4 space-y-4">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Documented Value
              </span>
              <span className="text-xs text-[#0F766E] dark:text-teal-400 font-semibold tabular-nums">
                {warrantyItems.length} {warrantyItems.length === 1 ? 'asset' : 'assets'}
              </span>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {formatMoney(totalInsuredValue, currency)}
            </div>
          </div>

          {warrantyItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No active warranties or insured purchases in your vault yet. Add electronics or appliances to populate your dossier.
            </div>
          ) : (
            <div className="space-y-3">
              {warrantyItems.map((item) => {
                const proofImages = isPro ? getItemProofImages(item) : [];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.merchant} · Purchased {formatShortDate(item.purchaseDate)}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatMoney(item.amount, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      <span>
                        Serial:{' '}
                        <span className="font-mono-num text-slate-900 dark:text-slate-200">
                          {item.serialNumber || 'Not recorded'}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Expires {formatShortDate(item.warrantyExpiry || item.returnDeadline)}
                      </span>
                    </div>

                    {proofImages.length > 0 && isPro && (
                      <div className="pt-1 space-y-1.5">
                        <img
                          src={proofImages[0]}
                          alt={`Proof of purchase for ${item.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-40 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                        />
                        {proofImages.length > 1 && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            +{proofImages.length - 1} additional proof photo
                            {proofImages.length - 1 === 1 ? '' : 's'} included in PDF &amp; export
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {!isPro && (
                <div className="rounded-2xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                      <span>Full Photo Dossier</span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Upgrade to embed receipt proof photos inside printed &amp; exported reports.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProModal();
                    }}
                    className="shrink-0 min-h-[36px] px-3 rounded-xl bg-[#0F766E] text-white text-[11px] font-semibold hover:bg-[#0d655e] transition-colors"
                  >
                    Go Pro
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dedicated Full-Page Print / PDF Summary Layout */}
        <div className="hidden print:block text-slate-900 bg-white space-y-6">
          <div className="flex items-start justify-between border-b-2 border-[#0F766E] pb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  VaultKeep Insurance &amp; Warranty Dossier
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Generated on {generatedOn} · On-device encrypted asset ledger
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                {isPro ? 'Pro Full Photo Dossier' : 'Standard Ledger'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Total Insured Value
              </div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {formatMoney(totalInsuredValue, currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Active Assets
              </div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {warrantyItems.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Proofs of Purchase
              </div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {isPro ? totalProofPhotos : 'Pro only'}
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 mb-2">
              Documented Assets &amp; Coverage Schedule
            </h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-left text-[11px] font-semibold text-slate-700">
                  <th className="py-2 px-2.5">Asset &amp; Merchant</th>
                  <th className="py-2 px-2.5">Category</th>
                  <th className="py-2 px-2.5">Serial Number</th>
                  <th className="py-2 px-2.5">Purchased</th>
                  <th className="py-2 px-2.5">Coverage Expiry</th>
                  <th className="py-2 px-2.5 text-right">Insured Value</th>
                </tr>
              </thead>
              <tbody>
                {warrantyItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 px-2.5 text-center text-slate-500">
                      No active warranties or insured purchases recorded.
                    </td>
                  </tr>
                ) : (
                  warrantyItems.map((item) => (
                    <tr
                      key={item.id}
                      className="print-avoid-break border-b border-slate-200 align-top"
                    >
                      <td className="py-2.5 px-2.5">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-600">{item.merchant}</div>
                        {item.notes && (
                          <div className="text-[10px] text-slate-500 mt-0.5">{item.notes}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-700">{item.category}</td>
                      <td className="py-2.5 px-2.5 font-mono-num text-slate-800">
                        {item.serialNumber || 'Not recorded'}
                      </td>
                      <td className="py-2.5 px-2.5 tabular-nums text-slate-700">
                        {formatShortDate(item.purchaseDate)}
                      </td>
                      <td className="py-2.5 px-2.5 tabular-nums text-slate-700">
                        {formatShortDate(item.warrantyExpiry || item.returnDeadline)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(item.amount, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="pt-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 mb-2">
              Attached Receipts &amp; Proof of Purchase
            </h2>
            {!isPro ? (
              <p className="text-xs text-slate-600 border border-slate-200 rounded-lg p-3 bg-slate-50">
                Standard Free ledger summary. Upgrade to VaultKeep Pro to embed full receipt and serial-plate photos directly in printed PDF dossiers.
              </p>
            ) : totalProofPhotos === 0 ? (
              <p className="text-xs text-slate-600">
                No receipt photos attached to active insured items yet.
              </p>
            ) : (
              <div className="space-y-4">
                {warrantyItems.map((item) => {
                  const proofImages = getItemProofImages(item);
                  const pdfCount = (item.attachments ?? []).filter(
                    (a) => a.mimeType === 'application/pdf'
                  ).length;
                  if (proofImages.length === 0 && pdfCount === 0) return null;
                  return (
                    <div
                      key={item.id}
                      className="print-avoid-break rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {item.name} — {item.merchant}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Serial: {item.serialNumber || 'N/A'} · Purchased{' '}
                            {formatShortDate(item.purchaseDate)}
                            {pdfCount > 0
                              ? ` · ${pdfCount} PDF document${pdfCount === 1 ? '' : 's'} archived in vault`
                              : ''}
                          </div>
                        </div>
                        <div className="text-xs font-bold tabular-nums text-slate-900">
                          {formatMoney(item.amount, currency)}
                        </div>
                      </div>
                      {proofImages.length > 0 && (
                        <div className="grid grid-cols-2 gap-3">
                          {proofImages.map((imgSrc, idx) => (
                            <img
                              key={`${item.id}-proof-${idx}`}
                              src={imgSrc}
                              alt={`Proof of purchase ${idx + 1} for ${item.name}`}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-56 object-contain rounded-lg border border-slate-200 bg-slate-50"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="no-print px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            disabled={warrantyItems.length === 0}
            aria-label="Print or save PDF summary of insurance dossier"
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <Printer className="h-4 w-4" />
            <span>Print / Save PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            disabled={warrantyItems.length === 0 || downloading}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#0d655e] disabled:opacity-40 transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloading
                ? 'Preparing Dossier...'
                : isPro
                ? 'Download Full Dossier'
                : 'Download Ledger'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
