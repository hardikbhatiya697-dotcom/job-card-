/**
 * IndexedDB Offline Storage Engine for Leak Proof Job Card
 * Stores job cards, pending synchronization queue, conflict records, and metadata.
 */
export const PRODUCTION_STAGES = [
  { key: 'welding', label: 'Welding', order: 1 },
  { key: 'hydroTesting', label: 'Hydro Testing', order: 2 },
  { key: 'blasting', label: 'Blasting', order: 3 },
  { key: 'pickling', label: 'Pickling', order: 4 },
  { key: 'buffing', label: 'Buffing', order: 5 },
  { key: 'painting', label: 'Painting', order: 6 },
  { key: 'assembly', label: 'Assembly', order: 7 },
  { key: 'dispatch', label: 'Dispatch', order: 8 },
];

const DB_NAME = 'leak_proof_job_card_idb';
const DB_VERSION = 1;
const STORE_CARDS = 'jobCards';
const STORE_QUEUE = 'syncQueue';
const STORE_CONFLICTS = 'conflicts';
const STORE_META = 'meta';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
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
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function putItem(storeName, item) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItem(storeName, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMeta(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function setMeta(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function createEmptyStages() {
  const stages = {};
  for (const s of PRODUCTION_STAGES) {
    stages[s.key] = { status: 'Pending', updatedAt: '', operator: '', notes: '' };
  }
  return stages;
}

export function computeStatus(stages) {
  const list = PRODUCTION_STAGES.map((s) => (stages[s.key] && stages[s.key].status) || 'Pending');
  if (list.every((st) => st === 'Completed')) return 'Completed';
  if (list.some((st) => st === 'In Progress' || st === 'Completed')) return 'In Progress';
  return 'Pending';
}

export function makeId(prefix = 'jc') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function generateJobCardNo(cards) {
  const year = new Date().getFullYear();
  const rx = new RegExp(`^LPE-JC-${year}-(\\d+)$`, 'i');
  let max = 0;
  for (const c of cards) {
    const match = rx.exec(c.jobCardNo || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `LPE-JC-${year}-${String(max + 1).padStart(4, '0')}`;
}

export const LocalDB = {
  getCards: async () => (await getAll(STORE_CARDS)).sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)),
  saveCard: (card) => putItem(STORE_CARDS, card),
  deleteCard: (id) => deleteItem(STORE_CARDS, id),

  getQueue: async () => (await getAll(STORE_QUEUE)).sort((a, b) => (a.queuedAtMs || 0) - (b.queuedAtMs || 0)),
  saveQueueItem: (item) => putItem(STORE_QUEUE, item),
  deleteQueueItem: (id) => deleteItem(STORE_QUEUE, id),

  getConflicts: async () => (await getAll(STORE_CONFLICTS)).sort((a, b) => (b.detectedAt || '').localeCompare(a.detectedAt || '')),
  saveConflict: (cf) => putItem(STORE_CONFLICTS, cf),
  deleteConflict: (id) => deleteItem(STORE_CONFLICTS, id),

  getMeta,
  setMeta,
};
