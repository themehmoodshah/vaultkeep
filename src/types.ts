export type CurrencyCode = 'GBP' | 'USD' | 'EUR' | 'CAD' | 'AUD';

export type ItemType = 'subscription' | 'warranty' | 'return';

export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'one-off';

export type ItemStatus = 'active' | 'paused' | 'cancelled' | 'returned' | 'claimed';

export type VaultCategory = string;

export interface VaultAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface PriceHistoryEntry {
  date: string; // YYYY-MM-DD
  amount: number;
}

export interface ClaimInfo {
  referenceNumber?: string;
  statusLabel: 'Submitted' | 'In Progress' | 'Approved / Refunded';
  updatedAt: string; // YYYY-MM-DD
  notes?: string;
}

export interface VaultItem {
  id: string;
  name: string;
  merchant: string;
  amount: number;
  currency?: CurrencyCode;
  type: ItemType;
  billingCycle: BillingCycle;
  category: VaultCategory;
  purchaseDate: string; // YYYY-MM-DD
  nextRenewalDate?: string; // YYYY-MM-DD
  returnDeadline?: string; // YYYY-MM-DD
  warrantyExpiry?: string; // YYYY-MM-DD
  reminderDaysBefore?: number;
  serialNumber?: string;
  receiptImage?: string; // URL path or base64 data URL (primary image)
  attachments?: VaultAttachment[]; // Additional receipt photos or PDF invoices
  isFreeTrial?: boolean;
  trialEndDate?: string; // YYYY-MM-DD
  splitCount?: number; // 1 = solo, 2 = 50/50, 3 = 1/3, etc.
  cancelUrl?: string;
  cancelGuide?: string;
  priceHistory?: PriceHistoryEntry[];
  claimInfo?: ClaimInfo;
  status: ItemStatus;
  cancelledAt?: string;
  annualSavingsLogged?: number;
  notes?: string;
  isSample?: boolean;
  accentColor?: string;
  createdAt: string;
}

export type ProTier = 'free' | 'monthly' | 'annual' | 'lifetime';

export interface VaultSettings {
  currency: CurrencyCode;
  defaultWarrantyMonths: number;
  defaultReturnDays: number;
  theme: 'light' | 'dark';
  proTier: ProTier;
  offlineOnly: boolean;
  pinCode?: string;
  biometricEnabled: boolean;
  notificationsEnabled: boolean;
  monthlyBudget?: number;
  categories?: string[];
  hasCompletedOnboarding?: boolean;
  reviewPromptDismissed?: boolean;
  lastBackupAt?: string;
  itemsAddedSinceBackup?: number;
  aiScansThisMonth: number;
  aiScanMonthKey: string;
}

export type ActiveTab = 'vault' | 'insights' | 'settings';

export interface ScannedReceiptResult {
  merchantName: string;
  itemName: string;
  totalAmount: number;
  currency: string;
  purchaseDate: string;
  category: VaultCategory;
  itemType: ItemType;
  serialNumber: string;
  warrantyMonths: number;
  returnDays: number;
  suggestedReturnDeadline: string;
  suggestedWarrantyExpiry: string;
  confidenceNote: string;
}
