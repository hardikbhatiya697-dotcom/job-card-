import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  ConflictRecord,
  ManagedJobCard,
  ManagedSyncItem,
  PRODUCTION_STAGES,
  StagesMap,
  UserProfile,
} from '../types/jobCard';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createEmptyStages, generateSafeId } from './managedDb';

const COLLECTION_NAME = 'jobCards';

function sanitizeId(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || generateSafeId('jc');
}

function sanitizeStages(raw?: Partial<StagesMap>): StagesMap {
  const empty = createEmptyStages();
  for (const s of PRODUCTION_STAGES) {
    const incoming = raw?.[s.key];
    empty[s.key] = {
      status:
        incoming?.status === 'Completed' || incoming?.status === 'In Progress'
          ? incoming.status
          : 'Pending',
      updatedAt: String(incoming?.updatedAt || '').slice(0, 40),
      operator: String(incoming?.operator || '').slice(0, 100),
      notes: String(incoming?.notes || '').slice(0, 300),
    };
  }
  return empty;
}

/** Strictly matches Firestore security rule schema, key allowlist, and length caps */
export function sanitizeCardForFirestore(
  card: ManagedJobCard,
  actorUid: string,
  actorName: string
): Omit<ManagedJobCard, 'syncPending'> {
  const safeUid = sanitizeId(actorUid);
  const qty = Number(card.quantity);
  return {
    id: sanitizeId(card.id),
    jobCardNo: String(card.jobCardNo || 'LPE-JC').trim().slice(0, 64),
    customerName: String(card.customerName || 'Customer').trim().slice(0, 160),
    poNumber: String(card.poNumber || '').trim().slice(0, 80),
    orderNumber: String(card.orderNumber || '').trim().slice(0, 80),
    drawingNumber: String(card.drawingNumber || '').trim().slice(0, 80),
    material: String(card.material || '').trim().slice(0, 120),
    quantity: Number.isFinite(qty) && qty >= 0 ? qty : 0,
    jobDescription: String(card.jobDescription || '').trim().slice(0, 1000),
    date: String(card.date || '').trim().slice(0, 20),
    remarks: String(card.remarks || '').trim().slice(0, 1000),
    status:
      card.status === 'Completed' || card.status === 'In Progress'
        ? card.status
        : 'Pending',
    stages: sanitizeStages(card.stages),
    ownerUid: sanitizeId(card.ownerUid || safeUid),
    ownerName: String(card.ownerName || actorName || 'Engineer').slice(0, 120),
    updatedByUid: safeUid,
    updatedByName: String(actorName || 'Engineer').slice(0, 120),
    createdAt: String(card.createdAt || new Date().toISOString()).slice(0, 40),
    updatedAt: String(card.updatedAt || new Date().toISOString()).slice(0, 40),
    updatedAtMs:
      typeof card.updatedAtMs === 'number' && card.updatedAtMs >= 0
        ? card.updatedAtMs
        : Date.now(),
    version: typeof card.version === 'number' && card.version >= 1 ? card.version : 1,
    deletedAt: String(card.deletedAt || '').slice(0, 40),
    deletedAtMs:
      typeof card.deletedAtMs === 'number' && card.deletedAtMs >= 0
        ? card.deletedAtMs
        : 0,
  };
}

export interface ManagedSyncResult {
  remainingQueue: ManagedSyncItem[];
  syncedCardIds: string[];
  conflictsFound: ConflictRecord[];
  remoteOverrides: ManagedJobCard[];
  hadError: boolean;
}

/**
 * Uploads queued offline mutations to Firestore safely:
 * - Prevents duplicate creation using unique card ID
 * - Detects conflicts without silently overwriting remote changes
 * - Retains failed items in the queue with error context for manual retry
 */
