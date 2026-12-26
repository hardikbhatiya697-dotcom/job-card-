import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  CardVersionEntry,
  JobCardRecord,
  SyncQueueItem,
} from '../types/jobCard';
import {
  db,
  handleFirestoreError,
  isValidCompanyCode,
  OperationType,
} from './firebase';
import { generateId } from '../data/defaultFormat';
import { RECYCLE_RETENTION_MS } from './db';

/** Strictly trims a string to maxLen so outgoing Firestore writes match firestore.rules bounds */
function cap(val: string | undefined, maxLen: number): string {
  const s = typeof val === 'string' ? val : '';
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

/** Sanitizes a Firestore document ID so it matches ^[a-zA-Z0-9_-]{1,128}$ */
function sanitizeDocId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return clean || generateId('id');
}

export interface RemoteCardDoc {
  id: string;
  companyCode: string;
  qrCode: string;
  values: JobCardRecord['values'];
  operations: JobCardRecord['operations'];
  formatSnapshot: JobCardRecord['formatSnapshot'];
  createdAt: string;
  updatedAt: string;
  updatedAtMs: number;
  updatedByDevice: string;
  version: number;
  lastPrintedAt?: string;
  deletedAt: string;
  deletedAtMs: number;
}

export function cardToFirestoreDoc(
  card: JobCardRecord,
  companyCode: string,
  deviceId: string,
  forceSoftDelete?: { deletedAt: string; deletedAtMs: number }
): RemoteCardDoc {
  const nowIso = new Date().toISOString();
  const updatedAt = cap(card.updatedAt || nowIso, 40);
  const updatedAtMs =
    typeof card.updatedAtMs === 'number' && card.updatedAtMs >= 0
      ? card.updatedAtMs
      : new Date(updatedAt).getTime() || Date.now();
  const deletedAt = cap(
    forceSoftDelete ? forceSoftDelete.deletedAt : card.deletedAt || '',
    40
  );
  const deletedAtMs = forceSoftDelete
    ? forceSoftDelete.deletedAtMs
    : typeof card.deletedAtMs === 'number'
      ? card.deletedAtMs
      : deletedAt
        ? new Date(deletedAt).getTime() || 0
        : 0;

  const docObj: RemoteCardDoc = {
    id: sanitizeDocId(card.id),
    companyCode,
    qrCode: cap(card.qrCode, 1500),
    values: { ...card.values },
    operations: (card.operations || []).slice(0, 60).map((op) => ({
      rowId: cap(op.rowId, 80),
      operationName: cap(op.operationName, 80),
      date: cap(op.date, 40),
      machineNo: cap(op.machineNo, 60),
      operationSequenceNo: cap(op.operationSequenceNo, 60),
      operatorCode: cap(op.operatorCode, 60),
      totalQuantity: cap(op.totalQuantity, 40),
    })),
    formatSnapshot: {
      labels: { ...card.formatSnapshot.labels },
      operations: (card.formatSnapshot.operations || []).slice(0, 60).map((t) => ({
        id: cap(t.id, 80),
        name: cap(t.name, 80),
      })),
    },
    createdAt: cap(card.createdAt || nowIso, 40),
    updatedAt,
    updatedAtMs,
    updatedByDevice: cap(card.updatedByDevice || deviceId, 80),
    version: Math.max(1, typeof card.version === 'number' ? card.version : 1),
    deletedAt,
    deletedAtMs,
  };

  if (card.lastPrintedAt) {
    docObj.lastPrintedAt = cap(card.lastPrintedAt, 40);
  }
  return docObj;
}

export function firestoreDocToCard(remote: RemoteCardDoc): JobCardRecord {
  const card: JobCardRecord = {
    id: remote.id,
    qrCode: remote.qrCode || '',
    values: remote.values,
    operations: Array.isArray(remote.operations) ? remote.operations : [],
    formatSnapshot: remote.formatSnapshot,
    createdAt: remote.createdAt,
    updatedAt: remote.updatedAt,
    updatedAtMs: remote.updatedAtMs,
    updatedByDevice: remote.updatedByDevice,
    version: remote.version || 1,
    deletedAt: remote.deletedAt || '',
    deletedAtMs: remote.deletedAtMs || 0,
    syncPending: false,
  };
  if (remote.lastPrintedAt) {
    card.lastPrintedAt = remote.lastPrintedAt;
  }
  return card;
}

