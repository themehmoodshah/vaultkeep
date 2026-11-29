import { Capacitor } from '@capacitor/core';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';

export async function isBiometricUnlockAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await NativeBiometric.isAvailable({ useFallback: false });
    return res.isAvailable;
  } catch {
    return false;
  }
}

export async function verifyBiometricUnlock(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await NativeBiometric.verifyIdentity({
      reason: 'Unlock your VaultKeep receipts and subscriptions',
      title: 'Unlock VaultKeep',
      subtitle: 'Verify your identity to access your vault',
      negativeButtonText: 'Use PIN',
      maxAttempts: 3,
    });
    return true;
  } catch {
    return false;
  }
}