export async function processManagedSyncQueue(
  queue: ManagedSyncItem[],
  user: UserProfile
): Promise<ManagedSyncResult> {
  const remainingQueue: ManagedSyncItem[] = [];
  const syncedCardIds: string[] = [];
  const conflictsFound: ConflictRecord[] = [];
  const remoteOverrides: ManagedJobCard[] = [];
  let hadError = false;

  for (const item of queue) {
    const path = `${COLLECTION_NAME}/${item.cardId}`;
    const ref = doc(db, COLLECTION_NAME, item.cardId);

    try {
      if (item.action === 'delete') {
        if (user.role !== 'admin') {
          remainingQueue.push({
            ...item,
            status: 'failed',
            attempts: item.attempts + 1,
            lastError: 'Only Admin users can delete cloud records.',
          });
          hadError = true;
          continue;
        }
        await deleteDoc(ref);
        syncedCardIds.push(item.cardId);
        continue;
      }

      const payload = sanitizeCardForFirestore(
        item.payload,
        user.uid,
        user.displayName
      );
      const existingSnap = await getDoc(ref);

      if (existingSnap.exists()) {
        const remote = existingSnap.data() as ManagedJobCard;
        const remoteModifiedAfterBase =
          remote.updatedAtMs > item.baseUpdatedAtMs &&
          remote.updatedByUid !== user.uid &&
          remote.updatedAtMs !== payload.updatedAtMs;

        if (remoteModifiedAfterBase && item.action === 'update') {
          // Conflict detected! Keep BOTH versions for user review — never silently overwrite
          conflictsFound.push({
            id: generateSafeId('cf'),
            cardId: item.cardId,
            jobCardNo: payload.jobCardNo,
            detectedAt: new Date().toISOString(),
            reason: `Cloud copy was updated by ${remote.updatedByName || 'another user'} while you edited offline.`,
            localCard: { ...payload, syncPending: true },
            remoteCard: { ...remote, syncPending: false },
          });
          remoteOverrides.push({ ...remote, syncPending: false });
          continue;
        }

        // Safe update — preserve original ownerUid and createdAt
        await setDoc(ref, {
          ...payload,
          ownerUid: remote.ownerUid,
          ownerName: remote.ownerName,
          createdAt: remote.createdAt,
        });
      } else {
        // Fresh create (or recreate if missing remotely)
        await setDoc(ref, payload);
      }

      syncedCardIds.push(item.cardId);
    } catch (error) {
      hadError = true;
      const errObj = handleFirestoreError(
        error,
        item.action === 'delete' ? OperationType.DELETE : OperationType.WRITE,
        path
      );
      remainingQueue.push({
        ...item,
        status: 'failed',
        attempts: item.attempts + 1,
        lastError: errObj.message.slice(0, 220),
      });
    }
  }

  return {
    remainingQueue,
    syncedCardIds,
    conflictsFound,
    remoteOverrides,
    hadError,
  };
}

/** Force-pushes a resolved conflict card to Firestore */
export async function pushResolvedCard(
  card: ManagedJobCard,
  user: UserProfile
): Promise<ManagedJobCard> {
  const path = `${COLLECTION_NAME}/${card.id}`;
  const ref = doc(db, COLLECTION_NAME, card.id);
  const nowMs = Date.now();
  const next: ManagedJobCard = {
    ...card,
    updatedAt: new Date(nowMs).toISOString(),
    updatedAtMs: nowMs,
    updatedByUid: user.uid,
    updatedByName: user.displayName,
    version: (card.version || 1) + 1,
    syncPending: false,
  };
  try {
    const clean = sanitizeCardForFirestore(next, user.uid, user.displayName);
    await setDoc(ref, clean);
    return next;
  } catch (error) {
    throw handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Real-time Firestore subscription (bounded to 250 docs for quota efficiency) */
export function subscribeToManagedJobCards(
  onData: (cards: ManagedJobCard[], fromCache: boolean) => void,
  onError: (err: Error) => void
): () => void {
  const path = COLLECTION_NAME;
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const cards: ManagedJobCard[] = snapshot.docs.map((d) => ({
        ...(d.data() as ManagedJobCard),
        syncPending: false,
      }));
      onData(cards, snapshot.metadata.fromCache);
    },
    (error) => {
      onError(handleFirestoreError(error, OperationType.LIST, path));
    }
  );
}
