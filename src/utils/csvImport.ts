import {
  POPULAR_PRESETS,
  addDaysISO,
  addMonthsISO,
  advanceDateByCycle,
  todayISO,
} from '../data/presets';
import type {
  BillingCycle,
  CurrencyCode,
  VaultCategory,
  VaultItem,
} from '../types';

export interface DetectedCsvSubscription {
  key: string;
  name: string;
  merchant: string;
  amount: number;
  currency: CurrencyCode;
  billingCycle: Exclude<BillingCycle, 'one-off'>;
  category: VaultCategory;
  lastChargeDate: string;
  nextRenewalDate: string;
  occurrences: number;
  cancelUrl?: string;
  cancelGuide?: string;
  accentColor?: string;
  alreadyInVault: boolean;
  confidence: 'high' | 'medium';
}

interface MerchantRule {
  keywords: string[];
  name: string;
  merchant: string;
  category: VaultCategory;
  accentColor: string;
  cancelUrl?: string;
  cancelGuide?: string;
}

const EXTRA_MERCHANT_RULES: MerchantRule[] = [
  {
    keywords: ['google one', 'google storage'],
    name: 'Google One',
    merchant: 'Google',
    category: 'Cloud & Storage',
    accentColor: '#2563EB',
    cancelUrl: 'https://one.google.com/settings',
    cancelGuide: 'Google One → Settings → Cancel membership.',
  },
  {
    keywords: ['dropbox'],
    name: 'Dropbox Plus',
    merchant: 'Dropbox',
    category: 'Cloud & Storage',
    accentColor: '#0061FF',
    cancelUrl: 'https://www.dropbox.com/account/plan',
    cancelGuide: 'Account → Plan → Cancel plan.',
  },
  {
    keywords: ['notion'],
    name: 'Notion Plus',
    merchant: 'Notion',
    category: 'Productivity',
    accentColor: '#1E293B',
    cancelUrl: 'https://www.notion.so/my-account',
    cancelGuide: 'Settings & Members → Billing → Downgrade.',
  },
  {
    keywords: ['xbox', 'game pass'],
    name: 'Xbox Game Pass',
    merchant: 'Microsoft Xbox',
    category: 'Entertainment',
    accentColor: '#107C10',
    cancelUrl: 'https://account.microsoft.com/services',
    cancelGuide: 'Microsoft Account → Services & Subscriptions → Manage.',
  },
  {
    keywords: ['audible'],
    name: 'Audible Membership',
    merchant: 'Audible',
    category: 'Entertainment',
    accentColor: '#F97316',
    cancelUrl: 'https://www.audible.co.uk/account/overview',
    cancelGuide: 'Account Details → Cancel Membership.',
  },
  {
    keywords: ['strava'],
    name: 'Strava Subscription',
    merchant: 'Strava',
    category: 'Fitness & Health',
    accentColor: '#EA580C',
    cancelUrl: 'https://www.strava.com/settings/membership',
    cancelGuide: 'Settings → My Account → Cancel Subscription.',
  },
  {
    keywords: ['peloton'],
    name: 'Peloton Membership',
    merchant: 'Peloton',
    category: 'Fitness & Health',
    accentColor: '#18181B',
  },
  {
    keywords: ['vodafone', 'ee limited', 'o2 uk', 'three uk', 'giffgaff', 'sky mobile', 'bt group', 'virgin media'],
    name: 'Mobile / Broadband Plan',
    merchant: 'Telecom Provider',
    category: 'Other',
    accentColor: '#0F766E',
  },
  {
    keywords: ['admiral', 'aviva', 'direct line', 'axa', 'hastings'],
    name: 'Insurance Policy',
    merchant: 'Insurance Provider',
    category: 'Other',
    accentColor: '#0369A1',
  },
];

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const commaCount = (headerLine.match(/,/g) ?? []).length;
  const semiCount = (headerLine.match(/;/g) ?? []).length;
  const tabCount = (headerLine.match(/\t/g) ?? []).length;
  if (semiCount > commaCount && semiCount >= tabCount) return ';';
  if (tabCount > commaCount && tabCount > semiCount) return '\t';
  return ',';
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = raw.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    if (Number(month) <= 12) return `${year}-${month}-${day}`;
    return `${year}-${day}-${month}`;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return todayISO();
}

function parseAmountWithSign(raw: string): { value: number; isNegative: boolean } | null {
  const cleaned = raw.replace(/[£$€,\sA-Za-z]/g, '');
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  if (Number.isNaN(num) || num === 0) return null;
  return { value: Math.abs(num), isNegative: num < 0 };
}

