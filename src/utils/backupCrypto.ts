import type { VaultItem, VaultSettings } from '../types';

interface EncryptedEnvelope {
  format: 'vaultkeep-encrypted-v1' | 'vaultkeep-encrypted-v2';
  salt: string;
  iv: string;
  ciphertext: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultBackup(
  payload: unknown,
  password: string
): Promise<string> {
  if (!password || password.length < 12) {
    throw new Error('Password must be at least 12 characters.');
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto encryption is unavailable in this environment.');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, 600000);

  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );

  const envelope: EncryptedEnvelope = {
    format: 'vaultkeep-encrypted-v2',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };

  return JSON.stringify(envelope, null, 2);
}

export function isEncryptedBackupText(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText) as Partial<EncryptedEnvelope>;
    return parsed?.format === 'vaultkeep-encrypted-v1' || parsed?.format === 'vaultkeep-encrypted-v2';
  } catch {
    return false;
  }
}

export async function decryptVaultBackup(
  rawText: string,
  password: string
): Promise<{ items: VaultItem[]; settings?: Partial<VaultSettings> }> {
  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(rawText) as EncryptedEnvelope;
  } catch {
    throw new Error('Invalid encrypted backup file.');
  }

  if (
    (envelope?.format !== 'vaultkeep-encrypted-v1' && envelope?.format !== 'vaultkeep-encrypted-v2') ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ciphertext
  ) {
    throw new Error('Unrecognized VaultKeep encrypted backup format.');
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) throw new Error('Invalid envelope');
    const key = await deriveAesKey(password, salt, envelope.format === 'vaultkeep-encrypted-v1' ? 150000 : 600000);

    const decryptedBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );

    const decoded = new TextDecoder().decode(decryptedBuf);
    const parsed = JSON.parse(decoded);
    const parsedItems = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(parsedItems)) {
      throw new Error('Decrypted backup did not contain vault items.');
    }

    return {
      items: parsedItems as VaultItem[],
      settings: parsed?.settings as Partial<VaultSettings> | undefined,
    };
  } catch {
    throw new Error('Incorrect password or corrupted backup file.');
  }
}
