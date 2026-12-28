import {
  ConflictRecord,
  ManagedJobCard,
  ManagedSyncItem,
  PRODUCTION_STAGES,
  ProductionStageKey,
  StageProgress,
  StagesMap,
} from '../types/jobCard';

const DB_NAME = 'leakproof_managed_cards_db';
const DB_VERSION = 1;
const STORE_CARDS = 'jobCards';
const STORE_QUEUE = 'syncQueue';
const STORE_CONFLICTS = 'conflicts';
const STORE_META = 'meta';

const META_KEYS = {
  LAST_SYNC: 'lastSyncAt',
  THEME: 'themeMode',
} as const;

let promise: Promise<IDBDatabase> | null = null;

function openManagedDb(): Promise<IDBDatabase> {
  if (promise) return promise;
  promise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        db.createObjectStore(STORE_CARDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CONFLICTS)) {
        db.createObjectStore(STORE_CONFLICTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open Managed DB'));
  });
  return promise;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openManagedDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function replaceAll<T extends { id: string }>(
  storeName: string,
  items: T[]
): Promise<void> {
  const db = await openManagedDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function metaGet<T>(key: string): Promise<T | undefined> {
  const db = await openManagedDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function metaSet<T>(key: string, value: T): Promise<void> {
  const db = await openManagedDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function createEmptyStages(): StagesMap {
  const stages = {} as StagesMap;
  for (const s of PRODUCTION_STAGES) {
    stages[s.key as ProductionStageKey] = {
      status: 'Pending',
      updatedAt: '',
      operator: '',
      notes: '',
    } satisfies StageProgress;
  }
  return stages;
}

export function deriveOverallStatus(
  stages: StagesMap
): 'Pending' | 'In Progress' | 'Completed' {
  const list = PRODUCTION_STAGES.map((s) => stages[s.key]?.status ?? 'Pending');
  if (list.every((st) => st === 'Completed')) return 'Completed';
  if (list.some((st) => st === 'In Progress' || st === 'Completed')) return 'In Progress';
  return 'Pending';
}

export function generateSafeId(prefix = 'jc'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/** Auto-generates unique sequential Job Card No: LPE-JC-YYYY-XXXX */
export function generateNextJobCardNo(existing: ManagedJobCard[]): string {
  const year = new Date().getFullYear();
  const pattern = new RegExp(`^LPE-JC-${year}-(\\d+)$`, 'i');
  let maxSeq = 0;
  for (const card of existing) {
    const m = pattern.exec(card.jobCardNo || '');
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `LPE-JC-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export interface ManagedHydratedState {
  cards: ManagedJobCard[];
  queue: ManagedSyncItem[];
  conflicts: ConflictRecord[];
  lastSyncAt: string | null;
}

export async function hydrateManagedDb(): Promise<ManagedHydratedState> {
  try {
    const [cards, queue, conflicts, lastSyncAt] = await Promise.all([
      getAll<ManagedJobCard>(STORE_CARDS),
      getAll<ManagedSyncItem>(STORE_QUEUE),
      getAll<ConflictRecord>(STORE_CONFLICTS),
      metaGet<string>(META_KEYS.LAST_SYNC),
    ]);
    return {
      cards: cards.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)),
      queue: queue.sort((a, b) => (a.queuedAtMs || 0) - (b.queuedAtMs || 0)),
      conflicts: conflicts.sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)),
      lastSyncAt: lastSyncAt ?? null,
    };
  } catch {
    return { cards: [], queue: [], conflicts: [], lastSyncAt: null };
  }
}

export async function saveManagedCards(cards: ManagedJobCard[]): Promise<void> {
  try {
    await replaceAll(STORE_CARDS, cards);
  } catch {
    // ignore storage errors when quota restricted
  }
}

export async function saveManagedQueue(items: ManagedSyncItem[]): Promise<void> {
  try {
    await replaceAll(STORE_QUEUE, items);
  } catch {
    // ignore
  }
}

export async function saveManagedConflicts(items: ConflictRecord[]): Promise<void> {
  try {
    await replaceAll(STORE_CONFLICTS, items);
  } catch {
    // ignore
  }
}

export async function saveManagedLastSync(iso: string): Promise<void> {
  try {
    await metaSet(META_KEYS.LAST_SYNC, iso);
  } catch {
    // ignore
  }
}

export function getSavedTheme(): 'light' | 'dark' {
  if (typeof localStorage === 'undefined') return 'light';
  return localStorage.getItem('lpe_theme_mode') === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('lpe_theme_mode', theme);
  }
}
