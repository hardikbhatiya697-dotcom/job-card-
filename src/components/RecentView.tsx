import React, { useState } from 'react';
import { Clock, FolderOpen, Printer, Trash2 } from 'lucide-react';
import { JobCardRecord, RecentActivityItem } from '../types/jobCard';
import { formatDisplayDateTime } from '../utils/storage';

interface RecentViewProps {
  recent: RecentActivityItem[];
  savedCards: JobCardRecord[];
  onOpenCard: (card: JobCardRecord) => void;
  onPrintSingleCard: (card: JobCardRecord) => void;
  onDeleteCard: (cardId: string) => void;
}

export const RecentView: React.FC<RecentViewProps> = ({
  recent,
  savedCards,
  onOpenCard,
  onPrintSingleCard,
  onDeleteCard,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const cardById = new Map(savedCards.map((c) => [c.id, c]));

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-5 space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 font-display">Recent Cards</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Last 20 saved ya print kiye gaye Job Cards
          </p>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {recent.length} / 20
        </span>
      </div>

      {recent.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-14 text-center">
          <Clock className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">
            Abhi recent list khaali hai
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Jab aap koi card Save ya Print karenge, woh yahan turant dikhega.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
          {recent.map((item, idx) => {
            const card = cardById.get(item.cardId);
            const isConfirming = confirmDeleteId === `${item.cardId}-${idx}`;
            return (
              <div
                key={`${item.cardId}-${item.timestamp}-${idx}`}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 font-mono tabular-nums truncate">
                    <span>{item.jobCardNo || 'Bina Job Card No'}</span>
                    <span className="text-[11px] font-sans font-semibold text-blue-700">
                      · {item.action === 'printed' ? 'Printed' : 'Saved'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    {[
                      item.itemCode && `Item: ${item.itemCode}`,
                      item.jobCardDt && `Dt: ${item.jobCardDt}`,
                      formatDisplayDateTime(item.timestamp),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>

                {card ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenCard(card)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap min-h-[36px]"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrintSingleCard(card)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap min-h-[36px]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCard(card.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md"
                        >
                          Haan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs font-medium text-slate-600"
                        >
                          Nahi
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(`${item.cardId}-${idx}`)}
                        aria-label="Delete card"
                        className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 italic shrink-0">
                    Card hata diya gaya
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
