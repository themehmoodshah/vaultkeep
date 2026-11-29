import type {
  BillingCycle,
  CurrencyCode,
  VaultCategory,
  VaultItem,
  VaultSettings,
} from '../types';

export const CURRENCIES: Record<
  CurrencyCode,
  { code: CurrencyCode; symbol: string; label: string; locale: string; perUsd: number }
> = {
  GBP: { code: 'GBP', symbol: '£', label: 'GBP £', locale: 'en-GB', perUsd: 0.79 },
  USD: { code: 'USD', symbol: '$', label: 'USD $', locale: 'en-US', perUsd: 1.0 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR €', locale: 'en-IE', perUsd: 0.92 },
  CAD: { code: 'CAD', symbol: 'CA$', label: 'CAD $', locale: 'en-CA', perUsd: 1.38 },
  AUD: { code: 'AUD', symbol: 'A$', label: 'AUD $', locale: 'en-AU', perUsd: 1.53 },
};

export function convertCurrencyAmount(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode
): number {
  if (fromCurrency === toCurrency) return amount;
  const fromRate = CURRENCIES[fromCurrency]?.perUsd ?? 1;
  const toRate = CURRENCIES[toCurrency]?.perUsd ?? 1;
  return (amount / fromRate) * toRate;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.GBP;
  return `${cfg.symbol}${amount.toLocaleString(cfg.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsISO(dateStr: string, months: number): string {
  const base = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + months);
    return fallback.toISOString().slice(0, 10);
  }
  base.setMonth(base.getMonth() + months);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(`${todayISO()}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getUserShareAmount(item: Pick<VaultItem, 'amount' | 'splitCount'>): number {
  const divisor = item.splitCount && item.splitCount > 1 ? item.splitCount : 1;
  return item.amount / divisor;
}

export function getUserShareInCurrency(
  item: Pick<VaultItem, 'amount' | 'splitCount' | 'currency'>,
  displayCurrency: CurrencyCode
): number {
  const share = getUserShareAmount(item);
  return convertCurrencyAmount(share, item.currency ?? displayCurrency, displayCurrency);
}

export function getAmountInCurrency(
  item: Pick<VaultItem, 'amount' | 'currency'>,
  displayCurrency: CurrencyCode
): number {
  return convertCurrencyAmount(item.amount, item.currency ?? displayCurrency, displayCurrency);
}

export function getMonthlyEquivalent(
  item: Pick<VaultItem, 'amount' | 'billingCycle' | 'splitCount' | 'currency'>,
  displayCurrency?: CurrencyCode
): number {
  const share = displayCurrency
    ? getUserShareInCurrency(item, displayCurrency)
    : getUserShareAmount(item);
  if (item.billingCycle === 'weekly') return (share * 52) / 12;
  if (item.billingCycle === 'quarterly') return share / 3;
  if (item.billingCycle === 'annual') return share / 12;
  if (item.billingCycle === 'monthly') return share;
  return 0;
}

export function getAnnualEquivalent(
  item: Pick<VaultItem, 'amount' | 'billingCycle' | 'splitCount' | 'currency'>,
  displayCurrency?: CurrencyCode
): number {
  const share = displayCurrency
    ? getUserShareInCurrency(item, displayCurrency)
    : getUserShareAmount(item);
  if (item.billingCycle === 'weekly') return share * 52;
  if (item.billingCycle === 'quarterly') return share * 4;
  if (item.billingCycle === 'annual') return share;
  if (item.billingCycle === 'monthly') return share * 12;
  return 0;
}

export function advanceDateByCycle(dateStr: string, cycle: BillingCycle): string {
  if (cycle === 'weekly') return addDaysISO(dateStr, 7);
  if (cycle === 'quarterly') return addMonthsISO(dateStr, 3);
  if (cycle === 'annual') return addMonthsISO(dateStr, 12);
  return addMonthsISO(dateStr, 1);
}

export function rollForwardExpiredRenewals(items: VaultItem[]): {
  items: VaultItem[];
  rolledCount: number;
} {
  const today = todayISO();
  let rolledCount = 0;

  const updated = items.map((item) => {
    if (
      item.status !== 'active' ||
      item.type !== 'subscription' ||
      item.isFreeTrial ||
      item.billingCycle === 'one-off' ||
      !item.nextRenewalDate ||
      item.nextRenewalDate >= today
    ) {
      return item;
    }

    let nextDate = item.nextRenewalDate;
    let guard = 0;
    while (nextDate < today && guard < 240) {
      nextDate = advanceDateByCycle(nextDate, item.billingCycle);
      guard += 1;
    }

    if (nextDate !== item.nextRenewalDate) {
      rolledCount += 1;
      return { ...item, nextRenewalDate: nextDate };
    }
    return item;
  });

  return { items: updated, rolledCount };
}

export interface SubscriptionPreset {
  id: string;
  name: string;
  merchant: string;
  amount: number;
  billingCycle: 'monthly' | 'annual';
  category: VaultCategory;
  accentColor: string;
  shortCode: string;
  cancelUrl: string;
  cancelGuide: string;
}

export const POPULAR_PRESETS: SubscriptionPreset[] = [
  {
    id: 'netflix',
    name: 'Netflix Standard',
    merchant: 'Netflix',
    amount: 10.99,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#E50914',
    shortCode: 'NF',
    cancelUrl: 'https://www.netflix.com/cancelplan',
    cancelGuide: 'Account → Membership & Billing → Cancel Membership.',
  },
  {
    id: 'spotify',
    name: 'Spotify Premium',
    merchant: 'Spotify',
    amount: 11.99,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#1DB954',
    shortCode: 'SP',
    cancelUrl: 'https://www.spotify.com/account/subscription/cancel/',
    cancelGuide: 'Account Overview → Your Plan → Change or Cancel Plan.',
  },
  {
    id: 'prime',
    name: 'Amazon Prime',
    merchant: 'Amazon UK',
    amount: 8.99,
    billingCycle: 'monthly',
    category: 'Retail & Fashion',
    accentColor: '#00A8E1',
    shortCode: 'AP',
    cancelUrl: 'https://www.amazon.co.uk/mc',
    cancelGuide: 'Prime Membership → Manage Membership → End Membership.',
  },
  {
    id: 'icloud',
    name: 'iCloud+ 200GB',
    merchant: 'Apple',
    amount: 2.99,
    billingCycle: 'monthly',
    category: 'Cloud & Storage',
    accentColor: '#0284C7',
    shortCode: 'iC',
    cancelUrl: 'https://support.apple.com/en-gb/118428',
    cancelGuide: 'iPhone Settings → Apple Account → iCloud → Manage Storage.',
  },
  {
    id: 'gym',
    name: 'PureGym Plus',
    merchant: 'PureGym',
    amount: 34.99,
    billingCycle: 'monthly',
    category: 'Fitness & Health',
    accentColor: '#0D9488',
    shortCode: 'PG',
    cancelUrl: 'https://www.puregym.com/members-area/',
    cancelGuide: 'Members Area → Manage Membership (or cancel Direct Debit).',
  },
  {
    id: 'adobe',
    name: 'Adobe Creative Cloud',
    merchant: 'Adobe',
    amount: 54.99,
    billingCycle: 'monthly',
    category: 'Productivity',
    accentColor: '#DC2626',
    shortCode: 'CC',
    cancelUrl: 'https://account.adobe.com/plans',
    cancelGuide: 'Adobe Account → Plans → Manage Plan → Cancel Your Plan.',
  },
  {
    id: 'disney',
    name: 'Disney+ Standard',
    merchant: 'Disney+',
    amount: 7.99,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#1D4ED8',
    shortCode: 'D+',
    cancelUrl: 'https://www.disneyplus.com/account',
    cancelGuide: 'Profile → Account → Subscription → Cancel Subscription.',
  },
  {
    id: 'apple-one',
    name: 'Apple One',
    merchant: 'Apple',
    amount: 18.95,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#334155',
    shortCode: 'A1',
    cancelUrl: 'https://apps.apple.com/account/subscriptions',
    cancelGuide: 'Settings → Apple Account → Subscriptions → Apple One.',
  },
  {
    id: 'youtube',
    name: 'YouTube Premium',
    merchant: 'Google YouTube',
    amount: 12.99,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#EF4444',
    shortCode: 'YT',
    cancelUrl: 'https://www.youtube.com/paid_memberships',
    cancelGuide: 'YouTube → Purchases & Memberships → Manage → Deactivate.',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Plus',
    merchant: 'OpenAI',
    amount: 19.99,
    billingCycle: 'monthly',
    category: 'Productivity',
    accentColor: '#0F766E',
    shortCode: 'AI',
    cancelUrl: 'https://chatgpt.com/#settings/Subscription',
    cancelGuide: 'Settings → Subscription → Manage → Cancel Plan.',
  },
  {
    id: 'm365',
    name: 'Microsoft 365',
    merchant: 'Microsoft',
    amount: 5.99,
    billingCycle: 'monthly',
    category: 'Productivity',
    accentColor: '#2563EB',
    shortCode: 'M3',
    cancelUrl: 'https://account.microsoft.com/services',
    cancelGuide: 'Microsoft Account → Services & Subscriptions → Manage.',
  },
  {
    id: 'psplus',
    name: 'PlayStation Plus',
    merchant: 'Sony PlayStation',
    amount: 6.99,
    billingCycle: 'monthly',
    category: 'Entertainment',
    accentColor: '#1E40AF',
    shortCode: 'PS',
    cancelUrl: 'https://www.playstation.com/acct/management',
    cancelGuide: 'Account Management → Subscription → Cancel Subscription.',
  },
];

export const FREE_ITEM_LIMIT = 15;
export const FREE_MONTHLY_SCAN_LIMIT = 5;

export interface ProPlanOption {
  id: 'monthly' | 'annual' | 'lifetime';
  name: string;
  productId: string;
  fallbackPrice: string;
  cadenceLabel: string;
  sublabel: string;
  badge?: string;
}

export const PRO_PLANS: ProPlanOption[] = [
  {
    id: 'monthly',
    name: 'Monthly',
    productId: 'vaultkeep_pro_monthly',
    fallbackPrice: '£2.49',
    cadenceLabel: '/ mo',
    sublabel: 'Flexible monthly plan',
  },
  {
    id: 'annual',
    name: 'Annual Pass',
    productId: 'vaultkeep_pro_annual',
    fallbackPrice: '£19.99',
    cadenceLabel: '/ yr',
    sublabel: '£1.67 / month equivalent',
    badge: 'Save 33%',
  },
  {
    id: 'lifetime',
    name: 'Lifetime',
    productId: 'vaultkeep_pro_lifetime',
    fallbackPrice: '£34.99',
    cadenceLabel: 'once',
    sublabel: 'Pay once, own forever',
    badge: 'Founder',
  },
];

export const DEFAULT_SETTINGS: VaultSettings = {
  currency: 'GBP',
  defaultWarrantyMonths: 12,
  defaultReturnDays: 30,
  theme: 'light',
  proTier: 'free',
  offlineOnly: false,
  biometricEnabled: false,
  notificationsEnabled: true,
  categories: [
    'Electronics',
    'Home & Appliances',
    'Entertainment',
    'Productivity',
    'Fitness & Health',
    'Cloud & Storage',
    'Retail & Fashion',
    'Other',
  ],
  hasCompletedOnboarding: false,
  reviewPromptDismissed: false,
  aiScansThisMonth: 0,
  aiScanMonthKey: todayISO().slice(0, 7),
};

export const SAMPLE_RECEIPT_PATHS = {
  johnLewis: '/src/assets/images/receipt_john_lewis_1795912568383.jpg',
  currysDyson: '/src/assets/images/receipt_currys_dyson_1795912568336.jpg',
};

export function createSampleItems(): VaultItem[] {
  const today = todayISO();
  return [
    {
      id: 'sample-macbook-jlp',
      name: 'Apple MacBook Pro 14" M4',
      merchant: 'John Lewis & Partners',
      amount: 1599.0,
      type: 'warranty',
      billingCycle: 'one-off',
      category: 'Electronics',
      purchaseDate: addDaysISO(today, -120),
      warrantyExpiry: addMonthsISO(addDaysISO(today, -120), 24),
      serialNumber: 'C02X94Q1MD6R',
      receiptImage: SAMPLE_RECEIPT_PATHS.johnLewis,
      status: 'active',
      notes: '2-Year John Lewis Guarantee included (512GB SSD, 16GB RAM).',
      isSample: true,
      accentColor: '#0F766E',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'sample-dyson-currys',
      name: 'Dyson V15 Detect Absolute',
      merchant: 'Currys UK',
      amount: 649.99,
      type: 'return',
      billingCycle: 'one-off',
      category: 'Home & Appliances',
      purchaseDate: addDaysISO(today, -26),
      returnDeadline: addDaysISO(today, 4),
      warrantyExpiry: addMonthsISO(addDaysISO(today, -26), 24),
      serialNumber: '2023-V15DTA-7890123',
      receiptImage: SAMPLE_RECEIPT_PATHS.currysDyson,
      status: 'active',
      notes: '30-day Currys return window + 24-month manufacturer warranty.',
      isSample: true,
      accentColor: '#1D4ED8',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'sample-adobe-cc',
      name: 'Adobe Creative Cloud',
      merchant: 'Adobe UK',
      amount: 54.99,
      type: 'subscription',
      billingCycle: 'monthly',
      category: 'Productivity',
      purchaseDate: addDaysISO(today, -25),
      nextRenewalDate: addDaysISO(today, 5),
      cancelUrl: 'https://account.adobe.com/plans',
      cancelGuide: 'Adobe Account → Plans → Manage Plan → Cancel Your Plan.',
      status: 'active',
      notes: 'All Apps annual plan billed monthly.',
      isSample: true,
      accentColor: '#DC2626',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'sample-spotify-uk',
      name: 'Spotify Premium Individual',
      merchant: 'Spotify UK',
      amount: 11.99,
      type: 'subscription',
      billingCycle: 'monthly',
      category: 'Entertainment',
      purchaseDate: addDaysISO(today, -16),
      nextRenewalDate: addDaysISO(today, 14),
      cancelUrl: 'https://www.spotify.com/account/subscription/cancel/',
      cancelGuide: 'Account Overview → Your Plan → Change or Cancel Plan.',
      priceHistory: [{ date: addDaysISO(today, -45), amount: 10.99 }],
      status: 'active',
      notes: 'Auto-renews via Visa Debit ending 4321.',
      isSample: true,
      accentColor: '#1DB954',
      createdAt: new Date().toISOString(),
    },
  ];
}

export const CATEGORIES: VaultCategory[] = [
  'Electronics',
  'Home & Appliances',
  'Entertainment',
  'Productivity',
  'Fitness & Health',
  'Cloud & Storage',
  'Retail & Fashion',
  'Other',
];

export function getAvailableCategories(
  configuredCategories?: string[],
  items?: Array<Pick<VaultItem, 'category'>>
): string[] {
  const base =
    configuredCategories && configuredCategories.length > 0
      ? configuredCategories
      : CATEGORIES;
  const seen = new Set<string>();
  const result: string[] = [];

  for (const cat of base) {
    const clean = cat.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }

  if (items) {
    for (const item of items) {
      const clean = item.category?.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }

  return result;
}
