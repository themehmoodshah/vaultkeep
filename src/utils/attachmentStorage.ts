import type { VaultItem } from '../types';

const DB_NAME = 'vaultkeep_blobs_v1';
const STORE_NAME = 'attachments';
export const IDB_REF_PREFIX = 'idb://blob/';

const memoryCache = new Map<string, string>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function putBlob(key: string, dataUrl: string): Promise<boolean> {
  memoryCache.set(key, dataUrl);
  if (!hasIndexedDb()) return false;
  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write error'));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

async function getBlob(key: string): Promise<string | undefined> {
  const cached = memoryCache.get(key);
  if (cached) return cached;
  if (!hasIndexedDb()) return undefined;
  try {
    const db = await openBlobDb();
    const val = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () =>
        resolve(typeof req.result === 'string' ? req.result : undefined);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read error'));
    });
    db.close();
    if (val) memoryCache.set(key, val);
    return val;
  } catch {
    return undefined;
  }
}

export async function dehydrateItemsToIndexedDb(items: VaultItem[]): Promise<VaultItem[]> {
  if (!hasIndexedDb()) return items;

  const dehydrated = await Promise.all(
    items.map(async (item) => {
      let nextReceiptImage = item.receiptImage;
      if (nextReceiptImage && nextReceiptImage.startsWith('data:')) {
        const key = `receipt:${item.id}`;
        const saved = await putBlob(key, nextReceiptImage);
        if (saved) {
          nextReceiptImage = `${IDB_REF_PREFIX}${key}`;
        }
      }

      let nextAttachments = item.attachments;
      if (item.attachments && item.attachments.length > 0) {
        nextAttachments = await Promise.all(
          item.attachments.map(async (att) => {
            if (!att.dataUrl.startsWith('data:')) return att;
            const key = `att:${item.id}:${att.id}`;
            const saved = await putBlob(key, att.dataUrl);
            return saved
              ? { ...att, dataUrl: `${IDB_REF_PREFIX}${key}` }
              : att;
          })
        );
      }

      return {
        ...item,
        receiptImage: nextReceiptImage,
        attachments: nextAttachments,
      };
    })
  );

  return dehydrated;
}

export async function hydrateItemsFromIndexedDb(items: VaultItem[]): Promise<VaultItem[]> {
  const needsHydration = items.some(
    (item) =>
      item.receiptImage?.startsWith(IDB_REF_PREFIX) ||
      item.attachments?.some((att) => att.dataUrl.startsWith(IDB_REF_PREFIX))
  );
  if (!needsHydration) return items;

  return Promise.all(
    items.map(async (item) => {
      let nextReceiptImage = item.receiptImage;
      if (nextReceiptImage && nextReceiptImage.startsWith(IDB_REF_PREFIX)) {
        const key = nextReceiptImage.slice(IDB_REF_PREFIX.length);
        const restored = await getBlob(key);
        if (restored) nextReceiptImage = restored;
      }

      let nextAttachments = item.attachments;
      if (item.attachments && item.attachments.length > 0) {
        nextAttachments = await Promise.all(
          item.attachments.map(async (att) => {
            if (!att.dataUrl.startsWith(IDB_REF_PREFIX)) return att;
            const key = att.dataUrl.slice(IDB_REF_PREFIX.length);
            const restored = await getBlob(key);
            return restored ? { ...att, dataUrl: restored } : att;
          })
        );
      }

      return {
        ...item,
        receiptImage: nextReceiptImage,
        attachments: nextAttachments,
      };
    })
  );
}

export function measureVaultStorageFootprint(items: VaultItem[]): {
  metadataBytes: number;
  attachmentBytes: number;
  totalBytes: number;
  attachmentCount: number;
  usingIndexedDb: boolean;
} {
  let attachmentBytes = 0;
  let attachmentCount = 0;

  const stripped = items.map((item) => {
    const seen = new Set<string>();
    if (item.receiptImage && item.receiptImage.startsWith('data:')) {
      seen.add(item.receiptImage);
      attachmentBytes += item.receiptImage.length;
      attachmentCount += 1;
    }
    for (const att of item.attachments ?? []) {
      if (att.dataUrl.startsWith('data:') && !seen.has(att.dataUrl)) {
        seen.add(att.dataUrl);
        attachmentBytes += att.dataUrl.length;
        attachmentCount += 1;
      }
    }
    return {
      ...item,
      receiptImage: item.receiptImage?.startsWith('data:') ? 'idb-ref' : item.receiptImage,
      attachments: item.attachments?.map((a) => ({
        ...a,
        dataUrl: a.dataUrl.startsWith('data:') ? 'idb-ref' : a.dataUrl,
      })),
    };
  });

  const metadataBytes = new Blob([JSON.stringify(stripped)]).size;
  return {
    metadataBytes,
    attachmentBytes,
    totalBytes: metadataBytes + attachmentBytes,
    attachmentCount,
    usingIndexedDb: hasIndexedDb(),
  };
}
