import { describe, expect, it } from 'vitest';
import { createPinVerifier, upgradePinVerifier, verifyPin } from './pinSecurity';
import { encryptVaultBackup, decryptVaultBackup, isEncryptedBackupText } from './backupCrypto';

describe('Phase 1 security regressions', () => {
  it('uses salted PIN verifiers and rejects incorrect PINs', async () => {
    const first = await createPinVerifier('1234');
    const second = await createPinVerifier('1234');
    expect(first).not.toBe(second);
    expect(first).not.toBe('1234');
    expect(await verifyPin('1234', first)).toBe(true);
    expect(await verifyPin('4321', first)).toBe(false);
    expect(await verifyPin('1234', await upgradePinVerifier('1234') as string)).toBe(true);
  }, 15000);

  it('round trips v2 backups and rejects wrong passwords and tampering', async () => {
    const password = 'example-test-password';
    const payload = { items: [{ id: 'test', receiptImage: 'data:image/png;base64,AAAA' }], settings: { currency: 'GBP' } };
    const encrypted = await encryptVaultBackup(payload, password);
    expect(isEncryptedBackupText(encrypted)).toBe(true);
    expect(JSON.parse(encrypted).format).toBe('vaultkeep-encrypted-v2');
    expect(await decryptVaultBackup(encrypted, password)).toEqual(payload);
    await expect(decryptVaultBackup(encrypted, 'incorrect-password')).rejects.toThrow();
    const envelope = JSON.parse(encrypted);
    envelope.ciphertext = (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1);
    await expect(decryptVaultBackup(JSON.stringify(envelope), password)).rejects.toThrow();
    await expect(encryptVaultBackup(payload, '1234')).rejects.toThrow();
  }, 15000);

  it('restores legacy v1 backups', async () => {
    const password = '1234';
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const payload = { items: [], settings: { currency: 'GBP' } };
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
    const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const raw = JSON.stringify({ format: 'vaultkeep-encrypted-v1', salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) });
    expect(isEncryptedBackupText(raw)).toBe(true);
    expect(await decryptVaultBackup(raw, password)).toEqual(payload);
  }, 15000);
});
