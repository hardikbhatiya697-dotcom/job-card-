import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import { JobCardRecord } from '../types/jobCard';
import {
  buildDailyProductionSeries,
  buildMonthlyProductionSeries,
  CardStatus,
  computeDashboardSummary,
  getCardStatus,
  parseQty,
} from '../utils/analytics';

interface DashboardViewProps {
  cards: JobCardRecord[];
  onOpenCard: (card: JobCardRecord) => void;
  onAddCard: () => void;
}

type StatusFilter = 'all' | CardStatus;

const STATUS_LABELS: Record<CardStatus, { text: string; colorClass: string }> = {
  completed: { text: 'Completed', colorClass: 'text-emerald-700' },
  running: { text: 'Running', colorClass: 'text-blue-700' },
  pending: { text: 'Pending', colorClass: 'text-amber-700' },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  cards,
  onOpenCard,
  onAddCard,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const summary = useMemo(() => computeDashboardSummary(cards), [cards]);
  const dailyData = useMemo(() => buildDailyProductionSeries(cards, 14), [cards]);
  const monthlyData = useMemo(() => buildMonthlyProductionSeries(cards, 6), [cards]);

  const filteredCards = useMemo(() => {
    const sorted = [...cards].sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    if (statusFilter === 'all') return sorted;
    return sorted.filter((c) => getCardStatus(c) === statusFilter);
  }, [cards, statusFilter]);

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
            Production Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live summary aapke offline saved aur active Job Cards se
          </p>
        </div>
        <button
          type="button"
          onClick={onAddCard}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap min-h-[38px]"
        >
          <Plus className="w-4 h-4" />
          New Job Card
        </button>
      </div>

      {/* Primary KPI Grid — Total / Running / Completed / Pending */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'all' as StatusFilter,
              label: 'Total Job Cards',
              value: summary.total,
              note: `${summary.totalQty.toLocaleString('en-IN')} total qty`,
            },
            {
              key: 'running' as StatusFilter,
              label: 'Running',
              value: summary.running,
              note: 'Operation chal raha hai',
            },
            {
              key: 'completed' as StatusFilter,
              label: 'Completed',
              value: summary.completed,
              note: `${summary.completionRate}% complete`,
            },
            {
              key: 'pending' as StatusFilter,
              label: 'Pending',
              value: summary.pending,
              note: 'Start hona baaki hai',
            },
          ] as const
        ).map((kpi) => {
          const active = statusFilter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => setStatusFilter(kpi.key)}
              className={`text-left bg-white rounded-lg border px-4 py-3.5 transition-colors ${
                active ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
              <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">{kpi.note}</div>
            </button>
          );
        })}
      </div>

      {/* Quality Quantities Strip — Accepted / Rework / Rejected */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5 flex items-baseline justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-500">Accepted Qty</div>
            <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-emerald-700">
              {summary.acceptedQty.toLocaleString('en-IN')}
            </div>
          </div>
          <span className="text-[11px] text-slate-400">Final Inspection</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5 flex items-baseline justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-500">Rework Qty</div>
            <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-amber-700">
              {summary.reworkQty.toLocaleString('en-IN')}
            </div>
          </div>
          <span className="text-[11px] text-slate-400">Rework count</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5 flex items-baseline justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-500">Rejected Qty</div>
            <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-red-700">
              {summary.rejectedQty.toLocaleString('en-IN')}
            </div>
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            {summary.rejectionRate}% rate
          </span>
        </div>
      </div>

      {/* Daily & Monthly Production Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily Production Chart (Last 14 Days) */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 font-display">
                Daily Production
              </h2>
              <p className="text-[11px] text-slate-500">Last 14 days (Produced vs Rework / Rejected)</p>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: 12,
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="produced" name="Produced" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="rework" name="Rework" fill="#d97706" radius={[3, 3, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#dc2626" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Production Chart (Last 6 Months) */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 font-display">
                Monthly Production
              </h2>
              <p className="text-[11px] text-slate-500">Last 6 months (Produced vs Rework / Rejected)</p>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: 12,
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="produced" name="Produced" fill="#0f172a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="rework" name="Rework" fill="#d97706" radius={[3, 3, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#dc2626" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filtered Cards Breakdown Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
            <span>Job Cards Overview</span>
            <span className="text-xs font-mono font-normal text-slate-500 tabular-nums">
              ({filteredCards.length})
            </span>
          </div>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(['all', 'running', 'completed', 'pending'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            Is filter mein abhi koi Job Card nahi hai.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Job Card No</th>
                  <th className="px-3 py-2.5">Item / OA</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Rework</th>
                  <th className="px-3 py-2.5 text-right">Rejected</th>
                  <th className="px-4 py-2.5 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredCards.slice(0, 25).map((card) => {
                  const st = getCardStatus(card);
                  const stInfo = STATUS_LABELS[st];
                  return (
                    <tr key={card.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {card.values.jobCardNo || 'Untitled'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 truncate max-w-[180px]">
                        {[card.values.itemCode, card.values.oaNo]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {card.values.jobCardDt || '—'}
                      </td>
                      <td className={`px-3 py-2.5 font-semibold whitespace-nowrap ${stInfo.colorClass}`}>
                        {stInfo.text}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                        {parseQty(card.values.totalQuantity) ||
                          parseQty(card.values.acceptedQty) ||
                          0}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                        {parseQty(card.values.reworkQty)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-red-700">
                        {parseQty(card.values.rejectedQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCard(card)}
                          className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline whitespace-nowrap"
                        >
                          Open
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
