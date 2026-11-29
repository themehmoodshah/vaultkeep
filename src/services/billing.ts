import { Capacitor } from '@capacitor/core';
import {
  Purchases,
  type CustomerInfo,
  type PurchasesPackage,
} from '@revenuecat/purchases-capacitor';
import { PRO_PLANS } from '../data/presets';
import type { ProTier } from '../types';

export type PaidProTier = Exclude<ProTier, 'free'>;

export interface BillingOfferingPrice {
  tier: PaidProTier;
  priceString: string;
  packageAvailable: boolean;
}

const REVENUECAT_ANDROID_KEY =
  (import.meta.env.VITE_REVENUECAT_ANDROID_KEY as string | undefined)?.trim() || '';

const ENTITLEMENT_ID = 'pro';

let configured = false;
let cachedPackages: Partial<Record<PaidProTier, PurchasesPackage>> = {};

export function isLivePlayBillingConfigured(): boolean {
  return Capacitor.isNativePlatform() && Boolean(REVENUECAT_ANDROID_KEY);
}

function tierFromCustomerInfo(info: CustomerInfo): ProTier | null {
  const activeEntitlement = info.entitlements?.active?.[ENTITLEMENT_ID];
  if (!activeEntitlement) return null;

  const productId = (activeEntitlement.productIdentifier || '').toLowerCase();
  if (productId.includes('lifetime')) return 'lifetime';
  if (productId.includes('annual') || productId.includes('year')) return 'annual';
  if (productId.includes('monthly') || productId.includes('month')) return 'monthly';
  return 'monthly';
}

function matchPackageTier(pkg: PurchasesPackage): PaidProTier | null {
  const pkgType = String(pkg.packageType || '').toUpperCase();
  const id = `${pkg.identifier || ''} ${pkg.product?.identifier || ''}`.toLowerCase();

  if (pkgType === 'LIFETIME' || id.includes('lifetime')) return 'lifetime';
  if (pkgType === 'ANNUAL' || id.includes('annual') || id.includes('year')) return 'annual';
  if (pkgType === 'MONTHLY' || id.includes('monthly') || id.includes('month')) return 'monthly';
  return null;
}

export async function initPlayBilling(): Promise<ProTier | null> {
  if (!isLivePlayBillingConfigured()) return null;

  try {
    if (!configured) {
      await Purchases.configure({ apiKey: REVENUECAT_ANDROID_KEY });
      configured = true;
    }
    const { customerInfo } = await Purchases.getCustomerInfo();
    return tierFromCustomerInfo(customerInfo);
  } catch {
    return null;
  }
}

export async function fetchPlayOfferings(): Promise<
  Record<PaidProTier, BillingOfferingPrice>
> {
  const defaults: Record<PaidProTier, BillingOfferingPrice> = {
    monthly: {
      tier: 'monthly',
      priceString: PRO_PLANS.find((p) => p.id === 'monthly')!.fallbackPrice,
      packageAvailable: false,
    },
    annual: {
      tier: 'annual',
      priceString: PRO_PLANS.find((p) => p.id === 'annual')!.fallbackPrice,
      packageAvailable: false,
    },
    lifetime: {
      tier: 'lifetime',
      priceString: PRO_PLANS.find((p) => p.id === 'lifetime')!.fallbackPrice,
      packageAvailable: false,
    },
  };

  if (!isLivePlayBillingConfigured()) {
    return defaults;
  }

  try {
    await initPlayBilling();
    const offerings = await Purchases.getOfferings();
    const packages = offerings.current?.availablePackages ?? [];
    cachedPackages = {};

    for (const pkg of packages) {
      const tier = matchPackageTier(pkg);
      if (!tier) continue;
      cachedPackages[tier] = pkg;
      defaults[tier] = {
        tier,
        priceString: pkg.product?.priceString || defaults[tier].priceString,
        packageAvailable: true,
      };
    }
  } catch {
    // Keep fallback prices when offline or offerings cannot be fetched
  }

  return defaults;
}

export async function purchasePlayPlan(
  tier: PaidProTier
): Promise<{
  status: 'purchased' | 'cancelled' | 'preview' | 'error';
  activeTier?: ProTier;
  message?: string;
}> {
  if (!isLivePlayBillingConfigured()) {
    return { status: 'preview', activeTier: tier };
  }

  try {
    await initPlayBilling();
    if (!cachedPackages[tier]) {
      await fetchPlayOfferings();
    }
    const targetPackage = cachedPackages[tier];
    if (!targetPackage) {
      return {
        status: 'error',
        message: `Play Store package (${tier}) is not configured in your current RevenueCat offering yet.`,
      };
    }

    const { customerInfo } = await Purchases.purchasePackage({
      aPackage: targetPackage,
    });
    const activeTier = tierFromCustomerInfo(customerInfo) ?? tier;
    return { status: 'purchased', activeTier };
  } catch (err: unknown) {
    const maybeErr = err as { userCancelled?: boolean; message?: string };
    if (maybeErr?.userCancelled) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: maybeErr?.message || 'Google Play purchase could not be completed.',
    };
  }
}

export async function restorePlayPurchases(): Promise<{
  status: 'restored' | 'none' | 'preview' | 'error';
  activeTier?: ProTier;
  message?: string;
}> {
  if (!isLivePlayBillingConfigured()) {
    return {
      status: 'preview',
      message:
        'Restore Purchases connects to Google Play once VITE_REVENUECAT_ANDROID_KEY is added in your Android build.',
    };
  }

  try {
    await initPlayBilling();
    const { customerInfo } = await Purchases.restorePurchases();
    const activeTier = tierFromCustomerInfo(customerInfo);
    if (activeTier) {
      return { status: 'restored', activeTier };
    }
    return {
      status: 'none',
      message: 'No active VaultKeep Pro purchases were found for this Google Play account.',
    };
  } catch (err: unknown) {
    const maybeErr = err as { message?: string };
    return {
      status: 'error',
      message: maybeErr?.message || 'Could not restore purchases from Google Play.',
    };
  }
}
