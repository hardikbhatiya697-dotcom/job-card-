import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Eye,
  FolderOpen,
  History,
  Home,
  LayoutDashboard,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Save,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppTab,
  CardVersionEntry,
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  JobCardValues,
  OperationRowValues,
  RecentActivityItem,
  SyncQueueItem,
  SyncStatus,
} from './types/jobCard';
import {
  cloneCardAsNew,
  cloneFormat,
  createBlankRecord,
  createDefaultFormat,
  generateId,
} from './data/defaultFormat';
import {
  exportFullBackup,
  loadCompanyProfile,
  loadFormat,
  loadRecentActivity,
  loadSavedCards,
  loadWorkspaceCards,
  matchesCardQuery,
  parseFullBackup,
  saveCardsList,
  saveCompanyProfile,
  saveFormat,
  saveRecentActivity,
  saveWorkspaceCards,
} from './utils/storage';
import {
  dbSaveBackupDismissedDay,
  dbSaveCards,
  dbSaveCompanyCode,
  dbSaveFormat,
  dbSaveLastAutoBackupDay,
  dbSaveLastBackupAt,
  dbSaveLastSyncedAt,
  dbSaveProfile,
  dbSaveRecent,
  dbSaveRecycleBin,
  dbSaveSyncQueue,
  dbSaveVersionHistory,
  dbSaveWorkspace,
  getTodayDayString,
  hydrateFromIndexedDb,
  isBackupDueToday,
} from './utils/db';
import {
  fetchOrInitUserProfile,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  testFirestoreConnection,
} from './utils/firebase';
import {
  applyTheme,
  getSavedTheme,
  hydrateManagedDb,
  saveManagedCards,
  saveManagedConflicts,
  saveManagedLastSync,
  saveManagedQueue,
} from './utils/managedDb';
import {
  processManagedSyncQueue,
  pushResolvedCard,
  subscribeToManagedJobCards,
} from './utils/managedSync';
import {
  buildVersionEntry,
  ensureCompanyDoc,
  mergeRemoteIntoLocal,
  processSyncQueue,
  subscribeToCompanyCards,
} from './utils/syncEngine';
import { printA4Document } from './utils/nativePlatform';
import { buildCardDetailsQrText, findCardByScan, getJobCardQrPayload } from './utils/qr';
import { getUniqueCards } from './utils/analytics';
import { JobCardSheet } from './components/JobCardSheet';
import { CardQRCode } from './components/CardQRCode';
import { DashboardView } from './components/DashboardView';
import { ReportsView } from './components/ReportsView';
import { A4PrintPages, chunkCardsIntoPages } from './components/A4PrintPages';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { HistoryDrawer } from './components/HistoryDrawer';
import { RecentView } from './components/RecentView';
import { FormatEditView } from './components/FormatEditView';
import { CompanyProfileView } from './components/CompanyProfileView';
import { ScannerModal, ScanMode } from './components/ScannerModal';
import { QRPreviewModal } from './components/QRPreviewModal';
import { CompanyCodeModal } from './components/CompanyCodeModal';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductionManagerView } from './components/ProductionManagerView';
import type {
  ConflictRecord,
  ManagedJobCard,
  ManagedSyncItem,
  UserProfile,
} from './types/jobCard';

/** Returns true if any header, operation row, or final inspection box has user text */
function isCardFilled(card: JobCardRecord): boolean {
  const hasValue = Object.values(card.values).some((v) => v.trim().length > 0);
  if (hasValue) return true;
  return card.operations.some(
    (r) =>
      r.date.trim().length > 0 ||
      r.machineNo.trim().length > 0 ||
      r.operationSequenceNo.trim().length > 0 ||
      r.operatorCode.trim().length > 0 ||
      r.totalQuantity.trim().length > 0
  );
}

interface ScanTarget {
  mode: ScanMode;
  cardId?: string;
  rowId?: string;
  field?: 'machineNo' | 'operatorCode';
  contextLabel?: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('manager');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [managedReady, setManagedReady] = useState(false);
  const [managedCards, setManagedCards] = useState<ManagedJobCard[]>([]);
  const [managedQueue, setManagedQueue] = useState<ManagedSyncItem[]>([]);
  const [managedConflicts, setManagedConflicts] = useState<ConflictRecord[]>([]);
  const [managedLastSync, setManagedLastSync] = useState<string | null>(null);
  const [managedSyncing, setManagedSyncing] = useState(false);
  const managedSyncLockRef = useRef(false);
  const managedQueueRef = useRef<ManagedSyncItem[]>([]);
  const managedCardsRef = useRef<ManagedJobCard[]>([]);
  const [dashboardSubTab, setDashboardSubTab] = useState<'overview' | 'reports'>('overview');
  const [cardCountMode, setCardCountMode] = useState<1 | 2>(() => {
    const f = loadFormat();
    return loadWorkspaceCards(f).length >= 2 ? 2 : 1;
  });
  const [dirtyCardIds, setDirtyCardIds] = useState<Set<string>>(() => new Set());
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [dbReady, setDbReady] = useState(false);

