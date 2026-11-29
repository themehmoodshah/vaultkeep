import { Capacitor, registerPlugin } from '@capacitor/core';
import type { VaultItem, VaultSettings } from '../types';
import { hydrateItemsFromIndexedDb, IDB_REF_PREFIX } from './attachmentStorage';

import { upgradePinVerifier } from './pinSecurity';

interface Snapshot { items: VaultItem[]; settings: VaultSettings }
const bridge = registerPlugin<{
  encrypt(input: {value: string; context: string}): Promise<{value: string}>;
  decrypt(input: {value: string; context: string}): Promise<{value: string}>;
}>('VaultCrypto');
export const nativeVault = Capacitor.getPlatform() === 'android';
const context = 'vaultkeep.snapshot.v1';
const dbName = 'vaultkeep_secure_v1';
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('vault');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('Unable to open secure vault'));
  });
}
async function read(): Promise<string | undefined> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction('vault').objectStore('vault').get(context);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error('Unable to read secure vault'));
    });
  } finally { db.close(); }
}
async function write(snapshot: Snapshot): Promise<void> {
  const encrypted = await bridge.encrypt({ value: JSON.stringify(snapshot), context });
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(encrypted.value, context);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(new Error('Unable to save secure vault'));
    });
  } finally { db.close(); }
}
function parse(value: string): Snapshot {
  const data = JSON.parse(value);
  if (!data || !Array.isArray(data.items) || !data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) throw new Error('Invalid vault snapshot');
  return data;
}
function assertAttachments(items: VaultItem[]) {
  if (items.some(i => i.receiptImage?.startsWith(IDB_REF_PREFIX) || i.attachments?.some(a => a.dataUrl.startsWith(IDB_REF_PREFIX)))) throw new Error('A receipt could not be recovered. Existing data has been retained.');
}
async function cleanLegacy(): Promise<void> {
  // Called only after a complete encrypted snapshot has been read and verified.
  localStorage.removeItem('vaultkeep_items_v1');
  localStorage.removeItem('vaultkeep_settings_v1');
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase('vaultkeep_blobs_v1');
    req.onsuccess = () => resolve();
    req.onerror = req.onblocked = () => reject(new Error('Legacy attachment cleanup incomplete'));
  });
}
export async function loadSecureVault(defaults: Snapshot): Promise<Snapshot> {
  const stored = await read();
  if (stored !== undefined) {
    const snapshot = parse((await bridge.decrypt({value: stored, context})).value);
    assertAttachments(snapshot.items);
    const upgraded = await upgradePinVerifier(snapshot.settings.pinCode);
    if (upgraded !== snapshot.settings.pinCode) {
      snapshot.settings.pinCode = upgraded;
      await write(snapshot);
    }
    await cleanLegacy();
    return snapshot;
  }
  const rawItems = localStorage.getItem('vaultkeep_items_v1');
  const rawSettings = localStorage.getItem('vaultkeep_settings_v1');
  const snapshot = parse(JSON.stringify({
    items: rawItems === null ? defaults.items : JSON.parse(rawItems),
    settings: rawSettings === null ? defaults.settings : {...defaults.settings, hasCompletedOnboarding: true, ...JSON.parse(rawSettings)}
  }));
  snapshot.settings.pinCode = await upgradePinVerifier(snapshot.settings.pinCode);
  snapshot.items = await hydrateItemsFromIndexedDb(snapshot.items);
  assertAttachments(snapshot.items);
  await write(snapshot);
  const saved = await read();
  if (!saved || (await bridge.decrypt({value: saved, context})).value !== JSON.stringify(snapshot)) throw new Error('Secure migration verification failed');
  await cleanLegacy();
  return snapshot;
}
let pending: Promise<void> = Promise.resolve();
export function saveSecureVault(snapshot: Snapshot): Promise<void> {
  const task = pending.catch(() => {}).then(() => {
    assertAttachments(snapshot.items);
    return write(snapshot);
  });
  pending = task;
  return task;
}
