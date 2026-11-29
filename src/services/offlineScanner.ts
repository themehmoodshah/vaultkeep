import { BrowserMultiFormatReader } from '@zxing/browser';
import { createWorker } from 'tesseract.js';
import { addDaysISO, addMonthsISO, todayISO } from '../data/presets';
import type { VaultCategory } from '../types';

export interface OfflineScanOutcome {
  merchantName: string;
  itemName: string;
  totalAmount: number;
  purchaseDate: string;
  category: VaultCategory;
  serialNumber: string;
  suggestedReturnDeadline: string;
  suggestedWarrantyExpiry: string;
  barcodeDetected: string | null;
  ocrUsed: boolean;
  note: string;
}

interface NativeBarcodeDetectorResult {
  rawValue?: string;
}

interface NativeBarcodeDetectorConstructor {
  new (): {
    detect: (source: HTMLImageElement) => Promise<NativeBarcodeDetectorResult[]>;
  };
}

export async function decodeBarcodeFromImageUrl(
  dataUrl: string
): Promise<string | null> {
  // 1. Try native Chromium/Android WebView BarcodeDetector first if supported
  const maybeDetector = (
    window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
  ).BarcodeDetector;

  if (maybeDetector) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = dataUrl;
      });
      const detector = new maybeDetector();
      const codes = await detector.detect(img);
      const first = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
      if (first?.rawValue) {
        return first.rawValue.trim();
      }
    } catch {
      // Fall back cleanly to ZXing
    }
  }

  // 2. Pure-JS offline ZXing fallback
  try {
    const reader = new BrowserMultiFormatReader();
    const res = await reader.decodeFromImageUrl(dataUrl);
    const txt = res?.getText()?.trim();
    return txt || null;
  } catch {
    return null;
  }
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

function parseReceiptDate(text: string): string {
  // YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const ukMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2}|\d{2})\b/);
  if (ukMatch) {
    const [, d, m, yRaw] = ukMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // 12 Nov 2026
  const namedMatch = text.match(
    /\b(0?[1-9]|[12]\d|3[01])\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(20\d{2})\b/i
  );
  if (namedMatch) {
    const [, d, mon, y] = namedMatch;
    const mm = MONTH_MAP[mon.toLowerCase()];
    if (mm) return `${y}-${mm}-${d.padStart(2, '0')}`;
  }

  return todayISO();
}

function parseReceiptAmount(text: string): number {
  const lines = text.split(/\r?\n/);

  // Prefer explicit total lines
  for (const line of lines) {
    if (/(total|amount due|balance due|card payment|paid|grand total)/i.test(line)) {
      const m = line.match(/[£$€]?\s*(\d{1,5}(?:[.,]\d{2}))/);
      if (m) {
        const val = Number.parseFloat(m[1].replace(',', '.'));
        if (!Number.isNaN(val) && val > 0) return val;
      }
    }
  }

  // Fallback: largest currency-prefixed number
  const matches = Array.from(text.matchAll(/[£$€]\s*(\d{1,5}(?:[.,]\d{2}))/g));
  let maxVal = 0;
  for (const m of matches) {
    const val = Number.parseFloat(m[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > maxVal) maxVal = val;
  }
  return maxVal;
}

function parseReceiptMerchant(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/^\d+$/.test(l));

  for (const line of lines.slice(0, 6)) {
    if (/receipt|invoice|tax|vat|order|thank you|welcome/i.test(line)) continue;
    return line.replace(/[^a-zA-Z0-9 &'.-]/g, '').trim().slice(0, 40) || '';
  }
  return '';
}

function parseReceiptSerial(text: string): string {
  const m = text.match(/(?:serial|s\/n|sn|imei|order\s*#?|ref)\s*[:#-]?\s*([A-Z0-9-]{6,24})/i);
  return m?.[1]?.toUpperCase() || '';
}

function inferCategory(text: string): VaultCategory {
  const lower = text.toLowerCase();
  if (/(apple|macbook|iphone|ipad|currys|samsung|sony|laptop|monitor|earbuds|tv)/.test(lower)) {
    return 'Electronics';
  }
  if (/(dyson|john lewis|ikea|argos|fridge|vacuum|kettle|washer)/.test(lower)) {
    return 'Home & Appliances';
  }
  if (/(netflix|spotify|cinema|disney|playstation|xbox)/.test(lower)) {
    return 'Entertainment';
  }
  if (/(gym|puregym|boots|pharmacy|health|peloton)/.test(lower)) {
    return 'Fitness & Health';
  }
  if (/(zara|nike|adidas|asos|uniqlo|next|clothing|shoes)/.test(lower)) {
    return 'Retail & Fashion';
  }
  return 'Electronics';
}

export async function runOfflineReceiptScan(
  dataUrl: string,
  defaultReturnDays: number,
  defaultWarrantyMonths: number
): Promise<OfflineScanOutcome> {
  const barcode = await decodeBarcodeFromImageUrl(dataUrl);
  let ocrText = '';
  let ocrUsed = false;

  try {
    const worker = await createWorker('eng');
    const result = await worker.recognize(dataUrl);
    ocrText = result.data.text || '';
    ocrUsed = ocrText.trim().length > 0;
    await worker.terminate();
  } catch {
    ocrUsed = false;
  }

  const purchaseDate = ocrText ? parseReceiptDate(ocrText) : todayISO();
  const totalAmount = ocrText ? parseReceiptAmount(ocrText) : 0;
  const merchantName = ocrText ? parseReceiptMerchant(ocrText) : '';
  const ocrSerial = ocrText ? parseReceiptSerial(ocrText) : '';
  const serialNumber = barcode || ocrSerial;
  const category = ocrText ? inferCategory(ocrText) : 'Electronics';

  const noteParts: string[] = [];
  if (ocrUsed) {
    noteParts.push('On-device OCR extracted receipt details offline.');
  } else {
    noteParts.push(
      'Photo saved offline. On-device OCR engine caches on first online scan; enter any missing fields below.'
    );
  }
  if (barcode) {
    noteParts.push(`Barcode detected: ${barcode}`);
  }

  return {
    merchantName,
    itemName: merchantName ? `${merchantName} Purchase` : '',
    totalAmount,
    purchaseDate,
    category,
    serialNumber,
    suggestedReturnDeadline: addDaysISO(purchaseDate, defaultReturnDays),
    suggestedWarrantyExpiry: addMonthsISO(purchaseDate, defaultWarrantyMonths),
    barcodeDetected: barcode,
    ocrUsed,
    note: noteParts.join(' '),
  };
}