function inferCurrency(rawCurrency: string | undefined, rawAmount: string, fallback: CurrencyCode): CurrencyCode {
  const code = rawCurrency?.trim().toUpperCase();
  if (code === 'GBP' || code === 'USD' || code === 'EUR' || code === 'CAD' || code === 'AUD') {
    return code;
  }
  if (rawAmount.includes('£')) return 'GBP';
  if (rawAmount.includes('€')) return 'EUR';
  if (rawAmount.includes('CA$')) return 'CAD';
  if (rawAmount.includes('A$')) return 'AUD';
  if (rawAmount.includes('$')) return 'USD';
  return fallback;
}

function cleanMerchantLabel(rawDesc: string): string {
  return rawDesc
    .replace(/\b(DIRECT DEBIT|CARD PAYMENT|RECURRING|VISA|MASTERCARD|POS|WWW\.|\.COM|\.CO\.UK)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 36);
}

function matchKnownMerchant(description: string): {
  name: string;
  merchant: string;
  category: VaultCategory;
  accentColor?: string;
  cancelUrl?: string;
  cancelGuide?: string;
  matched: boolean;
} {
  const lower = description.toLowerCase();

  for (const preset of POPULAR_PRESETS) {
    const merchantKey = preset.merchant.toLowerCase().replace(' uk', '').trim();
    const shortName = preset.name.toLowerCase().split(' ')[0];
    if (
      lower.includes(merchantKey) ||
      (shortName.length >= 4 && lower.includes(shortName)) ||
      (preset.id === 'icloud' && (lower.includes('icloud') || lower.includes('apple.com/bill'))) ||
      (preset.id === 'chatgpt' && (lower.includes('openai') || lower.includes('chatgpt'))) ||
      (preset.id === 'm365' && lower.includes('microsoft 365')) ||
      (preset.id === 'psplus' && lower.includes('playstation'))
    ) {
      return {
        name: preset.name,
        merchant: preset.merchant,
        category: preset.category,
        accentColor: preset.accentColor,
        cancelUrl: preset.cancelUrl,
        cancelGuide: preset.cancelGuide,
        matched: true,
      };
    }
  }

  for (const rule of EXTRA_MERCHANT_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const cleaned = cleanMerchantLabel(description);
      return {
        name: rule.name,
        merchant: rule.merchant === 'Telecom Provider' || rule.merchant === 'Insurance Provider'
          ? cleaned || rule.merchant
          : rule.merchant,
        category: rule.category,
        accentColor: rule.accentColor,
        cancelUrl: rule.cancelUrl,
        cancelGuide: rule.cancelGuide,
        matched: true,
      };
    }
  }

  const fallback = cleanMerchantLabel(description) || description.slice(0, 32);
  return {
    name: fallback,
    merchant: fallback,
    category: 'Other',
    matched: false,
  };
}

function inferCadence(dates: string[]): Exclude<BillingCycle, 'one-off'> {
  if (dates.length < 2) return 'monthly';
  const sorted = [...dates].sort();
  const diffs: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = new Date(`${sorted[i - 1]}T00:00:00`).getTime();
    const curr = new Date(`${sorted[i]}T00:00:00`).getTime();
    const days = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
    if (days > 0) diffs.push(days);
  }
  if (diffs.length === 0) return 'monthly';
  const avg = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  if (avg <= 10) return 'weekly';
  if (avg >= 75 && avg <= 110) return 'quarterly';
  if (avg >= 330) return 'annual';
  return 'monthly';
}

function computeUpcomingRenewal(
  lastDate: string,
  cycle: Exclude<BillingCycle, 'one-off'>
): string {
  const today = todayISO();
  let candidate = advanceDateByCycle(lastDate, cycle);
  let guard = 0;
  while (candidate < today && guard < 120) {
    candidate = advanceDateByCycle(candidate, cycle);
    guard += 1;
  }
  return candidate;
}

