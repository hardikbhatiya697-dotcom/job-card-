import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Eye,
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
  X,
} from 'lucide-react';
import {
  AppTab,
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  JobCardValues,
  OperationRowValues,
  RecentActivityItem,
} from './types/jobCard';
import {
  cloneCardAsNew,
  cloneFormat,
  createBlankRecord,
  createDefaultFormat,
} from './data/defaultFormat';
import {
  exportFullBackup,
  loadCompanyProfile,
  loadFormat,
  loadRecentActivity,
  loadSavedCards,
  loadWorkspaceCards,
  matchesCardQuery,
  saveCardsList,
  saveCompanyProfile,
  saveFormat,
  saveRecentActivity,
  saveWorkspaceCards,
} from './utils/storage';
import {
  dbSaveBackupDismissedDay,
  dbSaveCards,
  dbSaveFormat,
  dbSaveLastBackupAt,
  dbSaveProfile,
  dbSaveRecent,
  dbSaveWorkspace,
  getTodayDayString,
  hydrateFromIndexedDb,
  isBackupDueToday,
} from './utils/db';
import { findCardByScan } from './utils/qr';
import { getUniqueCards } from './utils/analytics';
import { JobCardSheet } from './components/JobCardSheet';
import { DashboardView } from './components/DashboardView';
import { A4PrintPages, chunkCardsIntoPages } from './components/A4PrintPages';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { HistoryDrawer } from './components/HistoryDrawer';
import { RecentView } from './components/RecentView';
import { FormatEditView } from './components/FormatEditView';
import { CompanyProfileView } from './components/CompanyProfileView';
import { ScannerModal, ScanMode } from './components/ScannerModal';
import { QRPreviewModal } from './components/QRPreviewModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

interface ScanTarget {
  mode: ScanMode;
  cardId?: string;
  rowId?: string;
  field?: 'machineNo' | 'operatorCode';
  contextLabel?: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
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

  // Daily backup reminder state (persisted in IndexedDB)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [backupDismissedDay, setBackupDismissedDay] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  // Print queue shared identically by PrintPreviewModal & window.print()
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

