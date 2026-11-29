import { getAnnualEquivalent, getUserShareAmount } from '../data/presets';
import type { CurrencyCode, VaultItem } from '../types';

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildVaultCsv(items: VaultItem[], currency: CurrencyCode): string {
  const headers = [
    'Name',
    'Merchant',
    'Type',
    'Category',
    'Status',
    'Currency',
    'Total Amount',
    'Your Share',
    'Split Ways',
    'Billing Cycle',
    'Free Trial',
    'Annualized Spend',
    'Purchase Date',
    'Renewal / Trial Date',
    'Return Deadline',
    'Warranty Expiry',
    'Serial Number',
    'Annual Savings Logged',
    'Notes',
  ];

  const rows = items.map((item) => {
    const userShare = getUserShareAmount(item);
    const annualSpend =
      item.type === 'subscription' && item.status === 'active' && !item.isFreeTrial
        ? getAnnualEquivalent(item)
        : 0;
    const renewalOrTrial =
      item.type === 'subscription'
        ? item.isFreeTrial
          ? item.trialEndDate ?? ''
          : item.nextRenewalDate ?? ''
        : '';

    return [
      item.name,
      item.merchant,
      item.type,
      item.category,
      item.status,
      item.currency ?? currency,
      item.amount.toFixed(2),
      userShare.toFixed(2),
      item.splitCount && item.splitCount > 1 ? item.splitCount : 1,
      item.billingCycle,
      item.isFreeTrial ? 'Yes' : 'No',
      annualSpend.toFixed(2),
      item.purchaseDate,
      renewalOrTrial,
      item.returnDeadline ?? '',
      item.warrantyExpiry ?? '',
      item.serialNumber ?? '',
      item.annualSavingsLogged ? item.annualSavingsLogged.toFixed(2) : '',
      item.notes ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}
