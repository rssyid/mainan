import type {
  BlueyFamilySlotId,
  CharacterGlbBinding,
  StoredBlueyGlbPack,
  StoredCustomCharacter,
  StoredGlbPackRecord,
} from '../types/character';

const DB_NAME = 'kotak-mainan-3d-glb-db';
const DB_VERSION = 2;

const LEGACY_PACKS_STORE = 'packs';
const LEGACY_BLUEY_KEY = 'bluey-family-pack';

const STORE_GLB_PACKS = 'glbPacks';
const STORE_BINDINGS = 'glbBindings';
const STORE_CUSTOM_CHARS = 'customCharacters';

const LEGACY_BLUEY_HEIGHTS: Record<BlueyFamilySlotId, number> = {
  bluey: 1.56,
  bingo: 1.34,
  dad: 1.98,
  mom: 1.88,
};

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(LEGACY_PACKS_STORE)) {
          db.createObjectStore(LEGACY_PACKS_STORE);
        }
        if (!db.objectStoreNames.contains(STORE_GLB_PACKS)) {
          db.createObjectStore(STORE_GLB_PACKS, { keyPath: 'packId' });
        }
        if (!db.objectStoreNames.contains(STORE_BINDINGS)) {
          db.createObjectStore(STORE_BINDINGS, { keyPath: 'characterId' });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_CHARS)) {
          db.createObjectStore(STORE_CUSTOM_CHARS, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function migrateLegacyBlueyIfNeeded(db: IDBDatabase): Promise<void> {
  if (!db.objectStoreNames.contains(LEGACY_PACKS_STORE)) return;

  const legacy = await new Promise<StoredBlueyGlbPack | null>((resolve) => {
    try {
      const tx = db.transaction(LEGACY_PACKS_STORE, 'readonly');
      const req = tx.objectStore(LEGACY_PACKS_STORE).get(LEGACY_BLUEY_KEY);
      req.onsuccess = () => {
        const res = req.result as StoredBlueyGlbPack | undefined;
        resolve(res && res.buffer instanceof ArrayBuffer && res.buffer.byteLength > 12 ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (!legacy) return;

  const migratedPackId = `pack-bluey-${legacy.updatedAt || Date.now()}`;
  const packRecord: StoredGlbPackRecord = {
    packId: migratedPackId,
    fileName: legacy.fileName,
    buffer: legacy.buffer,
    createdAt: legacy.updatedAt || Date.now(),
  };

  const bindings: CharacterGlbBinding[] = [];
  (['bluey', 'bingo', 'dad', 'mom'] as BlueyFamilySlotId[]).forEach((slot) => {
    const clusterId = legacy.slotMap?.[slot];
    if (clusterId) {
      bindings.push({
        characterId: slot,
        packId: migratedPackId,
        clusterId,
        facingYaw: legacy.facingYaw ?? 0,
        targetHeight: LEGACY_BLUEY_HEIGHTS[slot],
        rigMode: legacy.autoRig === false ? 'none' : 'auto',
        updatedAt: legacy.updatedAt || Date.now(),
      });
    }
  });

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(
        [STORE_GLB_PACKS, STORE_BINDINGS, LEGACY_PACKS_STORE],
        'readwrite',
      );
      tx.objectStore(STORE_GLB_PACKS).put(packRecord);
      const bindingStore = tx.objectStore(STORE_BINDINGS);
      bindings.forEach((b) => bindingStore.put(b));
      tx.objectStore(LEGACY_PACKS_STORE).delete(LEGACY_BLUEY_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface LoadedGlbLibrary {
  packs: StoredGlbPackRecord[];
  bindings: CharacterGlbBinding[];
  customCharacters: StoredCustomCharacter[];
}

export async function loadAllGlbData(): Promise<LoadedGlbLibrary> {
  const db = await openDatabase();
  if (!db) {
    return { packs: [], bindings: [], customCharacters: [] };
  }
  try {
    await migrateLegacyBlueyIfNeeded(db);
    const [packs, bindings, customCharacters] = await Promise.all([
      getAllFromStore<StoredGlbPackRecord>(db, STORE_GLB_PACKS),
      getAllFromStore<CharacterGlbBinding>(db, STORE_BINDINGS),
      getAllFromStore<StoredCustomCharacter>(db, STORE_CUSTOM_CHARS),
    ]);
    return {
      packs: packs.filter((p) => p.buffer instanceof ArrayBuffer && p.buffer.byteLength > 12),
      bindings,
      customCharacters,
    };
  } finally {
    db.close();
  }
}

export async function saveGlbPackRecord(pack: StoredGlbPackRecord): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_GLB_PACKS, 'readwrite');
      tx.objectStore(STORE_GLB_PACKS).put(pack);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteGlbPackRecord(packId: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_GLB_PACKS, 'readwrite');
      tx.objectStore(STORE_GLB_PACKS).delete(packId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function saveCharacterBinding(binding: CharacterGlbBinding): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BINDINGS, 'readwrite');
      tx.objectStore(STORE_BINDINGS).put(binding);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteCharacterBinding(characterId: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BINDINGS, 'readwrite');
      tx.objectStore(STORE_BINDINGS).delete(characterId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function saveCustomCharacter(char: StoredCustomCharacter): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CUSTOM_CHARS, 'readwrite');
      tx.objectStore(STORE_CUSTOM_CHARS).put(char);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteCustomCharacter(id: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CUSTOM_CHARS, STORE_BINDINGS], 'readwrite');
      tx.objectStore(STORE_CUSTOM_CHARS).delete(id);
      tx.objectStore(STORE_BINDINGS).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
