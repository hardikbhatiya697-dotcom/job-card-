import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FolderOpen,
  History,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { CardVersionEntry, JobCardRecord } from '../types/jobCard';
import { RECYCLE_RETENTION_MS } from '../utils/db';
import {
  formatDisplayDate,
  getMonthHeading,
  getMonthKey,
  matchesCardQuery,
  parseJobCardDate,
} from '../utils/storage';

type DrawerTab = 'active' | 'versions' | 'recycle';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  cards: JobCardRecord[];
  recycleBin?: JobCardRecord[];
  versionHistory?: CardVersionEntry[];
  initialQuery?: string;
  onOpenCard: (card: JobCardRecord) => void;
  onOpenInSlot?: (card: JobCardRecord, slot: 'upper' | 'lower') => void;
  onDeleteCard: (cardId: string) => void;
  onRestoreDeleted?: (card: JobCardRecord) => void;
  onPurgeDeleted?: (cardId: string) => void;
  onRestoreVersion?: (entry: CardVersionEntry) => void;
  onPrintMonth: (cards: JobCardRecord[], monthTitle: string) => void;
}

interface MonthGroup {
  key: string;
  heading: string;
  sortTime: number;
  cards: JobCardRecord[];
}

function getDaysLeft(card: JobCardRecord): number {
  const ms =
    card.deletedAtMs || (card.deletedAt ? new Date(card.deletedAt).getTime() : 0);
  if (!ms || Number.isNaN(ms)) return 30;
  const remaining = ms + RECYCLE_RETENTION_MS - Date.now();
  return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  onClose,
  cards,
  recycleBin = [],
  versionHistory = [],
  initialQuery = '',
  onOpenCard,
  onOpenInSlot,
  onDeleteCard,
  onRestoreDeleted,
  onPurgeDeleted,
  onRestoreVersion,
  onPrintMonth,
}) => {
  const [tab, setTab] = useState<DrawerTab>('active');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null);

  const groups = useMemo<MonthGroup[]>(() => {
    const filtered = cards.filter((c) => matchesCardQuery(c, initialQuery));
    const map = new Map<string, MonthGroup>();

    for (const card of filtered) {
      const dt = parseJobCardDate(card.values.jobCardDt, card.updatedAt || card.createdAt);
      const key = getMonthKey(dt);
      const heading = getMonthHeading(dt);
      const existing = map.get(key);
      if (existing) {
        existing.cards.push(card);
        if (dt.getTime() > existing.sortTime) existing.sortTime = dt.getTime();
      } else {
        map.set(key, {
          key,
          heading,
          sortTime: dt.getTime(),
          cards: [card],
        });
      }
    }

    const result = Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
    for (const grp of result) {
      grp.cards.sort((a, b) => {
        const da = parseJobCardDate(a.values.jobCardDt, a.updatedAt).getTime();
        const db = parseJobCardDate(b.values.jobCardDt, b.updatedAt).getTime();
        return db - da;
      });
    }
    return result;
  }, [cards, initialQuery]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Saved Cards, History & Recycle Bin"
    >
      <button
        type="button"
        aria-label="Close history"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside className="relative flex h-full w-full max-w-lg flex-col bg-white border-l border-slate-200 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Saved Cards &amp; History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {cards.length} active · {versionHistory.length} old versions · {recycleBin.length} bin
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean 3-tab switcher */}
        <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 shrink-0 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`py-2.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'active'
                ? 'border-blue-700 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Saved ({cards.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('versions')}
            className={`py-2.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'versions'
                ? 'border-blue-700 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Conflicts ({versionHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('recycle')}
            className={`py-2.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'recycle'
                ? 'border-blue-700 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Bin ({recycleBin.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {tab === 'active' && (
            <>
              {groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4">
                  <Calendar className="w-9 h-9 text-slate-300 mb-3" />
                  <p className="text-sm font-medium text-slate-700">
                    {cards.length === 0
                      ? 'Abhi koi saved card nahi hai'
                      : 'Search se koi card match nahi hua'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {cards.length === 0
                      ? 'Card fill karke Save dabayein — yahan month-wise dikhega.'
                      : 'Alag Job Card No, Item Code, Drawing No ya OA No try karein.'}
                  </p>
                </div>
              ) : (
                groups.map((group) => (
                  <section key={group.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 font-display truncate">
                          {group.heading}
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {group.cards.length} {group.cards.length === 1 ? 'card' : 'cards'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPrintMonth(group.cards, group.heading)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print this month
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white overflow-hidden">
                      {group.cards.map((card) => {
                        const isConfirming = confirmDeleteId === card.id;
                        return (
                          <div key={card.id} className="px-3.5 py-3 hover:bg-slate-50/70">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums truncate">
                                    {card.values.jobCardNo || 'Bina Job Card No'}
                                  </span>
                                  {card.syncPending && (
                                    <span className="text-[10px] font-semibold text-amber-700 whitespace-nowrap">
                                      Pending sync
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5 truncate">
                                  {[
                                    card.values.jobCardDt && `Dt: ${card.values.jobCardDt}`,
                                    card.values.itemCode && `Item: ${card.values.itemCode}`,
                                    card.values.drawingNo && `Drg: ${card.values.drawingNo}`,
                                    card.values.oaNo && `OA: ${card.values.oaNo}`,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') ||
                                    `Saved ${formatDisplayDate(card.updatedAt)}`}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                                  Format: {card.formatSnapshot.labels.formatNo}
                                  {card.updatedByDevice ? ` · ${card.updatedByDevice}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {onOpenInSlot ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onOpenInSlot(card, 'upper');
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                                  >
                                    <FolderOpen className="w-3.5 h-3.5" />
                                    Upper (1)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onOpenInSlot(card, 'lower');
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
                                  >
                                    Lower (2)
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenCard(card);
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                                >
                                  <FolderOpen className="w-3.5 h-3.5" />
                                  Open
                                </button>
                              )}

                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1.5 ml-auto">
                                  <span className="text-xs font-medium text-red-700">
                                    Bin mein bhejein?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteCard(card.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
                                  >
                                    Haan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                                  >
                                    Nahi
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(card.id)}
                                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </>
          )}

          {tab === 'versions' && (
            <div className="space-y-2">
              {versionHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4">
                  <History className="w-9 h-9 text-slate-300 mb-3" />
                  <p className="text-sm font-medium text-slate-700">
                    Koi conflict ya purana version nahi hai
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Jab 2 devices ek hi card edit karein, latest edit jeet-ta hai aur purana
                    version yahan safe rehta hai.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white overflow-hidden">
                  {versionHistory.map((entry) => (
                    <div key={entry.id} className="px-3.5 py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 font-mono truncate">
                            {entry.snapshot.values.jobCardNo || 'Bina Job Card No'}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDisplayDate(entry.savedAt)} ·{' '}
                            <span className="uppercase font-semibold">{entry.reason}</span> ·{' '}
                            {entry.sourceDevice}
                          </div>
                        </div>
                        {onRestoreVersion && (
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreVersion(entry);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restore
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {[
                          entry.snapshot.values.itemCode &&
                            `Item: ${entry.snapshot.values.itemCode}`,
                          entry.snapshot.values.totalQuantity &&
                            `Qty: ${entry.snapshot.values.totalQuantity}`,
                          entry.snapshot.values.acceptedQty &&
                            `Acc: ${entry.snapshot.values.acceptedQty}`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Snapshot preserved safely'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'recycle' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                Deleted cards <strong>30 din</strong> tak Recycle Bin mein safe rehte hain aur
                sabhi devices par sync hote hain.
              </p>
              {recycleBin.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-14 px-4">
                  <Trash2 className="w-9 h-9 text-slate-300 mb-3" />
                  <p className="text-sm font-medium text-slate-700">Recycle Bin khaali hai</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white overflow-hidden">
                  {recycleBin.map((card) => {
                    const daysLeft = getDaysLeft(card);
                    const isPurging = confirmPurgeId === card.id;
                    return (
                      <div key={card.id} className="px-3.5 py-3 space-y-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 font-mono truncate">
                            {card.values.jobCardNo || 'Bina Job Card No'}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {daysLeft} din baaki ·{' '}
                            {card.values.itemCode ? `Item: ${card.values.itemCode}` : 'Deleted card'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {onRestoreDeleted && (
                            <button
                              type="button"
                              onClick={() => onRestoreDeleted(card)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                          )}
                          {onPurgeDeleted &&
                            (isPurging ? (
                              <div className="inline-flex items-center gap-1.5 ml-auto">
                                <span className="text-[11px] font-medium text-red-700">
                                  Pakka delete?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPurgeDeleted(card.id);
                                    setConfirmPurgeId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded"
                                >
                                  Haan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeId(null)}
                                  className="px-1.5 py-1 text-[11px] font-medium text-slate-600"
                                >
                                  Nahi
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmPurgeId(card.id)}
                                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Forever
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