export function parseBankCsv(
  csvText: string,
  defaultCurrency: CurrencyCode,
  existingItems: VaultItem[]
): DetectedCsvSubscription[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());

  const dateIdx = headers.findIndex((h) =>
    ['date', 'transaction date', 'posted date', 'started date', 'created'].some((k) =>
      h.includes(k)
    )
  );
  const descIdx = headers.findIndex((h) =>
    ['description', 'merchant', 'name', 'payee', 'narrative', 'details', 'title'].some(
      (k) => h.includes(k)
    )
  );
  const amountIdx = headers.findIndex((h) =>
    ['amount', 'debit', 'value', 'cost', 'price', 'total'].some((k) => h.includes(k))
  );
  const currencyIdx = headers.findIndex((h) => h.includes('currency'));

  if (descIdx === -1 || amountIdx === -1) {
    return [];
  }

  interface ParsedRow {
    date: string;
    description: string;
    amount: number;
    isNegative: boolean;
    currency: CurrencyCode;
  }

  const rows: ParsedRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const rawDesc = cells[descIdx] ?? '';
    const rawAmt = cells[amountIdx] ?? '';
    const parsedAmt = parseAmountWithSign(rawAmt);
    if (!rawDesc || !parsedAmt) continue;

    rows.push({
      date: dateIdx >= 0 && cells[dateIdx] ? normalizeDate(cells[dateIdx]) : todayISO(),
      description: rawDesc,
      amount: parsedAmt.value,
      isNegative: parsedAmt.isNegative,
      currency: inferCurrency(
        currencyIdx >= 0 ? cells[currencyIdx] : undefined,
        rawAmt,
        defaultCurrency
      ),
    });
  }

  // If the CSV mixes negative charges and positive income (e.g. Monzo/Revolut), keep only negative charges
  const hasNegativeCharges = rows.some((r) => r.isNegative);
  const hasPositiveAmounts = rows.some((r) => !r.isNegative);
  const chargeRows =
    hasNegativeCharges && hasPositiveAmounts ? rows.filter((r) => r.isNegative) : rows;

  const grouped = new Map<
    string,
    {
      match: ReturnType<typeof matchKnownMerchant>;
      amounts: number[];
      dates: string[];
      currency: CurrencyCode;
    }
  >();

  for (const row of chargeRows) {
    const match = matchKnownMerchant(row.description);
    const groupKey = match.matched
      ? match.name.toLowerCase()
      : match.merchant.toLowerCase();
    const existing = grouped.get(groupKey);
    if (existing) {
      existing.amounts.push(row.amount);
      existing.dates.push(row.date);
    } else {
      grouped.set(groupKey, {
        match,
        amounts: [row.amount],
        dates: [row.date],
        currency: row.currency,
      });
    }
  }

  const results: DetectedCsvSubscription[] = [];

  for (const [key, group] of grouped.entries()) {
    const isRecurringCandidate = group.match.matched || group.dates.length >= 2;
    if (!isRecurringCandidate) continue;

    const sortedDates = [...group.dates].sort();
    const lastChargeDate = sortedDates[sortedDates.length - 1];
    const billingCycle = inferCadence(sortedDates);
    const latestAmount = group.amounts[group.amounts.length - 1];

    const alreadyInVault = existingItems.some(
      (item) =>
        item.status === 'active' &&
        (item.name.toLowerCase() === group.match.name.toLowerCase() ||
          item.merchant.toLowerCase() === group.match.merchant.toLowerCase())
    );

    results.push({
      key,
      name: group.match.name,
      merchant: group.match.merchant,
      amount: Number(latestAmount.toFixed(2)),
      currency: group.currency,
      billingCycle,
      category: group.match.category,
      lastChargeDate,
      nextRenewalDate: computeUpcomingRenewal(lastChargeDate, billingCycle),
      occurrences: group.dates.length,
      cancelUrl: group.match.cancelUrl,
      cancelGuide: group.match.cancelGuide,
      accentColor: group.match.accentColor,
      alreadyInVault,
      confidence: group.match.matched ? 'high' : 'medium',
    });
  }

  return results.sort((a, b) => {
    if (a.alreadyInVault !== b.alreadyInVault) return a.alreadyInVault ? 1 : -1;
    return b.amount - a.amount;
  });
}

export function buildSampleBankCsv(): string {
  const today = todayISO();
  const d1 = addMonthsISO(today, -1);
  const d2 = addDaysISO(d1, 2);
  const d3 = addDaysISO(today, -12);
  const d4 = addDaysISO(today, -5);
  return [
    'Date,Description,Amount,Currency',
    `${d1},NETFLIX.COM,-10.99,GBP`,
    `${today},NETFLIX.COM,-10.99,GBP`,
    `${d2},APPLE.COM/BILL ICLOUD,-2.99,GBP`,
    `${d3},OPENAI *CHATGPT PLUS,-20.00,USD`,
    `${d4},DISNEY PLUS,-7.99,GBP`,
    `${today},PRET A MANGER,-4.25,GBP`,
    `${today},SALARY DEPOSIT,2850.00,GBP`,
  ].join('\n');
}
