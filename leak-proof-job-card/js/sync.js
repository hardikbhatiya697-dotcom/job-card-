/**
 * Conflict-Safe Synchronization Engine for Leak Proof Job Card
 * - Queues create/update/delete operations offline in IndexedDB
 * - Prevents duplicates via unique document IDs
 * - Detects conflicts without silently overwriting remote changes
 * - Supports manual retry for failed items
 */
import { LocalDB, makeId } from './database.js';
import { FirebaseService } from './firebase.js';

export const SyncEngine = {
  inFlight: false,

  async enqueue(action, card, baseUpdatedAtMs) {
    const queue = await LocalDB.getQueue();
    // Deduplicate pending upsert for same card ID so latest local edit uploads cleanly
    if (action !== 'delete') {
      for (const existing of queue) {
        if (existing.cardId === card.id && existing.action !== 'delete') {
          await LocalDB.deleteQueueItem(existing.id);
        }
      }
    }
    const item = {
      id: makeId('sq'),
      cardId: card.id,
      action,
      payload: { ...card },
      baseUpdatedAtMs: baseUpdatedAtMs ?? card.updatedAtMs ?? 0,
      queuedAt: new Date().toISOString(),
      queuedAtMs: Date.now(),
      attempts: 0,
      status: 'pending',
      lastError: '',
    };
    await LocalDB.saveQueueItem(item);
    return item;
  },

  async flush(user, onUpdate) {
    if (this.inFlight || !navigator.onLine || !FirebaseService.enabled || !user) {
      return { synced: 0, failed: 0, conflicts: 0 };
    }

    this.inFlight = true;
    let synced = 0;
    let failed = 0;
    let conflicts = 0;

    try {
      const { doc, getDoc, setDoc, deleteDoc } = FirebaseService.sdk.fsMod;
      const queue = await LocalDB.getQueue();

      for (const item of queue) {
        const ref = doc(FirebaseService.db, 'jobCards', item.cardId);
        try {
          if (item.action === 'delete') {
            if (user.role !== 'admin') {
              await LocalDB.saveQueueItem({
                ...item,
                status: 'failed',
                attempts: item.attempts + 1,
                lastError: 'Only Admin users can delete cloud records.',
              });
              failed++;
              continue;
            }
            await deleteDoc(ref);
            await LocalDB.deleteQueueItem(item.id);
            synced++;
            continue;
          }

          const clean = { ...item.payload };
          delete clean.syncPending;
          clean.updatedByUid = user.uid;
          clean.updatedByName = user.displayName;

          const snap = await getDoc(ref);
          if (snap.exists()) {
            const remote = snap.data();
            const isConflict =
              item.action === 'update' &&
              remote.updatedAtMs > item.baseUpdatedAtMs &&
              remote.updatedByUid !== user.uid &&
              remote.updatedAtMs !== clean.updatedAtMs;

            if (isConflict) {
              await LocalDB.saveConflict({
                id: makeId('cf'),
                cardId: item.cardId,
                jobCardNo: clean.jobCardNo,
                detectedAt: new Date().toISOString(),
                reason: `Cloud copy was updated by ${remote.updatedByName || 'another user'} while offline.`,
                localCard: { ...clean, syncPending: true },
                remoteCard: { ...remote, syncPending: false },
              });
              await LocalDB.saveCard({ ...remote, syncPending: false });
              await LocalDB.deleteQueueItem(item.id);
              conflicts++;
              continue;
            }

            clean.ownerUid = remote.ownerUid;
            clean.ownerName = remote.ownerName;
            clean.createdAt = remote.createdAt;
          } else {
            clean.ownerUid = user.uid;
            clean.ownerName = user.displayName;
          }

          await setDoc(ref, clean);
          await LocalDB.saveCard({ ...clean, syncPending: false });
          await LocalDB.deleteQueueItem(item.id);
          synced++;
        } catch (err) {
          failed++;
          await LocalDB.saveQueueItem({
            ...item,
            status: 'failed',
            attempts: item.attempts + 1,
            lastError: String(err && err.message ? err.message : err).slice(0, 200),
          });
        }
      }

      if (failed === 0) {
        await LocalDB.setMeta('lastSyncAt', new Date().toISOString());
      }
      if (onUpdate) await onUpdate();
      return { synced, failed, conflicts };
    } finally {
      this.inFlight = false;
    }
  },

  subscribeRemote(onMerged) {
    if (!FirebaseService.enabled) return () => {};
    const { collection, limit, onSnapshot, query } = FirebaseService.sdk.fsMod;
    const q = query(collection(FirebaseService.db, 'jobCards'), limit(250));

    return onSnapshot(q, async (snapshot) => {
      const queue = await LocalDB.getQueue();
      const pendingIds = new Set(queue.map((x) => x.cardId));
      const locals = await LocalDB.getCards();
      const localMap = new Map(locals.map((c) => [c.id, c]));

      for (const d of snapshot.docs) {
        const remote = d.data();
        const local = localMap.get(remote.id);
        if (pendingIds.has(remote.id) && local && local.updatedAtMs !== remote.updatedAtMs) {
          await LocalDB.saveConflict({
            id: makeId('cf'),
            cardId: remote.id,
            jobCardNo: remote.jobCardNo,
            detectedAt: new Date().toISOString(),
            reason: `Remote update by ${remote.updatedByName || 'another user'} conflicts with your unsynced edit.`,
            localCard: local,
            remoteCard: remote,
          });
          continue;
        }
        await LocalDB.saveCard({ ...remote, syncPending: false });
      }
      if (onMerged) await onMerged();
    });
  },
};
