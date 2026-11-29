import { describe, expect, it } from 'vitest';
import {
  addDaysISO,
  convertCurrencyAmount,
  getAnnualEquivalent,
  getMonthlyEquivalent,
  rollForwardExpiredRenewals,
  todayISO,
} from '../../data/presets';
import { buildPlannedNotifications } from '../../services/notifications';
import type { VaultItem } from '../../types';
import { decryptVaultBackup, encryptVaultBackup, isEncryptedBackupText } from '../backupCrypto';
import { buildSampleBankCsv, parseBankCsv } from '../csvImport';

function makeItem(overrides: Partial<VaultItem>): VaultItem {
  return {
    id: 'test-1',
    name: 'Test Item',
    merchant: 'Test Merchant',
    amount: 12,
    type: 'subscription',
    billingCycle: 'monthly',
    category: 'Entertainment',
    purchaseDate: '2026-01-01',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('VaultKeep currency & billing math', () => {
  it('computes split-cost weekly, quarterly, monthly, and annual equivalents', () => {
    const monthlySplit = makeItem({ amount: 20, billingCycle: 'monthly', splitCount: 2 });
    expect(getMonthlyEquivalent(monthlySplit)).toBeCloseTo(10, 4);
    expect(getAnnualEquivalent(monthlySplit)).toBeCloseTo(120, 4);

    const quarterly = makeItem({ amount: 60, billingCycle: 'quarterly' });
    expect(getMonthlyEquivalent(quarterly)).toBeCloseTo(20, 4);
    expect(getAnnualEquivalent(quarterly)).toBeCloseTo(240, 4);

    const weekly = makeItem({ amount: 5, billingCycle: 'weekly' });
    expect(getAnnualEquivalent(weekly)).toBeCloseTo(260, 4);
    expect(getMonthlyEquivalent(weekly)).toBeCloseTo(260 / 12, 4);
  });

  it('converts per-item foreign currencies into display currency accurately', () => {
    const usdSub = makeItem({ amount: 20, currency: 'USD', billingCycle: 'monthly' });
    const converted = convertCurrencyAmount(20, 'USD', 'GBP');
    expect(converted).toBeCloseTo(15.8, 2);
    expect(getMonthlyEquivalent(usdSub, 'GBP')).toBeCloseTo(15.8, 2);
  });

  it('rolls forward expired active subscription renewal dates past today', () => {
    const today = todayISO();
    const expired = makeItem({
      nextRenewalDate: addDaysISO(today, -40),
      billingCycle: 'monthly',
      status: 'active',
    });
    const paused = makeItem({
      id: 'paused-1',
      nextRenewalDate: addDaysISO(today, -40),
      billingCycle: 'monthly',
      status: 'paused',
    });

    const { items, rolledCount } = rollForwardExpiredRenewals([expired, paused]);
    expect(rolledCount).toBe(1);
    expect(items[0].nextRenewalDate! >= today).toBe(true);
    expect(items[1].nextRenewalDate).toBe(paused.nextRenewalDate);
  });
});

describe('VaultKeep AES-256 encrypted backups', () => {
  it('encrypts and decrypts vault payloads and rejects invalid passwords', async () => {
    const sample = [makeItem({ id: 'sub-netflix', name: 'Netflix Standard' })];
    const encrypted = await encryptVaultBackup({ items: sample }, 'secret-vault-123');

    expect(isEncryptedBackupText(encrypted)).toBe(true);

    const restored = await decryptVaultBackup(encrypted, 'secret-vault-123');
    expect(restored.items).toHaveLength(1);
    expect(restored.items[0].name).toBe('Netflix Standard');

    await expect(decryptVaultBackup(encrypted, 'wrong-pass')).rejects.toThrow();
  });
});

describe('VaultKeep Bank CSV importer', () => {
  it('detects recurring merchants, ignores coffee & income, and flags duplicates', () => {
    const csv = buildSampleBankCsv();
    const existing = [makeItem({ name: 'Netflix Standard', merchant: 'Netflix' })];
    const detected = parseBankCsv(csv, 'GBP', existing);

    const names = detected.map((d) => d.name);
    expect(names).toContain('Netflix Standard');
    expect(names).toContain('iCloud+ 200GB');
    expect(names).toContain('ChatGPT Plus');
    expect(names).not.toContain('PRET A MANGER');
    expect(names).not.toContain('SALARY DEPOSIT');

    const netflix = detected.find((d) => d.name === 'Netflix Standard');
    expect(netflix?.alreadyInVault).toBe(true);

    const chatgpt = detected.find((d) => d.name === 'ChatGPT Plus');
    expect(chatgpt?.currency).toBe('USD');
    expect(chatgpt?.alreadyInVault).toBe(false);
  });
});

describe('VaultKeep custom notification scheduling', () => {
  it('respects custom reminderDaysBefore and skips paused subscriptions', () => {
    const today = todayISO();
    const futureRenewal = addDaysISO(today, 20);

    const activeCustom = makeItem({
      id: 'custom-1',
      name: 'Car Insurance',
      nextRenewalDate: futureRenewal,
      reminderDaysBefore: 14,
      status: 'active',
    });
    const pausedItem = makeItem({
      id: 'paused-2',
      name: 'Gym Membership',
      nextRenewalDate: futureRenewal,
      reminderDaysBefore: 7,
      status: 'paused',
    });

    const planned = buildPlannedNotifications([activeCustom, pausedItem]);
    expect(planned).toHaveLength(1);
    expect(planned[0].title).toContain('14 days');
    expect(planned[0].title).toContain('Car Insurance');
  });
});