export function buildVersionEntry(
  card: JobCardRecord,
  companyCode: string,
  reason: 'conflict' | 'edit' | 'delete',
  sourceDevice: string
): CardVersionEntry {
  const now = new Date().toISOString();
  return {
    id: sanitizeDocId(generateId('ver')),
    cardId: sanitizeDocId(card.id),
    companyCode,
    reason,
    savedAt: now,
    sourceDevice: cap(sourceDevice, 80),
    snapshot: { ...card, syncPending: false },
  };
}

/** Ensures the parent /companies/{companyCode} doc exists for the shared workspace */
export async function ensureCompanyDoc(
  companyCode: string,
  companyName: string,
  deviceId: string
): Promise<void> {
  if (!isValidCompanyCode(companyCode)) return;
  const path = `companies/${companyCode}`;
  const ref = doc(db, 'companies', companyCode);
  try {
    const snap = await getDoc(ref);
    const now = new Date().toISOString();
    if (!snap.exists()) {
      await setDoc(ref, {
        companyCode,
        companyName: cap(companyName || 'Leak-Proof Engineering (1) Pvt. Ltd', 160),
        updatedAt: now,
        updatedByDevice: cap(deviceId, 80),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function uploadVersionSnapshot(entry: CardVersionEntry): Promise<void> {
  const path = `companies/${entry.companyCode}/cards/${entry.cardId}/versions/${entry.id}`;
  try {
    const ref = doc(
      db,
      'companies',
      entry.companyCode,
      'cards',
      entry.cardId,
      'versions',
      entry.id
    );
    await setDoc(ref, {
      id: entry.id,
      cardId: entry.cardId,
      companyCode: entry.companyCode,
      reason: entry.reason,
      savedAt: cap(entry.savedAt, 40),
      sourceDevice: cap(entry.sourceDevice, 80),
      snapshot: {
        qrCode: cap(entry.snapshot.qrCode, 1500),
        values: entry.snapshot.values,
        operations: (entry.snapshot.operations || []).slice(0, 60),
        formatSnapshot: entry.snapshot.formatSnapshot,
        updatedAt: cap(entry.snapshot.updatedAt, 40),
        updatedAtMs: entry.snapshot.updatedAtMs || Date.now(),
        updatedByDevice: cap(entry.snapshot.updatedByDevice || entry.sourceDevice, 80),
        version: entry.snapshot.version || 1,
      },
    });
  } catch (error) {
    // Non-fatal: version is already saved locally in IndexedDB
    console.warn('Version snapshot upload skipped:', path, error);
  }
}

export interface PushQueueResult {
  remainingQueue: SyncQueueItem[];
  resolvedConflicts: CardVersionEntry[];
  remoteWinners: JobCardRecord[];
  syncedCardIds: string[];
  hadError: boolean;
}

/**
 * Processes pending offline mutations against Firestore.
 * Uses latest-edit-wins (`updatedAtMs`); older version is always preserved in History.
 */
export async function processSyncQueue(
  companyCode: string,
  deviceId: string,
  queue: SyncQueueItem[]
): Promise<PushQueueResult> {
  const remainingQueue: SyncQueueItem[] = [];
  const resolvedConflicts: CardVersionEntry[] = [];
  const remoteWinners: JobCardRecord[] = [];
  const syncedCardIds: string[] = [];
  let hadError = false;

  if (!isValidCompanyCode(companyCode) || queue.length === 0) {
    return {
      remainingQueue: queue,
      resolvedConflicts,
      remoteWinners,
      syncedCardIds,
      hadError: false,
    };
  }

  for (const item of queue) {
    if (item.companyCode !== companyCode) {
      remainingQueue.push(item);
      continue;
    }

    const cardId = sanitizeDocId(item.cardId);
    const path = `companies/${companyCode}/cards/${cardId}`;
    const ref = doc(db, 'companies', companyCode, 'cards', cardId);

    try {
      if (item.action === 'upsert' && item.cardSnapshot) {
        const localDoc = cardToFirestoreDoc(item.cardSnapshot, companyCode, deviceId);
        const existingSnap = await getDoc(ref);

        if (!existingSnap.exists()) {
          await setDoc(ref, localDoc);
          syncedCardIds.push(cardId);
        } else {
          const remote = existingSnap.data() as RemoteCardDoc;
          const remoteMs = typeof remote.updatedAtMs === 'number' ? remote.updatedAtMs : 0;

          if (remoteMs > localDoc.updatedAtMs) {
            // Remote is newer — latest edit wins, keep local edit safely in Conflict History!
            const oldLocalEntry = buildVersionEntry(
              item.cardSnapshot,
              companyCode,
              'conflict',
              localDoc.updatedByDevice
            );
            resolvedConflicts.push(oldLocalEntry);
            void uploadVersionSnapshot(oldLocalEntry);
            remoteWinners.push(firestoreDocToCard(remote));
            syncedCardIds.push(cardId);
          } else {
            // Local is newer (or equal) — preserve older remote version in History if different
            if (remote.updatedAtMs !== localDoc.updatedAtMs) {
              const oldRemoteCard = firestoreDocToCard(remote);
              const oldRemoteEntry = buildVersionEntry(
                oldRemoteCard,
                companyCode,
                'conflict',
                remote.updatedByDevice || 'remote'
              );
              resolvedConflicts.push(oldRemoteEntry);
              void uploadVersionSnapshot(oldRemoteEntry);
            }
            const updatePayload: Record<string, unknown> = {
              qrCode: localDoc.qrCode,
              values: localDoc.values,
              operations: localDoc.operations,
              formatSnapshot: localDoc.formatSnapshot,
              updatedAt: localDoc.updatedAt,
              updatedAtMs: localDoc.updatedAtMs,
              updatedByDevice: localDoc.updatedByDevice,
              version: Math.max((remote.version || 1) + 1, localDoc.version),
            };
            if (localDoc.lastPrintedAt) {
              updatePayload.lastPrintedAt = localDoc.lastPrintedAt;
            }
            await updateDoc(ref, updatePayload);
            syncedCardIds.push(cardId);
          }
        }
      } else if (item.action === 'delete') {
        const now = new Date().toISOString();
        const nowMs = Date.now();
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          const remote = existingSnap.data() as RemoteCardDoc;
          const deletedEntry = buildVersionEntry(
            firestoreDocToCard(remote),
            companyCode,
            'delete',
            deviceId
          );
          resolvedConflicts.push(deletedEntry);
          void uploadVersionSnapshot(deletedEntry);
          await updateDoc(ref, {
            deletedAt: now,
            deletedAtMs: nowMs,
            updatedAt: now,
            updatedAtMs: nowMs,
            updatedByDevice: cap(deviceId, 80),
            version: (remote.version || 1) + 1,
          });
        } else if (item.cardSnapshot) {
          const softDeleted = cardToFirestoreDoc(item.cardSnapshot, companyCode, deviceId, {
            deletedAt: now,
            deletedAtMs: nowMs,
          });
          await setDoc(ref, softDeleted);
        }
        syncedCardIds.push(cardId);
      } else if (item.action === 'restore') {
        const now = new Date().toISOString();
        const nowMs = Date.now();
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          const remote = existingSnap.data() as RemoteCardDoc;
          await updateDoc(ref, {
            deletedAt: '',
            deletedAtMs: 0,
            updatedAt: now,
            updatedAtMs: nowMs,
            updatedByDevice: cap(deviceId, 80),
            version: (remote.version || 1) + 1,
          });
        } else if (item.cardSnapshot) {
          const restored = cardToFirestoreDoc(item.cardSnapshot, companyCode, deviceId, {
            deletedAt: '',
            deletedAtMs: 0,
          });
          await setDoc(ref, restored);
        }
        syncedCardIds.push(cardId);
      } else if (item.action === 'purge') {
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          const remote = existingSnap.data() as RemoteCardDoc;
          if (!remote.deletedAt) {
            await updateDoc(ref, {
              deletedAt: new Date().toISOString(),
              deletedAtMs: Date.now(),
              updatedAt: new Date().toISOString(),
              updatedAtMs: Date.now(),
              updatedByDevice: cap(deviceId, 80),
              version: (remote.version || 1) + 1,
            });
          }
          await deleteDoc(ref);
        }
        syncedCardIds.push(cardId);
      }
    } catch (error) {
      hadError = true;
      handleFirestoreError(error, OperationType.WRITE, path);
      remainingQueue.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    remainingQueue,
    resolvedConflicts,
    remoteWinners,
    syncedCardIds,
    hadError,
  };
}

/** Subscribes to live updates for all cards sharing the same Company Code */
export function subscribeToCompanyCards(
  companyCode: string,
  onRemoteCards: (remoteCards: JobCardRecord[], fromCache: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `companies/${companyCode}/cards`;
  const q = query(
    collection(db, path),
    where('companyCode', '==', companyCode),
    limit(500)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const cards: JobCardRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as RemoteCardDoc;
        if (data && data.id) {
          cards.push(firestoreDocToCard(data));
        }
      });
      onRemoteCards(cards, snapshot.metadata.fromCache);
    },
    (error) => {
      onError(handleFirestoreError(error, OperationType.LIST, path));
    }
  );
}

export interface MergeResult {
  nextSavedCards: JobCardRecord[];
  nextRecycleBin: JobCardRecord[];
  newConflicts: CardVersionEntry[];
  changed: boolean;
}

/**
 * Merges downloaded Firestore cards into local IndexedDB state:
 * - Latest edit (`updatedAtMs`) wins.
 * - Older version is preserved in `newConflicts` (History) so nothing is ever lost.
 * - Soft-deleted cards move to 30-day Recycle Bin (expired ones auto-purged).
 */
export function mergeRemoteIntoLocal(
  localSaved: JobCardRecord[],
  localRecycle: JobCardRecord[],
  remoteCards: JobCardRecord[],
  pendingCardIds: Set<string>,
  companyCode: string
): MergeResult {
  const activeMap = new Map(localSaved.map((c) => [c.id, c]));
  const recycleMap = new Map(localRecycle.map((c) => [c.id, c]));
  const newConflicts: CardVersionEntry[] = [];
  const cutoff = Date.now() - RECYCLE_RETENTION_MS;
  let changed = false;

  const getMs = (c: JobCardRecord) =>
    typeof c.updatedAtMs === 'number' && c.updatedAtMs > 0
      ? c.updatedAtMs
      : new Date(c.updatedAt || c.createdAt || 0).getTime() || 0;

  for (const remote of remoteCards) {
    // Do not overwrite cards waiting to be pushed from local offline queue
    if (pendingCardIds.has(remote.id)) continue;

    const isDeleted = Boolean(remote.deletedAt && remote.deletedAt.trim());
    const deletedMs =
      remote.deletedAtMs || (remote.deletedAt ? new Date(remote.deletedAt).getTime() : 0);

    // Skip expired >30 day deleted docs
    if (isDeleted && deletedMs > 0 && deletedMs < cutoff) {
      if (activeMap.delete(remote.id)) changed = true;
      if (recycleMap.delete(remote.id)) changed = true;
      continue;
    }

    const existingActive = activeMap.get(remote.id);
    const existingRecycle = recycleMap.get(remote.id);
    const localCurrent = existingActive ?? existingRecycle;
    const remoteMs = getMs(remote);
    const localMs = localCurrent ? getMs(localCurrent) : -1;

    if (!localCurrent) {
      if (isDeleted) {
        recycleMap.set(remote.id, { ...remote, syncPending: false });
      } else {
        activeMap.set(remote.id, { ...remote, syncPending: false });
      }
      changed = true;
      continue;
    }

    if (remoteMs > localMs) {
      // Remote is newer — preserve old local version if meaningfully different
      if (
        !isDeleted &&
        localCurrent.updatedAt !== remote.updatedAt &&
        !existingRecycle
      ) {
        newConflicts.push(
          buildVersionEntry(
            localCurrent,
            companyCode,
            'conflict',
            localCurrent.updatedByDevice || 'local'
          )
        );
      }
      if (isDeleted) {
        activeMap.delete(remote.id);
        recycleMap.set(remote.id, { ...remote, syncPending: false });
      } else {
        recycleMap.delete(remote.id);
        activeMap.set(remote.id, { ...remote, syncPending: false });
      }
      changed = true;
    } else if (
      remoteMs === localMs &&
      Boolean(existingActive) &&
      isDeleted
    ) {
      activeMap.delete(remote.id);
      recycleMap.set(remote.id, { ...remote, syncPending: false });
      changed = true;
    } else if (
      remoteMs === localMs &&
      Boolean(existingActive) &&
      existingActive?.syncPending
    ) {
      activeMap.set(remote.id, { ...existingActive, syncPending: false });
      changed = true;
    }
  }

  const nextSavedCards = Array.from(activeMap.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
  const nextRecycleBin = Array.from(recycleMap.values()).sort((a, b) =>
    (b.deletedAt || '').localeCompare(a.deletedAt || '')
  );

  return { nextSavedCards, nextRecycleBin, newConflicts, changed };
}
