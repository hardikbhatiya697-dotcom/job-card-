import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  RecentActivityItem,
} from '../types/jobCard';
import {
  loadCompanyProfile,
  loadFormat,
  loadRecentActivity,
  loadSavedCards,
  loadWorkspaceCards,
} from './storage';

const DB_NAME = 'leakproof_jobcard_pro_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_CARDS = 'cards';
const STORE_WORKSPACE = 'workspace';

const KV_KEYS = {
  FORMAT: 'format',
  PROFILE: 'companyProfile',
  RECENT: 'recentActivity',
  LAST_BACKUP: 'lastBackupAt',
  BACKUP_DISMISSED_DAY: 'backupDismissedDay',
  MIGRATED: 'migratedFromLocalStorageV1',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        db.createObjectStore(STORE_CARDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
        db.createObjectStore(STORE_WORKSPACE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const store = tx.objectStore(STORE_KV);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function replaceStore<T extends { id: string }>(
  storeName: string,
  items: T[]
): Promise<void> {
  const db = await openDb();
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

export interface HydratedState {
  format: JobCardFormat;
  companyProfile: CompanyProfile;
  savedCards: JobCardRecord[];
  workspaceCards: JobCardRecord[];
  recentActivity: RecentActivityItem[];
  lastBackupAt: string | null;
  backupDismissedDay: string | null;
}

/**
 * Loads full app state from IndexedDB.
 * Automatically migrates any existing localStorage data once without losing anything.
 */
export async function hydrateFromIndexedDb(): Promise<HydratedState> {
  const fallbackFormat = loadFormat();
  const fallbackProfile = loadCompanyProfile();
  const fallbackSaved = loadSavedCards(fallbackFormat);
  const fallbackWorkspace = loadWorkspaceCards(fallbackFormat);
  const fallbackRecent = loadRecentActivity();

  try {
    const alreadyMigrated = await kvGet<boolean>(KV_KEYS.MIGRATED);
    if (!alreadyMigrated) {
      await kvSet(KV_KEYS.FORMAT, fallbackFormat);
      await kvSet(KV_KEYS.PROFILE, fallbackProfile);
      await kvSet(KV_KEYS.RECENT, fallbackRecent.slice(0, 20));
      if (fallbackSaved.length > 0) {
        await replaceStore(STORE_CARDS, fallbackSaved);
      }
      if (fallbackWorkspace.length > 0) {
        await replaceStore(STORE_WORKSPACE, fallbackWorkspace);
      }
      await kvSet(KV_KEYS.MIGRATED, true);
    }

    const [format, companyProfile, savedCards, workspaceCards, recentActivity, lastBackupAt, backupDismissedDay] =
      await Promise.all([
        kvGet<JobCardFormat>(KV_KEYS.FORMAT),
        kvGet<CompanyProfile>(KV_KEYS.PROFILE),
        getAllFromStore<JobCardRecord>(STORE_CARDS),
        getAllFromStore<JobCardRecord>(STORE_WORKSPACE),
        kvGet<RecentActivityItem[]>(KV_KEYS.RECENT),
        kvGet<string>(KV_KEYS.LAST_BACKUP),
        kvGet<string>(KV_KEYS.BACKUP_DISMISSED_DAY),
      ]);

    const sortedSaved = [...savedCards].sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );

    return {
      format: format ?? fallbackFormat,
      companyProfile: companyProfile ?? fallbackProfile,
      savedCards: sortedSaved,
      workspaceCards,
      recentActivity: (recentActivity ?? fallbackRecent).slice(0, 20),
      lastBackupAt: lastBackupAt ?? null,
      backupDismissedDay: backupDismissedDay ?? null,
    };
  } catch {
    return {
      format: fallbackFormat,
      companyProfile: fallbackProfile,
      savedCards: fallbackSaved,
      workspaceCards: fallbackWorkspace,
      recentActivity: fallbackRecent,
      lastBackupAt: null,
      backupDismissedDay: null,
    };
  }
}

export async function dbSaveFormat(format: JobCardFormat): Promise<void> {
  try {
    await kvSet(KV_KEYS.FORMAT, format);
  } catch {
    // fallback handled by localStorage mirror in App
  }
}

export async function dbSaveProfile(profile: CompanyProfile): Promise<void> {
  try {
    await kvSet(KV_KEYS.PROFILE, profile);
  } catch {
    // ignore
  }
}

export async function dbSaveCards(cards: JobCardRecord[]): Promise<void> {
  try {
    await replaceStore(STORE_CARDS, cards);
  } catch {
    // ignore
  }
}

export async function dbSaveWorkspace(cards: JobCardRecord[]): Promise<void> {
  try {
    await replaceStore(STORE_WORKSPACE, cards);
  } catch {
    // ignore
  }
}

export async function dbSaveRecent(items: RecentActivityItem[]): Promise<void> {
  try {
    await kvSet(KV_KEYS.RECENT, items.slice(0, 20));
  } catch {
    // ignore
  }
}

export async function dbSaveLastBackupAt(iso: string): Promise<void> {
  try {
    await kvSet(KV_KEYS.LAST_BACKUP, iso);
  } catch {
    // ignore
  }
}

export async function dbSaveBackupDismissedDay(dayStr: string): Promise<void> {
  try {
    await kvSet(KV_KEYS.BACKUP_DISMISSED_DAY, dayStr);
  } catch {
    // ignore
  }
}

export function getTodayDayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isBackupDueToday(
  lastBackupAt: string | null,
  dismissedDay: string | null,
  savedCount: number
): boolean {
  if (savedCount <= 0) return false;
  const today = getTodayDayString();
  if (dismissedDay === today) return false;
  if (!lastBackupAt) return true;
  const lastMs = new Date(lastBackupAt).getTime();
  if (Number.isNaN(lastMs)) return true;
  const elapsedHours = (Date.now() - lastMs) / (1000 * 60 * 60);
  return elapsedHours >= 24;
}