  // Hydrate offline IndexedDB once on boot (auto-migrates any legacy localStorage records)
  useEffect(() => {
    let active = true;
    hydrateFromIndexedDb().then((state) => {
      if (!active) return;
      setFormat(state.format);
      setCompanyProfile(state.companyProfile);
      setSavedCards(state.savedCards);
      setWorkspaceCards(
        state.workspaceCards.length > 0
          ? state.workspaceCards
          : [createBlankRecord(state.format)]
      );
      setRecentActivity(state.recentActivity);
      setLastBackupAt(state.lastBackupAt);
      setBackupDismissedDay(state.backupDismissedDay);
      setDbReady(true);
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

  const showBackupReminder =
    dbReady && isBackupDueToday(lastBackupAt, backupDismissedDay, savedCards.length);

  const handleMarkBackupDone = useCallback(() => {
    const now = new Date().toISOString();
    setLastBackupAt(now);
    void dbSaveLastBackupAt(now);
  }, []);

  const handleQuickDailyBackup = useCallback(() => {
    exportFullBackup(format, companyProfile, savedCards, recentActivity);
    handleMarkBackupDone();
    showToast('Aaj ka backup download ho gaya!');
  }, [companyProfile, format, handleMarkBackupDone, recentActivity, savedCards, showToast]);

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

  // Upsert one or more cards into History (preserving each card's own formatSnapshot)
  const upsertSavedCards = useCallback((cardsToSave: JobCardRecord[]) => {
    const now = new Date().toISOString();
    setSavedCards((prev) => {
      const map = new Map(prev.map((c) => [c.id, c]));
      for (const card of cardsToSave) {
        map.set(card.id, {
          ...card,
          qrCode: card.qrCode || `LPJC:${card.id}`,
          formatSnapshot: cloneFormat(card.formatSnapshot),
          updatedAt: now,
        });
      }
      return Array.from(map.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    });
  }, []);

  // Deduplicated pool of all saved + active workspace cards for live Dashboard
  const allUniqueCards = useMemo(
    () => getUniqueCards(savedCards, workspaceCards),
    [savedCards, workspaceCards]
  );

  // Filtered workspace cards when searching on Home
  const visibleWorkspaceCards = useMemo(
    () => workspaceCards.filter((c) => matchesCardQuery(c, searchQuery)),
    [workspaceCards, searchQuery]
  );

  const allVisibleSelected =
    visibleWorkspaceCards.length > 0 &&
    visibleWorkspaceCards.every((c) => selectedIds.has(c.id));

  // Open real A4 Print Preview with exact queued cards
  const openPrintPreview = useCallback(
    (cards: JobCardRecord[]) => {
      if (cards.length === 0) {
        showToast('Preview ke liye kam se kam 1 card chahiye');
        return;
      }
      setPrintQueue(cards);
      setPreviewOpen(true);
    },
    [showToast]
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
      upsertSavedCards(stamped);
      recordRecent(stamped, 'printed');
      setPrintQueue(stamped);
      if (asPdfHint) {
        showToast('Print dialog mein Destination "Save as PDF" chunein');
      }
      window.setTimeout(() => {
        window.print();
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
      upsertSavedCards([card]);
      recordRecent([card], 'saved');
      showToast(
        card.values.jobCardNo
          ? `Card ${card.values.jobCardNo} save ho gaya!`
          : 'Card save ho gaya!'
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
      showToast('Card duplicate ho gaya (naya unique QR mila)');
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
      setConfirmDeleteId(null);
      showToast('Card screen se hata diya gaya');
    },
    [format, showToast]
  );

  const handleDeleteSavedCard = useCallback(
    (cardId: string) => {
      setSavedCards((prev) => prev.filter((c) => c.id !== cardId));
      showToast('Saved card delete ho gaya');
    },
    [showToast]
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

  // Toolbar Print / Preview Actions
  const handlePrintPreview = useCallback(() => {
    const chosen = workspaceCards.filter((c) => selectedIds.has(c.id));
    openPrintPreview(chosen.length > 0 ? chosen : visibleWorkspaceCards);
  }, [openPrintPreview, selectedIds, visibleWorkspaceCards, workspaceCards]);

  const handlePrintSelected = useCallback(() => {
    const chosen = workspaceCards.filter((c) => selectedIds.has(c.id));
    if (chosen.length === 0) {
      showToast('Pehle tick box se cards select karein');
      return;
    }
    openPrintPreview(chosen);
  }, [openPrintPreview, selectedIds, showToast, workspaceCards]);

  const handlePrintAll = useCallback(() => {
    openPrintPreview(visibleWorkspaceCards);
  }, [openPrintPreview, visibleWorkspaceCards]);

  const handleSaveAndPrint = useCallback(() => {
    const target =
      selectedIds.size > 0
        ? workspaceCards.filter((c) => selectedIds.has(c.id))
        : workspaceCards;
    upsertSavedCards(target);
    recordRecent(target, 'saved');
    showToast(`${target.length} card save ho gaye — preview ready!`);
    openPrintPreview(target);
  }, [openPrintPreview, recordRecent, selectedIds, showToast, upsertSavedCards, workspaceCards]);

  const handleOpenSavedCard = useCallback(
    (card: JobCardRecord) => {
      setWorkspaceCards((prev) => {
        const exists = prev.some((c) => c.id === card.id);
        if (exists) return prev.map((c) => (c.id === card.id ? card : c));
        return [card, ...prev];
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
    }) => {
      setFormat(payload.format);
      setCompanyProfile(payload.companyProfile);
      setSavedCards((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const card of payload.cards) {
          map.set(card.id, card);
        }
        return Array.from(map.values()).sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        );
      });
      if (payload.recent.length > 0) {
        setRecentActivity(payload.recent.slice(0, 20));
      }
      handleMarkBackupDone();
      showToast(`Restore complete! ${payload.cards.length} cards mile.`);
    },
    [handleMarkBackupDone, showToast]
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
      {/* MAIN APP SHELL (100% hidden when printing) */}
      <div className="no-print min-h-screen flex flex-col bg-[#eef1f5] text-slate-900 pb-[74px]">
        {/* COMPACT STICKY TOP BAR (52px) */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-5 h-[52px] flex items-center justify-between gap-2 sm:gap-3">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Leak-Proof
            <span className="hidden md:inline"> Job Card Pro</span>
            <span className="md:hidden"> Pro</span>
          </span>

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
              <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleAddCard}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Plus className="w-4 h-4" />
                    Add Job Card
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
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
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={handlePrintPreview}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Print Preview
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSelected}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Selected
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintAll}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print All
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndPrint}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save & Print
                  </button>
                </div>
              </div>
            </div>

            {/* Cards Stack */}
            <div className="flex-1 px-2.5 sm:px-5 py-4 sm:py-6 flex flex-col items-center gap-5">
              {/* Quiet helper info line */}
              <div className="w-full max-w-[940px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-0.5">
                <span className="tabular-nums">
                  {workspaceCards.length}{' '}
                  {workspaceCards.length === 1 ? 'card' : 'cards'} screen par · A4 Portrait:{' '}
                  {totalPreviewPages} {totalPreviewPages === 1 ? 'page' : 'pages'}
                </span>
                <div className="flex items-center gap-3">
                  <span className="lg:hidden">
                    <PWAInstallButton />
                  </span>
                  <span>IndexedDB offline · Tap QR to zoom/download</span>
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
                  return (
                    <section
                      key={card.id}
                      id={`card-wrapper-${card.id}`}
                      className={`w-full max-w-[940px] bg-white rounded-md overflow-hidden border transition-colors shadow-sm ${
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
                            Card {index + 1}
                          </span>
                          <span className="text-xs font-mono text-slate-500 truncate">
                            {card.values.jobCardNo
                              ? `· ${card.values.jobCardNo}`
                              : `· ${card.formatSnapshot.labels.formatNo}`}
                          </span>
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
                              <span className="hidden sm:inline">Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Exact Master PDF HTML/CSS Editable Sheet with embedded QR */}
                      <div className="p-2 sm:p-3 overflow-x-auto">
                        <div className="min-w-[680px]">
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
                            onTapQr={(c) => setQrPreviewCard(c)}
                          />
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

        {/* TAB 2: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <main className="flex-1">
            <DashboardView
              cards={allUniqueCards}
              onOpenCard={handleOpenSavedCard}
              onAddCard={handleAddCard}
            />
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
          initialQuery={searchQuery}
          onOpenCard={handleOpenSavedCard}
          onDeleteCard={handleDeleteSavedCard}
          onPrintMonth={(cards) => {
            setHistoryOpen(false);
            openPrintPreview(cards);
          }}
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