  const [format, setFormat] = useState<JobCardFormat>(() => loadFormat());
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() =>
    loadCompanyProfile()
  );
  const [savedCards, setSavedCards] = useState<JobCardRecord[]>(() =>
    loadSavedCards(loadFormat())
  );
  const [workspaceCards, setWorkspaceCards] = useState<JobCardRecord[]>(() => {
    const f = loadFormat();
    const loaded = loadWorkspaceCards(f);
    return loaded.length > 0 ? loaded : [createBlankRecord(f)];
  });
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>(() =>
    loadRecentActivity()
  );

  // Offline-first Sync, Conflict History & 30-day Recycle Bin state
  const [companyCode, setCompanyCode] = useState('');
  const [companyCodeModalOpen, setCompanyCodeModalOpen] = useState(false);
  const [deviceId, setDeviceId] = useState('WEB-LOCAL');
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [recycleBin, setRecycleBin] = useState<JobCardRecord[]>([]);
  const [versionHistory, setVersionHistory] = useState<CardVersionEntry[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    typeof navigator !== 'undefined' && navigator.onLine ? 'synced' : 'offline'
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [, setLastSyncedAt] = useState<string | null>(null);
  const syncInFlightRef = useRef(false);
  const savedCardsRef = useRef<JobCardRecord[]>([]);
  const recycleBinRef = useRef<JobCardRecord[]>([]);
  const syncQueueRef = useRef<SyncQueueItem[]>([]);

  // Daily backup & auto-backup state (persisted in IndexedDB)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [lastAutoBackupDay, setLastAutoBackupDay] = useState<string | null>(null);
  const [backupDismissedDay, setBackupDismissedDay] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  // Print queue shared identically by PrintPreviewModal & window.print() / native APK print
  const [printQueue, setPrintQueue] = useState<JobCardRecord[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  // QR / Barcode Scanner state
  const [scanTarget, setScanTarget] = useState<ScanTarget | null>(null);
  const [qrPreviewCard, setQrPreviewCard] = useState<JobCardRecord | null>(null);

  // Quiet Hinglish toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Keep fresh refs for async sync callbacks
  useEffect(() => {
    savedCardsRef.current = savedCards;
  }, [savedCards]);
  useEffect(() => {
    recycleBinRef.current = recycleBin;
  }, [recycleBin]);
  useEffect(() => {
    syncQueueRef.current = syncQueue;
  }, [syncQueue]);
  useEffect(() => {
    managedQueueRef.current = managedQueue;
  }, [managedQueue]);
  useEffect(() => {
    managedCardsRef.current = managedCards;
  }, [managedCards]);

  // Apply Light / Dark theme class to <html>
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Hydrate Managed Production Job Cards IndexedDB
  useEffect(() => {
    let active = true;
    hydrateManagedDb().then((state) => {
      if (!active) return;
      setManagedCards(state.cards);
      setManagedQueue(state.queue);
      setManagedConflicts(state.conflicts);
      setManagedLastSync(state.lastSyncAt);
      setManagedReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!managedReady) return;
    void saveManagedCards(managedCards);
  }, [managedCards, managedReady]);

  useEffect(() => {
    if (!managedReady) return;
    void saveManagedQueue(managedQueue);
  }, [managedQueue, managedReady]);

  useEffect(() => {
    if (!managedReady) return;
    void saveManagedConflicts(managedConflicts);
  }, [managedConflicts, managedReady]);

  // Firebase Auth listener (Google Sign-In -> UserProfile RBAC)
  useEffect(() => {
    const unsub = subscribeAuth((fbUser) => {
      if (!fbUser) {
        setAuthUser(null);
        return;
      }
      void fetchOrInitUserProfile(fbUser).then((profile) => {
        setAuthUser(profile);
      });
    });
    return () => unsub();
  }, []);

  // Flush Managed Job Cards sync queue safely (detects conflicts instead of overwriting)
  const flushManagedSync = useCallback(async () => {
    if (!managedReady || !authUser || !isOnline || managedSyncLockRef.current) return;
    const pending = managedQueueRef.current;
    if (pending.length === 0) return;

    managedSyncLockRef.current = true;
    setManagedSyncing(true);
    try {
      const result = await processManagedSyncQueue(pending, authUser);
      setManagedQueue(result.remainingQueue);
      if (result.conflictsFound.length > 0) {
        setManagedConflicts((prev) => [...result.conflictsFound, ...prev]);
        showToast(`${result.conflictsFound.length} sync conflict(s) detected — review in Sync tab.`);
      }
      const syncedSet = new Set(result.syncedCardIds);
      const overrideMap = new Map(result.remoteOverrides.map((c) => [c.id, c]));
      if (syncedSet.size > 0 || overrideMap.size > 0) {
        setManagedCards((prev) =>
          prev.map((c) => {
            if (overrideMap.has(c.id)) return overrideMap.get(c.id)!;
            if (syncedSet.has(c.id)) return { ...c, syncPending: false };
            return c;
          })
        );
      }
      if (!result.hadError) {
        const now = new Date().toISOString();
        setManagedLastSync(now);
        void saveManagedLastSync(now);
      }
    } finally {
      managedSyncLockRef.current = false;
      setManagedSyncing(false);
    }
  }, [authUser, isOnline, managedReady, showToast]);

  // Auto-flush managed queue when online & signed in
  useEffect(() => {
    if (!managedReady || !authUser || !isOnline || managedQueue.length === 0) return;
    const t = window.setTimeout(() => {
      void flushManagedSync();
    }, 450);
    return () => window.clearTimeout(t);
  }, [authUser, flushManagedSync, isOnline, managedQueue.length, managedReady]);

  // Real-time Firestore listener for Managed Job Cards (gated on authenticated user)
  useEffect(() => {
    if (!managedReady || !authUser || !isOnline) return;
    const unsub = subscribeToManagedJobCards(
      (remoteCards) => {
        const pendingIds = new Set(managedQueueRef.current.map((q) => q.cardId));
        setManagedCards((prev) => {
          const map = new Map<string, ManagedJobCard>();
          for (const local of prev) map.set(local.id, local);
          const newConflicts: ConflictRecord[] = [];
          for (const remote of remoteCards) {
            const local = map.get(remote.id);
            if (pendingIds.has(remote.id) && local && local.updatedAtMs !== remote.updatedAtMs) {
              newConflicts.push({
                id: generateId('cf'),
                cardId: remote.id,
                jobCardNo: remote.jobCardNo,
                detectedAt: new Date().toISOString(),
                reason: `Remote update by ${remote.updatedByName || 'another user'} conflicts with your unsynced edit.`,
                localCard: local,
                remoteCard: remote,
              });
              continue;
            }
            map.set(remote.id, { ...remote, syncPending: false });
          }
          if (newConflicts.length > 0) {
            setManagedConflicts((existing) => {
              const seen = new Set(existing.map((c) => `${c.cardId}:${c.remoteCard.updatedAtMs}`));
              const fresh = newConflicts.filter(
                (c) => !seen.has(`${c.cardId}:${c.remoteCard.updatedAtMs}`)
              );
              return fresh.length > 0 ? [...fresh, ...existing] : existing;
            });
          }
          return Array.from(map.values()).sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        });
      },
      () => {
        // Handled quietly via offline fallback
      }
    );
    return () => unsub();
  }, [authUser, isOnline, managedReady]);

  const handleManagerSignIn = useCallback(async () => {
    try {
      const fbUser = await signInWithGoogle();
      const profile = await fetchOrInitUserProfile(fbUser);
      setAuthUser(profile);
      showToast(`Signed in as ${profile.displayName} (${profile.role}).`);
    } catch {
      showToast('Sign-in was cancelled or blocked. You can continue working offline.');
    }
  }, [showToast]);

  const handleManagerSignOut = useCallback(async () => {
    await signOutUser();
    setAuthUser(null);
    showToast('Signed out. Local IndexedDB records remain safe.');
  }, [showToast]);

  const handleSaveManagedCard = useCallback(
    (card: ManagedJobCard, isNew: boolean) => {
      const prev = managedCardsRef.current.find((c) => c.id === card.id);
      const baseUpdatedAtMs = prev?.updatedAtMs ?? card.updatedAtMs;
      setManagedCards((curr) => {
        const next = [card, ...curr.filter((c) => c.id !== card.id)];
        return next.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      });
      const queueItem: ManagedSyncItem = {
        id: generateId('mq'),
        cardId: card.id,
        action: isNew ? 'create' : 'update',
        payload: card,
        baseUpdatedAtMs,
        queuedAt: new Date().toISOString(),
        queuedAtMs: Date.now(),
        attempts: 0,
        status: 'pending',
      };
      setManagedQueue((curr) => [
        ...curr.filter((q) => !(q.cardId === card.id && q.action !== 'delete')),
        queueItem,
      ]);
      showToast(
        authUser && isOnline
          ? `${card.jobCardNo} saved & queued for sync.`
          : `${card.jobCardNo} saved offline in IndexedDB.`
      );
    },
    [authUser, isOnline, showToast]
  );

  const handleDeleteManagedCard = useCallback(
    (card: ManagedJobCard) => {
      if (authUser && authUser.role !== 'admin') {
        showToast('Only Admin users can delete job cards.');
        return;
      }
      setManagedCards((curr) => curr.filter((c) => c.id !== card.id));
      if (authUser) {
        const queueItem: ManagedSyncItem = {
          id: generateId('mq'),
          cardId: card.id,
          action: 'delete',
          payload: card,
          baseUpdatedAtMs: card.updatedAtMs,
          queuedAt: new Date().toISOString(),
          queuedAtMs: Date.now(),
          attempts: 0,
          status: 'pending',
        };
        setManagedQueue((curr) => [...curr.filter((q) => q.cardId !== card.id), queueItem]);
      }
      showToast(`${card.jobCardNo} deleted.`);
    },
    [authUser, showToast]
  );

  const handleResolveConflict = useCallback(
    async (conflict: ConflictRecord, choice: 'local' | 'remote') => {
      const winner = choice === 'local' ? conflict.localCard : conflict.remoteCard;
      setManagedConflicts((curr) => curr.filter((c) => c.id !== conflict.id));
      setManagedQueue((curr) => curr.filter((q) => q.cardId !== conflict.cardId));

      if (choice === 'local' && authUser && isOnline) {
        try {
          const pushed = await pushResolvedCard(winner, authUser);
          setManagedCards((curr) =>
            curr.map((c) => (c.id === pushed.id ? pushed : c))
          );
          showToast(`Conflict resolved: kept local copy of ${conflict.jobCardNo}.`);
          return;
        } catch {
          showToast('Could not push resolution right now — kept locally.');
        }
      }

      setManagedCards((curr) =>
        curr.map((c) => (c.id === winner.id ? { ...winner, syncPending: choice === 'local' } : c))
      );
      showToast(`Conflict resolved using ${choice} copy.`);
    },
    [authUser, isOnline, showToast]
  );

  // Listen to browser online/offline transitions
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Hydrate offline IndexedDB once on boot (auto-migrates any legacy localStorage records)
  useEffect(() => {
    let active = true;
    hydrateFromIndexedDb().then((state) => {
      if (!active) return;
      setFormat(state.format);
      setCompanyProfile(state.companyProfile);
      setSavedCards(state.savedCards);
      const nextWorkspace =
        state.workspaceCards.length > 0
          ? state.workspaceCards
          : [createBlankRecord(state.format)];
      setWorkspaceCards(nextWorkspace);
      setCardCountMode(nextWorkspace.length >= 2 ? 2 : 1);
      setRecentActivity(state.recentActivity);
      setSyncQueue(state.syncQueue);
      setRecycleBin(state.recycleBin);
      setVersionHistory(state.versionHistory);
      setCompanyCode(state.companyCode);
      setDeviceId(state.deviceId);
      setLastSyncedAt(state.lastSyncedAt);
      setLastBackupAt(state.lastBackupAt);
      setLastAutoBackupDay(state.lastAutoBackupDay);
      setBackupDismissedDay(state.backupDismissedDay);
      setDbReady(true);

      // Ask ONCE for Company Code only if user switches into the legacy A4 multi-device sync view
      // (keeps first load on the new Industrial Dashboard completely clean with zero arrival popups)

      // Startup Firestore connectivity probe (non-blocking)
      void testFirestoreConnection();
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist changes to IndexedDB (and keep localStorage mirrored safely as backup)
  useEffect(() => {
    if (!dbReady) return;
    void dbSaveFormat(format);
    saveFormat(format);
  }, [format, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveProfile(companyProfile);
    saveCompanyProfile(companyProfile);
  }, [companyProfile, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveCards(savedCards);
    saveCardsList(savedCards);
  }, [savedCards, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveWorkspace(workspaceCards);
    saveWorkspaceCards(workspaceCards);
  }, [workspaceCards, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveRecent(recentActivity);
    saveRecentActivity(recentActivity);
  }, [recentActivity, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveSyncQueue(syncQueue);
  }, [syncQueue, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveRecycleBin(recycleBin);
  }, [recycleBin, dbReady]);

  useEffect(() => {
    if (!dbReady) return;
    void dbSaveVersionHistory(versionHistory);
  }, [versionHistory, dbReady]);

  // Queue an offline mutation (upsert / delete / restore / purge)
  const enqueueSync = useCallback(
    (
      action: SyncQueueItem['action'],
      cardId: string,
      cardSnapshot?: JobCardRecord,
      overrideCode?: string
    ) => {
      const code = overrideCode ?? companyCode;
      if (!code) return;
      const now = new Date();
      const item: SyncQueueItem = {
        id: generateId('sq'),
        cardId,
        companyCode: code,
        action,
        cardSnapshot,
        queuedAt: now.toISOString(),
        queuedAtMs: now.getTime(),
        attempts: 0,
      };
      setSyncQueue((prev) => {
        // Deduplicate queued upsert for same cardId so latest snapshot uploads cleanly
        const filtered =
          action === 'upsert'
            ? prev.filter((q) => !(q.cardId === cardId && q.action === 'upsert'))
            : prev;
        return [...filtered, item];
      });
    },
    [companyCode]
  );

  // Flush queued changes to Firestore whenever online & Company Code is set
  const flushSyncQueue = useCallback(async () => {
    if (!dbReady || !companyCode || !isOnline || syncInFlightRef.current) return;
    const pending = syncQueueRef.current;
    if (pending.length === 0) {
      setSyncStatus('synced');
      return;
    }

    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      await ensureCompanyDoc(companyCode, companyProfile.name, deviceId);
      const result = await processSyncQueue(companyCode, deviceId, pending);
      setSyncQueue(result.remainingQueue);

      if (result.resolvedConflicts.length > 0) {
        setVersionHistory((prev) =>
          [...result.resolvedConflicts, ...prev].slice(0, 150)
        );
      }

      const syncedSet = new Set(result.syncedCardIds);
      const winnerMap = new Map(result.remoteWinners.map((c) => [c.id, c]));

      if (syncedSet.size > 0 || winnerMap.size > 0) {
        setSavedCards((prev) =>
          prev
            .map((c) => {
              if (winnerMap.has(c.id)) return winnerMap.get(c.id)!;
              if (syncedSet.has(c.id)) return { ...c, syncPending: false };
              return c;
            })
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        );
        if (winnerMap.size > 0) {
          setWorkspaceCards((prev) =>
            prev.map((c) => winnerMap.get(c.id) ?? c)
          );
          showToast('Sync conflict resolve hua — purana version History mein safe hai');
        }
      }

      if (result.hadError) {
        setSyncStatus('error');
      } else {
        const now = new Date().toISOString();
        setLastSyncedAt(now);
        void dbSaveLastSyncedAt(now);
        setSyncStatus('synced');
      }
    } catch {
      setSyncStatus('error');
    } finally {
      syncInFlightRef.current = false;
    }
  }, [companyCode, companyProfile.name, dbReady, deviceId, isOnline, showToast]);

  // Trigger queue upload when coming online or when queue gets new items
  useEffect(() => {
    if (!dbReady || !companyCode) return;
    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }
    if (syncQueue.length > 0) {
      const timer = window.setTimeout(() => {
        void flushSyncQueue();
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [companyCode, dbReady, flushSyncQueue, isOnline, syncQueue.length]);

  // Subscribe to real-time Firestore downloads for all devices sharing this Company Code
  useEffect(() => {
    if (!dbReady || !companyCode) return;
    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('syncing');
    void ensureCompanyDoc(companyCode, companyProfile.name, deviceId).catch(() => {
      // handled cleanly by snapshot error callback / offline fallback
    });

    const unsubscribe = subscribeToCompanyCards(
      companyCode,
      (remoteCards, fromCache) => {
        const pendingIds = new Set(syncQueueRef.current.map((q) => q.cardId));
        const merged = mergeRemoteIntoLocal(
          savedCardsRef.current,
          recycleBinRef.current,
          remoteCards,
          pendingIds,
          companyCode
        );
        if (merged.changed) {
          setSavedCards(merged.nextSavedCards);
          setRecycleBin(merged.nextRecycleBin);
        }
        if (merged.newConflicts.length > 0) {
          setVersionHistory((prev) =>
            [...merged.newConflicts, ...prev].slice(0, 150)
          );
          showToast('Dusre device se update mila — purana version History mein safe hai');
        }
        if (!fromCache && syncQueueRef.current.length === 0) {
          const now = new Date().toISOString();
          setLastSyncedAt(now);
          void dbSaveLastSyncedAt(now);
          setSyncStatus('synced');
        } else if (fromCache && !navigator.onLine) {
          setSyncStatus('offline');
        } else {
          setSyncStatus('synced');
        }
      },
      () => {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
      }
    );

    return () => unsubscribe();
  }, [companyCode, companyProfile.name, dbReady, deviceId, isOnline, showToast]);

  const handleSaveCompanyCode = useCallback(
    (code: string) => {
      setCompanyCode(code);
      void dbSaveCompanyCode(code);
      localStorage.removeItem('lpjc_company_code_skipped');
      setCompanyCodeModalOpen(false);
      // Queue existing local cards so first-time connection uploads everything
      const now = new Date();
      setSyncQueue((prev) => {
        const existingIds = new Set(prev.map((q) => `${q.action}:${q.cardId}`));
        const additions: SyncQueueItem[] = [];
        for (const card of savedCardsRef.current) {
          if (!existingIds.has(`upsert:${card.id}`)) {
            additions.push({
              id: generateId('sq'),
              cardId: card.id,
              companyCode: code,
              action: 'upsert',
              cardSnapshot: card,
              queuedAt: now.toISOString(),
              queuedAtMs: now.getTime(),
              attempts: 0,
            });
          }
        }
        return [...prev, ...additions];
      });
      showToast(`Company Code ${code} connect ho gaya! Sync chalu hai.`);
    },
    [showToast]
  );

  const handleSkipCompanyCode = useCallback(() => {
    localStorage.setItem('lpjc_company_code_skipped', '1');
    setCompanyCodeModalOpen(false);
    showToast('Offline mode active — kabhi bhi top bar se Company Code daal sakte hain');
  }, [showToast]);

  const showBackupReminder =
    dbReady && isBackupDueToday(lastBackupAt, backupDismissedDay, savedCards.length);

  const handleMarkBackupDone = useCallback(() => {
    const now = new Date().toISOString();
    const today = getTodayDayString();
    setLastBackupAt(now);
    setLastAutoBackupDay(today);
    void dbSaveLastBackupAt(now);
    void dbSaveLastAutoBackupDay(today);
  }, []);

  const handleQuickDailyBackup = useCallback(() => {
    exportFullBackup(format, companyProfile, savedCards, recentActivity, recycleBin);
    handleMarkBackupDone();
    showToast('Aaj ka backup download ho gaya!');
  }, [
    companyProfile,
    format,
    handleMarkBackupDone,
    recentActivity,
    recycleBin,
    savedCards,
    showToast,
  ]);

  // Automatic backup JSON file ONCE a day (second safety copy alongside IndexedDB + Firestore)
  useEffect(() => {
    if (!dbReady || savedCards.length === 0) return;
    const today = getTodayDayString();
    if (lastAutoBackupDay === today) return;
    const timer = window.setTimeout(() => {
      exportFullBackup(format, companyProfile, savedCards, recentActivity, recycleBin);
      const now = new Date().toISOString();
      setLastBackupAt(now);
      setLastAutoBackupDay(today);
      void dbSaveLastBackupAt(now);
      void dbSaveLastAutoBackupDay(today);
      showToast('Daily auto-backup JSON file save ho gayi!');
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [
    companyProfile,
    dbReady,
    format,
    lastAutoBackupDay,
    recentActivity,
    recycleBin,
    savedCards,
    showToast,
  ]);

  const handleDismissBackupToday = useCallback(() => {
    const today = getTodayDayString();
    setBackupDismissedDay(today);
    void dbSaveBackupDismissedDay(today);
  }, []);

  // Append to Recent (max 20 newest first)
  const recordRecent = useCallback(
    (cards: JobCardRecord[], action: 'saved' | 'printed') => {
      const now = new Date().toISOString();
      const newEntries: RecentActivityItem[] = cards.map((card) => ({
        cardId: card.id,
        action,
        timestamp: now,
        jobCardNo: card.values.jobCardNo,
        itemCode: card.values.itemCode,
        jobCardDt: card.values.jobCardDt,
      }));
      setRecentActivity((prev) => [...newEntries, ...prev].slice(0, 20));
    },
    []
  );

  // Upsert one or more cards into IndexedDB first, preserve old version if edited,
  // refresh plain-text QR payload, and queue upload for Firestore auto-sync.
  const upsertSavedCards = useCallback(
    (cardsToSave: JobCardRecord[]): JobCardRecord[] => {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const prevMap = new Map(savedCardsRef.current.map((c) => [c.id, c]));
      const oldVersions: CardVersionEntry[] = [];

      const refreshed: JobCardRecord[] = cardsToSave.map((card) => {
        const previous = prevMap.get(card.id);
        if (previous) {
          oldVersions.push(
            buildVersionEntry(
              previous,
              companyCode || 'LOCAL',
              'edit',
              previous.updatedByDevice || deviceId
            )
          );
        }
        return {
          ...card,
          qrCode: buildCardDetailsQrText(card),
          formatSnapshot: cloneFormat(card.formatSnapshot),
          updatedAt: now,
          updatedAtMs: nowMs,
          updatedByDevice: deviceId,
          version: (previous?.version || card.version || 0) + 1,
          deletedAt: '',
          deletedAtMs: 0,
          syncPending: Boolean(companyCode),
        };
      });
      const refreshedMap = new Map(refreshed.map((c) => [c.id, c]));

      if (oldVersions.length > 0) {
        setVersionHistory((prev) => [...oldVersions, ...prev].slice(0, 150));
      }

      setSavedCards((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const card of refreshed) {
          map.set(card.id, card);
        }
        return Array.from(map.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );
      });

      setWorkspaceCards((prev) =>
        prev.map((c) => refreshedMap.get(c.id) ?? c)
      );

      setDirtyCardIds((prev) => {
        const next = new Set(prev);
        for (const c of refreshed) next.delete(c.id);
        return next;
      });

      if (companyCode) {
        for (const card of refreshed) {
          enqueueSync('upsert', card.id, card);
        }
      }

      return refreshed;
    },
    [companyCode, deviceId, enqueueSync]
  );

  // Deduplicated pool of all saved + active workspace cards for live Dashboard & Reports
  const allUniqueCards = useMemo(
    () => getUniqueCards(savedCards, workspaceCards),
    [savedCards, workspaceCards]
  );

  const savedIdSet = useMemo(
    () => new Set(savedCards.map((c) => c.id)),
    [savedCards]
  );

  // Save-before-Print rule: filled cards must be saved (and have no unsaved edits) before printing
  const hasUnsavedFilledCard = useCallback(
    (cards: JobCardRecord[]) =>
      cards.some(
        (card) =>
          isCardFilled(card) &&
          (!savedIdSet.has(card.id) || dirtyCardIds.has(card.id))
      ),
    [dirtyCardIds, savedIdSet]
  );

  // Filtered workspace cards when searching on Home
  const visibleWorkspaceCards = useMemo(
    () => workspaceCards.filter((c) => matchesCardQuery(c, searchQuery)),
    [workspaceCards, searchQuery]
  );

  const allVisibleSelected =
    visibleWorkspaceCards.length > 0 &&
    visibleWorkspaceCards.every((c) => selectedIds.has(c.id));

  // Open real A4 Print Preview with exact queued cards (enforces Save-before-Print when requested)
  const openPrintPreview = useCallback(
    (cards: JobCardRecord[], enforceSaved = true) => {
      if (cards.length === 0) {
        showToast('Preview ke liye kam se kam 1 card chahiye');
        return;
      }
      if (enforceSaved && hasUnsavedFilledCard(cards)) {
        showToast('Pehle Save karo, phir print hoga');
        return;
      }
      setPrintQueue(cards);
      setPreviewOpen(true);
    },
    [hasUnsavedFilledCard, showToast]
  );

  // Execute system print dialog using exact same A4PrintPages layout
  const executePrint = useCallback(
    (cardsToPrint: JobCardRecord[], asPdfHint = false) => {
      if (cardsToPrint.length === 0) {
        showToast('Print ke liye kam se kam 1 card chahiye');
        return;
      }
      const now = new Date().toISOString();
      const stamped = cardsToPrint.map((c) => ({ ...c, lastPrintedAt: now }));
      const refreshed = upsertSavedCards(stamped);
      recordRecent(refreshed, 'printed');
      setPrintQueue(refreshed);
      if (asPdfHint) {
        showToast('Print dialog mein Destination "Save as PDF" chunein');
      }
      window.setTimeout(() => {
        void printA4Document();
      }, 120);
    },
    [recordRecent, showToast, upsertSavedCards]
  );

  // Multi-card editing handlers
  const handleAddCard = useCallback(() => {
    const fresh = createBlankRecord(format);
    setWorkspaceCards((prev) => [...prev, fresh]);
    setActiveTab('home');
    showToast('Naya Job Card add ho gaya');
    window.setTimeout(() => {
      const el = document.getElementById(`card-wrapper-${fresh.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [format, showToast]);

  const handleFocusEditCard = useCallback((cardId: string) => {
    const wrapper = document.getElementById(`card-wrapper-${cardId}`);
    if (!wrapper) return;
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      const firstInput = wrapper.querySelector(
        '.jobcard-sheet input, .jobcard-sheet textarea'
      ) as HTMLInputElement | HTMLTextAreaElement | null;
      firstInput?.focus();
    }, 180);
  }, []);

  const handleChangeCardValue = useCallback(
    (cardId: string, key: keyof JobCardValues, value: string) => {
      setWorkspaceCards((prev) =>
        prev.map((c) =>
          c.id === cardId
            ? {
                ...c,
                values: { ...c.values, [key]: value },
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
      setDirtyCardIds((prev) => {
        if (prev.has(cardId)) return prev;
        const next = new Set(prev);
        next.add(cardId);
        return next;
      });
    },
    []
  );

  const handleChangeCardOperation = useCallback(
    (
      cardId: string,
      rowId: string,
      field: keyof Omit<OperationRowValues, 'rowId' | 'operationName'>,
      value: string
    ) => {
      setWorkspaceCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          const exists = c.operations.some((r) => r.rowId === rowId);
          const nextOps = exists
            ? c.operations.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r))
            : [
                ...c.operations,
                {
                  rowId,
                  operationName:
                    c.formatSnapshot.operations.find((op) => op.id === rowId)?.name ?? '',
                  date: '',
                  machineNo: '',
                  operationSequenceNo: '',
                  operatorCode: '',
                  totalQuantity: '',
                  [field]: value,
                },
              ];
          return {
            ...c,
            operations: nextOps,
            updatedAt: new Date().toISOString(),
          };
        })
      );
      setDirtyCardIds((prev) => {
        if (prev.has(cardId)) return prev;
        const next = new Set(prev);
        next.add(cardId);
        return next;
      });
    },
    []
  );

  // Handle successful QR or barcode scan
  const handleScanSuccess = useCallback(
    (decodedText: string) => {
      const currentTarget = scanTarget;
      setScanTarget(null);
      if (!currentTarget) return;

      if (currentTarget.mode === 'card') {
        const allCardsMap = new Map<string, JobCardRecord>();
        for (const c of savedCards) allCardsMap.set(c.id, c);
        for (const c of workspaceCards) allCardsMap.set(c.id, c);
        const match = findCardByScan(decodedText, Array.from(allCardsMap.values()));
        if (!match) {
          showToast(`QR "${decodedText}" se koi Job Card nahi mila`);
          return;
        }
        setWorkspaceCards((prev) => {
          const exists = prev.some((c) => c.id === match.id);
          if (exists) return prev;
          return [match, ...prev];
        });
        setSearchQuery('');
        setActiveTab('home');
        showToast(
          match.values.jobCardNo
            ? `QR mila: Card ${match.values.jobCardNo} open ho gaya!`
            : 'QR mila: Job Card open ho gaya!'
        );
        window.setTimeout(() => {
          const el = document.getElementById(`card-wrapper-${match.id}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
        return;
      }

      if (
        currentTarget.cardId &&
        currentTarget.rowId &&
        currentTarget.field
      ) {
        handleChangeCardOperation(
          currentTarget.cardId,
          currentTarget.rowId,
          currentTarget.field,
          decodedText
        );
        showToast(
          currentTarget.field === 'machineNo'
            ? `Machine No fill hua: ${decodedText}`
            : `Operator Code fill hua: ${decodedText}`
        );
      }
    },
    [handleChangeCardOperation, savedCards, scanTarget, showToast, workspaceCards]
  );

  const handleSaveSingleCard = useCallback(
    (card: JobCardRecord) => {
      const [refreshed] = upsertSavedCards([card]);
      recordRecent([refreshed], 'saved');
      showToast(
        card.values.jobCardNo
          ? `Card ${card.values.jobCardNo} save ho gaya! QR refresh ho gaya.`
          : 'Card save ho gaya! QR refresh ho gaya.'
      );
    },
    [recordRecent, showToast, upsertSavedCards]
  );

  const handleDuplicateSingleCard = useCallback(
    (card: JobCardRecord) => {
      const copy = cloneCardAsNew(card);
      setWorkspaceCards((prev) => {
        const idx = prev.findIndex((c) => c.id === card.id);
        if (idx === -1) return [...prev, copy];
        const next = [...prev];
        next.splice(idx + 1, 0, copy);
        return next;
      });
      setDirtyCardIds((prev) => {
        const next = new Set(prev);
        next.add(copy.id);
        return next;
      });
      showToast('Card duplicate ho gaya (save karne par naya QR banega)');
    },
    [showToast]
  );

  const handleDeleteWorkspaceCard = useCallback(
    (cardId: string) => {
      setWorkspaceCards((prev) => {
        const remaining = prev.filter((c) => c.id !== cardId);
        return remaining.length > 0 ? remaining : [createBlankRecord(format)];
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
      setDirtyCardIds((prev) => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
      setConfirmDeleteId(null);
      showToast('Card screen se hata diya gaya');
    },
    [format, showToast]
  );

  // Soft-delete into 30-day Recycle Bin (syncs across devices & keeps history copy)
  const handleDeleteSavedCard = useCallback(
    (cardId: string) => {
      const target = savedCardsRef.current.find((c) => c.id === cardId);
      setSavedCards((prev) => prev.filter((c) => c.id !== cardId));
      if (!target) {
        showToast('Saved card delete ho gaya');
        return;
      }
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const softDeleted: JobCardRecord = {
        ...target,
        deletedAt: now,
        deletedAtMs: nowMs,
        updatedAt: now,
        updatedAtMs: nowMs,
        updatedByDevice: deviceId,
        version: (target.version || 1) + 1,
        syncPending: Boolean(companyCode),
      };
      setRecycleBin((prev) => [softDeleted, ...prev.filter((c) => c.id !== cardId)]);
      setVersionHistory((prev) =>
        [buildVersionEntry(target, companyCode || 'LOCAL', 'delete', deviceId), ...prev].slice(
          0,
          150
        )
      );
      if (companyCode) {
        enqueueSync('delete', cardId, softDeleted);
      }
      showToast('Card 30-day Recycle Bin mein bhej diya gaya');
    },
    [companyCode, deviceId, enqueueSync, showToast]
  );

  const handleRestoreDeleted = useCallback(
    (card: JobCardRecord) => {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const restored: JobCardRecord = {
        ...card,
        deletedAt: '',
        deletedAtMs: 0,
        updatedAt: now,
        updatedAtMs: nowMs,
        updatedByDevice: deviceId,
        version: (card.version || 1) + 1,
        syncPending: Boolean(companyCode),
      };
      setRecycleBin((prev) => prev.filter((c) => c.id !== card.id));
      setSavedCards((prev) =>
        [restored, ...prev.filter((c) => c.id !== card.id)].sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        )
      );
      if (companyCode) {
        enqueueSync('restore', card.id, restored);
      }
      showToast('Card Recycle Bin se wapas restore ho gaya!');
    },
    [companyCode, deviceId, enqueueSync, showToast]
  );

  const handlePurgeDeleted = useCallback(
    (cardId: string) => {
      setRecycleBin((prev) => prev.filter((c) => c.id !== cardId));
      if (companyCode) {
        enqueueSync('purge', cardId);
      }
      showToast('Card permanently delete ho gaya');
    },
    [companyCode, enqueueSync, showToast]
  );

  const handleRestoreVersion = useCallback(
    (entry: CardVersionEntry) => {
      const [restored] = upsertSavedCards([
        { ...entry.snapshot, id: entry.cardId },
      ]);
      setWorkspaceCards((prev) => {
        const exists = prev.some((c) => c.id === restored.id);
        if (exists) return prev.map((c) => (c.id === restored.id ? restored : c));
        return [restored, ...prev];
      });
      setActiveTab('home');
      showToast('Purana version restore ho gaya!');
    },
    [showToast, upsertSavedCards]
  );

  const handleToggleSelect = useCallback((cardId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const everySelected =
        visibleWorkspaceCards.length > 0 &&
        visibleWorkspaceCards.every((c) => prev.has(c.id));
      const next = new Set(prev);
      if (everySelected) {
        visibleWorkspaceCards.forEach((c) => next.delete(c.id));
      } else {
        visibleWorkspaceCards.forEach((c) => next.add(c.id));
      }
      return next;
    });
  }, [visibleWorkspaceCards]);

  // Determine active target cards for mode-aware Print / Save buttons
  const getTargetCardsForPrint = useCallback(() => {
    const chosen = workspaceCards.filter((c) => selectedIds.has(c.id));
    if (chosen.length > 0) return chosen;
    if (cardCountMode === 1 && visibleWorkspaceCards.length > 0) {
      return [visibleWorkspaceCards[0]];
    }
    return visibleWorkspaceCards;
  }, [cardCountMode, selectedIds, visibleWorkspaceCards, workspaceCards]);

  // 1 Job Card / 2 Job Card mode switcher
  const handleSetCardCountMode = useCallback(
    (mode: 1 | 2) => {
      setCardCountMode(mode);
      if (mode === 2 && workspaceCards.length < 2) {
        const second = createBlankRecord(format);
        setWorkspaceCards((prev) => [...prev, second]);
        showToast('2 Job Card mode: Upper aur Lower dono ready hain');
      } else {
        showToast(
          mode === 1
            ? '1 Job Card mode: Upper half print hoga'
            : '2 Job Card mode: Ek page par 2 card print honge'
        );
      }
    },
    [format, showToast, workspaceCards.length]
  );

  // Toolbar Save / Print / Preview Actions (enforce Save-before-Print rule)
  const handleSaveToolbar = useCallback(() => {
    const target =
      selectedIds.size > 0
        ? workspaceCards.filter((c) => selectedIds.has(c.id))
        : workspaceCards;
    const refreshed = upsertSavedCards(target);
    recordRecent(refreshed, 'saved');
    showToast(
      refreshed.length === 1
        ? 'Card save ho gaya! QR details refresh ho gayi.'
        : `${refreshed.length} cards save ho gaye! QR refresh ho gaye.`
    );
  }, [recordRecent, selectedIds, showToast, upsertSavedCards, workspaceCards]);

  const handlePrintPreview = useCallback(() => {
    openPrintPreview(getTargetCardsForPrint(), true);
  }, [getTargetCardsForPrint, openPrintPreview]);

  const handlePrintSelected = useCallback(() => {
    const chosen = workspaceCards.filter((c) => selectedIds.has(c.id));
    if (chosen.length === 0) {
      showToast('Pehle tick box se cards select karein');
      return;
    }
    openPrintPreview(chosen, true);
  }, [openPrintPreview, selectedIds, showToast, workspaceCards]);

  const handlePrintAll = useCallback(() => {
    openPrintPreview(visibleWorkspaceCards, true);
  }, [openPrintPreview, visibleWorkspaceCards]);

  const handleSaveAndPrint = useCallback(() => {
    const target = getTargetCardsForPrint();
    const refreshed = upsertSavedCards(target);
    recordRecent(refreshed, 'saved');
    showToast(`${refreshed.length} card save ho gaye — preview ready!`);
    openPrintPreview(refreshed, false);
  }, [getTargetCardsForPrint, openPrintPreview, recordRecent, showToast, upsertSavedCards]);

  const handleOpenSavedCard = useCallback(
    (card: JobCardRecord) => {
      setWorkspaceCards((prev) => {
        const exists = prev.some((c) => c.id === card.id);
        if (exists) return prev.map((c) => (c.id === card.id ? card : c));
        return [card, ...prev];
      });
      setDirtyCardIds((prev) => {
        const next = new Set(prev);
        next.delete(card.id);
        return next;
      });
      setActiveTab('home');
      showToast(
        card.values.jobCardNo
          ? `Card ${card.values.jobCardNo} open ho gaya`
          : 'Card open ho gaya'
      );
      window.setTimeout(() => {
        const el = document.getElementById(`card-wrapper-${card.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    },
    [showToast]
  );

  // Open a saved card explicitly in Upper (slot 0) or Lower (slot 1) position
  const handleOpenInSlot = useCallback(
    (card: JobCardRecord, slot: 'upper' | 'lower') => {
      setWorkspaceCards((prev) => {
        const next = prev.length > 0 ? [...prev] : [createBlankRecord(format)];
        if (slot === 'upper') {
          const dupIdx = next.findIndex((c, i) => i !== 0 && c.id === card.id);
          if (dupIdx !== -1) next.splice(dupIdx, 1);
          next[0] = card;
        } else {
          if (next.length < 2) {
            next.push(createBlankRecord(format));
          }
          const dupIdx = next.findIndex((c, i) => i !== 1 && c.id === card.id);
          if (dupIdx !== -1) next.splice(dupIdx, 1);
          if (next.length < 2) next.push(card);
          else next[1] = card;
        }
        return next;
      });
      if (slot === 'lower') setCardCountMode(2);
      setDirtyCardIds((prev) => {
        const next = new Set(prev);
        next.delete(card.id);
        return next;
      });
      setHistoryOpen(false);
      setSearchQuery('');
      setActiveTab('home');
      showToast(
        `${card.values.jobCardNo || 'Saved card'} ${
          slot === 'upper' ? 'Upper (1)' : 'Lower (2)'
        } jagah par open ho gaya`
      );
      window.setTimeout(() => {
        const el = document.getElementById(`card-wrapper-${card.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    },
    [format, showToast]
  );

  // Format Edit handlers — old saved cards KEEP their old formatSnapshot!
  const handleSaveFormat = useCallback(
    (nextFormat: JobCardFormat) => {
      const cloned = cloneFormat(nextFormat);
      setFormat(cloned);
      setWorkspaceCards((prev) =>
        prev.map((c) => {
          const hasText =
            Object.values(c.values).some((v) => v.trim()) ||
            c.operations.some(
              (r) =>
                r.date.trim() ||
                r.machineNo.trim() ||
                r.operationSequenceNo.trim() ||
                r.operatorCode.trim() ||
                r.totalQuantity.trim()
            );
          const alreadySaved = savedCards.some((s) => s.id === c.id);
          if (!hasText && !alreadySaved) {
            return {
              ...c,
              formatSnapshot: cloneFormat(cloned),
              operations: cloned.operations.map((op) => ({
                rowId: op.id,
                operationName: op.name,
                date: '',
                machineNo: '',
                operationSequenceNo: '',
                operatorCode: '',
                totalQuantity: '',
              })),
            };
          }
          return c;
        })
      );
      showToast('Format save ho gaya! Purane saved cards safe hain.');
    },
    [savedCards, showToast]
  );

  const handleResetFormat = useCallback(() => {
    const defaults = createDefaultFormat();
    setFormat(defaults);
    showToast('Original format P/PR/02,Rev.01 wapas aa gaya');
  }, [showToast]);

  const handleSaveProfile = useCallback(
    (next: CompanyProfile) => {
      setCompanyProfile(next);
      showToast('Company profile save ho gaya!');
    },
    [showToast]
  );

  const handleRestoreBackup = useCallback(
    (payload: {
      format: JobCardFormat;
      companyProfile: CompanyProfile;
      cards: JobCardRecord[];
      recent: RecentActivityItem[];
      recycleBin?: JobCardRecord[];
    }) => {
      setFormat(payload.format);
      setCompanyProfile(payload.companyProfile);
      setSavedCards((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const card of payload.cards) {
          map.set(card.id, { ...card, syncPending: Boolean(companyCode) });
        }
        return Array.from(map.values()).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
        );
      });
      if (Array.isArray(payload.recycleBin) && payload.recycleBin.length > 0) {
        setRecycleBin((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const item of payload.recycleBin!) {
            map.set(item.id, item);
          }
          return Array.from(map.values());
        });
      }
      if (companyCode) {
        for (const card of payload.cards) {
          enqueueSync('upsert', card.id, card);
        }
      }
      if (payload.recent.length > 0) {
        setRecentActivity(payload.recent.slice(0, 20));
      }
      handleMarkBackupDone();
      showToast(`Restore complete! ${payload.cards.length} cards mile.`);
    },
    [companyCode, enqueueSync, handleMarkBackupDone, showToast]
  );

  const handleRestoreFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseFullBackup(text);
        if (!parsed) {
          showToast('Backup file galat hai ya padhi nahi gayi');
          return;
        }
        handleRestoreBackup(parsed);
      } catch {
        showToast('Restore fail hua, sahi JSON file chunein');
      }
    },
    [handleRestoreBackup, showToast]
  );

  // Keyboard shortcut Ctrl+S saves current screen cards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeTab === 'home') {
          upsertSavedCards(workspaceCards);
          recordRecent(workspaceCards, 'saved');
          showToast('Saare screen cards save ho gaye!');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, recordRecent, showToast, upsertSavedCards, workspaceCards]);

  const totalPreviewPages = chunkCardsIntoPages(workspaceCards).length;

  return (
    <>
      {activeTab === 'manager' ? (
        <div className="no-print">
          <ProductionManagerView
            cards={managedCards}
            syncQueue={managedQueue}
            conflicts={managedConflicts}
            lastSyncAt={managedLastSync}
            isOnline={isOnline}
            isSyncing={managedSyncing}
            user={authUser}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            onSignIn={handleManagerSignIn}
            onSignOut={handleManagerSignOut}
            onSaveCard={handleSaveManagedCard}
            onDeleteCard={handleDeleteManagedCard}
            onRetrySync={() => void flushManagedSync()}
            onResolveConflict={(cf, choice) => void handleResolveConflict(cf, choice)}
            onOpenLegacyA4={() => setActiveTab('home')}
            onOpenLegacyDashboard={() => setActiveTab('dashboard')}
            onOpenLegacyFormat={() => setActiveTab('format')}
            onOpenLegacyCompany={() => setActiveTab('profile')}
            onNotify={showToast}
          />
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] rounded-md bg-[#0f2442] px-4 py-2.5 text-xs font-medium text-white shadow-lg border border-orange-500/40 whitespace-nowrap max-w-[92vw] truncate"
            >
              {toast}
            </div>
          )}
          <OfflineIndicator />
        </div>
      ) : (
      /* MAIN A4 P/PR/02 STUDIO SHELL (100% hidden when printing) */
      <div className="no-print min-h-screen flex flex-col bg-[#eef1f5] text-slate-900 pb-[74px]">
        {/* COMPACT STICKY TOP BAR (52px) */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-5 h-[52px] flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('manager')}
              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0f2442] hover:bg-[#173663] rounded-md whitespace-nowrap shrink-0"
              title="Back to Leak Proof Job Card Dashboard"
            >
              Dashboard
            </button>
            <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hidden sm:inline">
              Leak-Proof
              <span className="hidden md:inline"> P/PR/02 Studio</span>
            </span>
          </div>

          {/* Top Search: job card no, item code, drawing no, OA no, date */}
          <div className="relative flex-1 max-w-md min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search JC No, Item, Drawing, OA, Date..."
              aria-label="Search job cards"
              className="w-full rounded-md border border-slate-300 bg-slate-50 pl-8 pr-7 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <SyncStatusBadge
              status={syncStatus}
              companyCode={companyCode}
              pendingCount={syncQueue.length}
              onClick={() => {
                if (companyCode && isOnline && syncQueue.length > 0) {
                  void flushSyncQueue();
                } else {
                  setCompanyCodeModalOpen(true);
                }
              }}
            />
            <button
              type="button"
              onClick={() => setScanTarget({ mode: 'card' })}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              aria-label="Scan Job Card QR"
            >
              <QrCode className="w-4 h-4" />
              <span className="hidden sm:inline">Scan QR</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">History</span>
              {savedCards.length > 0 && (
                <span className="font-mono tabular-nums text-slate-500">
                  ({savedCards.length})
                </span>
              )}
            </button>
            <div className="hidden lg:block">
              <PWAInstallButton />
            </div>
          </div>
        </header>

        {/* Daily Backup Reminder (shown once per day when saved cards exist & backup > 24h old) */}
        {showBackupReminder && (
          <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-5 py-2">
            <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-amber-950">
                Daily Backup Reminder: Aaj ka backup pending hai. Data safe rakhne ke liye file save karein.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleQuickDailyBackup}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Backup Now
                </button>
                <button
                  type="button"
                  onClick={handleDismissBackupToday}
                  className="px-2 py-1.5 text-xs font-medium text-amber-900 hover:underline whitespace-nowrap"
                >
                  Baad mein
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: HOME (MULTI-CARD WORKSPACE) */}
        {activeTab === 'home' && (
          <main className="flex-1 flex flex-col">
            {/* Multi-card action bar */}
            <div className="bg-slate-50 border-b border-slate-200 px-3 sm:px-5 py-2.5">
              <div className="max-w-[1000px] mx-auto flex flex-col gap-2">
                {/* Primary Row: 1/2 Job Card mode + required buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <div
                      role="group"
                      aria-label="Job Card page count"
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white p-0.5 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => handleSetCardCountMode(1)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap min-h-[34px] ${
                          cardCountMode === 1
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        1 Job Card
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetCardCountMode(2)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap min-h-[34px] ${
                          cardCountMode === 2
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        2 Job Card
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddCard}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <Plus className="w-4 h-4" />
                      New
                    </button>

                    <button
                      type="button"
                      onClick={() => setHistoryOpen(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Saved Cards / Edit
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handleSaveToolbar}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintPreview}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAndPrint}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save & Print
                    </button>
                  </div>
                </div>

                {/* Secondary Row: Multi-select, Print modes, Backup/Restore */}
                <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-slate-200/70">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleSelectAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap min-h-[32px]"
                    >
                      {allVisibleSelected ? (
                        <CheckSquare className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      Select All
                      {selectedIds.size > 0 && (
                        <span className="font-mono tabular-nums text-blue-700">
                          ({selectedIds.size})
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintSelected}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap min-h-[32px]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Print Selected
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap min-h-[32px]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print All
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleQuickDailyBackup}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap min-h-[32px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Backup
                    </button>
                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap min-h-[32px]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Restore
                    </button>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleRestoreFileChange}
                      className="hidden"
                      aria-label="Restore backup file"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Cards Stack */}
            <div className="flex-1 px-2.5 sm:px-5 py-4 sm:py-6 flex flex-col items-center gap-5">
              {/* Quiet helper info line */}
              <div className="w-full max-w-[1000px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-0.5">
                <span className="tabular-nums">
                  {workspaceCards.length}{' '}
                  {workspaceCards.length === 1 ? 'card' : 'cards'} screen par ·{' '}
                  {cardCountMode === 1
                    ? '1 Job Card (Upper half)'
                    : '2 Job Card (Same A4 page)'}{' '}
                  · {totalPreviewPages} {totalPreviewPages === 1 ? 'page' : 'pages'}
                </span>
                <div className="flex items-center gap-3">
                  <span className="lg:hidden">
                    <PWAInstallButton />
                  </span>
                  <span>Save karne par QR refresh hota hai · Offline IndexedDB</span>
                </div>
              </div>

              {visibleWorkspaceCards.length === 0 ? (
                <div className="w-full max-w-[940px] bg-white border border-slate-200 rounded-lg px-6 py-12 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-700">
                    "{searchQuery}" se screen par koi card match nahi hua.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                    >
                      Search Clear Karein
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryOpen(true)}
                      className="px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
                    >
                      History mein dekhein
                    </button>
                  </div>
                </div>
              ) : (
                visibleWorkspaceCards.map((card, index) => {
                  const isSelected = selectedIds.has(card.id);
                  const isConfirming = confirmDeleteId === card.id;
                  const isSavedClean =
                    savedIdSet.has(card.id) && !dirtyCardIds.has(card.id);
                  const isUnsavedFilled =
                    isCardFilled(card) && !isSavedClean;
                  const slotLabel =
                    index % 2 === 0 ? 'Upper (1)' : 'Lower (2)';
                  return (
                    <section
                      key={card.id}
                      id={`card-wrapper-${card.id}`}
                      className={`w-full max-w-[1000px] bg-white rounded-md overflow-hidden border transition-colors shadow-sm ${
                        isSelected ? 'border-blue-600' : 'border-slate-300'
                      }`}
                    >
                      {/* Per-card toolbar (hidden in print) */}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-100 border-b border-slate-200">
                        <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(card.id)}
                            aria-label={`Select Job Card ${index + 1}`}
                            className="h-4 w-4 rounded border-slate-400 text-blue-700 focus:ring-blue-600"
                          />
                          <span className="text-xs font-bold text-slate-900 font-display whitespace-nowrap">
                            Card {index + 1} · {slotLabel}
                          </span>
                          <span className="text-xs font-mono text-slate-500 truncate">
                            {card.values.jobCardNo
                              ? `· ${card.values.jobCardNo}`
                              : `· ${card.formatSnapshot.labels.formatNo}`}
                          </span>
                          {isUnsavedFilled && (
                            <span className="text-[11px] font-semibold text-amber-700 whitespace-nowrap">
                              · Unsaved
                            </span>
                          )}
                          {isSavedClean && (
                            <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                              · Saved
                            </span>
                          )}
                        </label>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleFocusEditCard(card.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 min-h-[34px]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrPreviewCard(card)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 min-h-[34px]"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            QR
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveSingleCard(card)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 min-h-[34px]"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateSingleCard(card)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 min-h-[34px]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Duplicate
                          </button>

                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-2 py-1">
                              <span className="text-[11px] font-medium text-red-800 whitespace-nowrap">
                                Delete karein?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteWorkspaceCard(card.id)}
                                className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 rounded"
                              >
                                Haan
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
                              >
                                Nahi
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(card.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 bg-white border border-red-200 rounded hover:bg-red-50 min-h-[34px]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Delete Card</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Exact Master PDF HTML/CSS Editable Sheet + outside-border 9mm QR preview */}
                      <div className="p-2 sm:p-3 overflow-x-auto">
                        <div className="min-w-[730px] flex items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <JobCardSheet
                              format={card.formatSnapshot}
                              card={card}
                              companyProfile={companyProfile}
                              variant="screen"
                              onChangeValue={(key, val) => handleChangeCardValue(card.id, key, val)}
                              onChangeOperation={(rowId, field, val) =>
                                handleChangeCardOperation(card.id, rowId, field, val)
                              }
                              onScanOperation={(rowId, field, opName) =>
                                setScanTarget({
                                  mode: field === 'machineNo' ? 'machine' : 'operator',
                                  cardId: card.id,
                                  rowId,
                                  field,
                                  contextLabel: `${card.values.jobCardNo || `Card ${index + 1}`} · ${opName}`,
                                })
                              }
                            />
                          </div>
                          {card.qrCode && card.qrCode.trim() ? (
                            <button
                              type="button"
                              onClick={() => setQrPreviewCard(card)}
                              title="QR details dekhein (any phone camera se readable)"
                              className="shrink-0 bg-white p-0.5 border border-slate-300 hover:border-blue-600 transition-colors cursor-pointer"
                            >
                              <CardQRCode
                                payload={getJobCardQrPayload(card)}
                                sizeStyle={{ width: '9mm', height: '9mm' }}
                              />
                            </button>
                          ) : (
                            <div
                              title="Save karne par QR yahan banega"
                              className="shrink-0 flex items-center justify-center border border-dashed border-slate-300 text-[7px] font-mono text-slate-400 text-center leading-tight"
                              style={{ width: '10.2mm', height: '10.2mm' }}
                            >
                              QR
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  );
                })
              )}

              {/* Bottom quick Add button */}
              <button
                type="button"
                onClick={handleAddCard}
                className="w-full max-w-[940px] border-2 border-dashed border-slate-300 rounded-md py-3 text-sm font-semibold text-slate-600 hover:border-blue-600 hover:text-blue-700 hover:bg-white transition-colors inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Another Job Card
              </button>
            </div>
          </main>
        )}

        {/* TAB 2: DASHBOARD & REPORTS */}
        {activeTab === 'dashboard' && (
          <main className="flex-1">
            <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2">
              <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Dashboard and Reports"
                  className="inline-flex items-center rounded-md border border-slate-300 bg-slate-50 p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'overview'}
                    onClick={() => setDashboardSubTab('overview')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap min-h-[34px] ${
                      dashboardSubTab === 'overview'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Dashboard
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'reports'}
                    onClick={() => setDashboardSubTab('reports')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap min-h-[34px] ${
                      dashboardSubTab === 'reports'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Reports (Excel / PDF)
                  </button>
                </div>
              </div>
            </div>

            {dashboardSubTab === 'overview' ? (
              <DashboardView
                cards={allUniqueCards}
                onOpenCard={handleOpenSavedCard}
                onAddCard={handleAddCard}
              />
            ) : (
              <ReportsView
                cards={allUniqueCards}
                companyProfile={companyProfile}
                onNotify={showToast}
              />
            )}
          </main>
        )}

        {/* TAB 3: RECENT (Last 20 saved or printed) */}
        {activeTab === 'recent' && (
          <main className="flex-1">
            <RecentView
              recent={recentActivity}
              savedCards={savedCards}
              onOpenCard={handleOpenSavedCard}
              onPrintSingleCard={(card) => openPrintPreview([card])}
              onDeleteCard={handleDeleteSavedCard}
            />
          </main>
        )}

        {/* TAB 3: FORMAT EDIT */}
        {activeTab === 'format' && (
          <main className="flex-1">
            <FormatEditView
              format={format}
              companyProfile={companyProfile}
              onSaveFormat={handleSaveFormat}
              onResetFormat={handleResetFormat}
            />
          </main>
        )}

        {/* TAB 4: COMPANY PROFILE (+ BACKUP & RESTORE) */}
        {activeTab === 'profile' && (
          <main className="flex-1">
            <CompanyProfileView
              profile={companyProfile}
              format={format}
              savedCards={savedCards}
              recent={recentActivity}
              lastBackupAt={lastBackupAt}
              onSaveProfile={handleSaveProfile}
              onRestoreBackup={handleRestoreBackup}
              onBackupExported={handleMarkBackupDone}
              onNotify={showToast}
            />
          </main>
        )}

        {/* REQUIRED FOOTER */}
        <footer className="mt-6 border-t border-slate-200 bg-white/70 px-4 py-3 text-center text-xs text-slate-500">
          Developer by Hardik Bhatiya
        </footer>

        {/* FIXED BOTTOM NAVIGATION (58px) */}
        <nav
          aria-label="Bottom Navigation"
          className="fixed bottom-0 left-0 right-0 z-30 h-[58px] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
        >
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
              { id: 'recent', label: 'Recent', Icon: Clock },
              { id: 'format', label: 'Format', Icon: SlidersHorizontal },
              { id: 'profile', label: 'Company', Icon: Building2 },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Hinglish Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[70px] left-1/2 -translate-x-1/2 z-50 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap max-w-[92vw] truncate"
          >
            {toast}
          </div>
        )}

        <OfflineIndicator />

        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          cards={savedCards}
          recycleBin={recycleBin}
          versionHistory={versionHistory}
          initialQuery={searchQuery}
          onOpenCard={handleOpenSavedCard}
          onOpenInSlot={handleOpenInSlot}
          onDeleteCard={handleDeleteSavedCard}
          onRestoreDeleted={handleRestoreDeleted}
          onPurgeDeleted={handlePurgeDeleted}
          onRestoreVersion={handleRestoreVersion}
          onPrintMonth={(cards) => {
            setHistoryOpen(false);
            openPrintPreview(cards, false);
          }}
        />

        <CompanyCodeModal
          open={companyCodeModalOpen}
          currentCode={companyCode}
          onSaveCode={handleSaveCompanyCode}
          onSkipOffline={handleSkipCompanyCode}
          onClose={companyCode ? () => setCompanyCodeModalOpen(false) : undefined}
        />

        <PrintPreviewModal
          open={previewOpen}
          cards={printQueue}
          companyProfile={companyProfile}
          onClose={() => setPreviewOpen(false)}
          onPrint={() => executePrint(printQueue, false)}
          onSavePdf={() => executePrint(printQueue, true)}
        />

        <ScannerModal
          open={!!scanTarget}
          mode={scanTarget?.mode ?? 'card'}
          contextLabel={scanTarget?.contextLabel}
          onClose={() => setScanTarget(null)}
          onScanSuccess={handleScanSuccess}
        />

        <QRPreviewModal
          card={qrPreviewCard}
          onClose={() => setQrPreviewCard(null)}
          onCopied={() => showToast('QR code copy ho gaya!')}
        />
      </div>
      )}

      {/* DEDICATED PRINT-ONLY DOM — USES THE EXACT SAME A4PrintPages ENGINE AS PREVIEW */}
      <div className="print-only-root" aria-hidden="true">
        <A4PrintPages
          cards={printQueue}
          companyProfile={companyProfile}
          mode="print"
        />
      </div>
    </>
  );
}
