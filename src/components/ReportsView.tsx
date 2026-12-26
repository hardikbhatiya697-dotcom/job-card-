import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, FileSpreadsheet, FileText, RotateCcw } from 'lucide-react';
import { CompanyProfile, JobCardRecord } from '../types/jobCard';
import {
  getCardProducedQty,
  getCardProductionDate,
  getCardStatus,
  parseQty,
} from '../utils/analytics';
import { getMonthHeading, getMonthKey } from '../utils/storage';

type ReportKind = 'daily' | 'weekly' | 'monthly' | 'rejection' | 'production';

interface ReportsViewProps {
  cards: JobCardRecord[];
  companyProfile: CompanyProfile;
  onNotify: (msg: string) => void;
}

interface ReportRow {
  [key: string]: string | number;
}

function getIsoWeekKey(d: Date): string {
  const temp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((temp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  cards,
  companyProfile,
  onNotify,
}) => {
  const [reportKind, setReportKind] = useState<ReportKind>('daily');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [oaFilter, setOaFilter] = useState('');

  // Filter cards by Date From / Date To / OA No
  const filteredCards = useMemo(() => {
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;
    const oaQ = oaFilter.trim().toLowerCase();

    return cards.filter((card) => {
      const dt = getCardProductionDate(card).getTime();
      if (fromMs !== null && dt < fromMs) return false;
      if (toMs !== null && dt > toMs) return false;
      if (oaQ && !(card.values.oaNo || '').toLowerCase().includes(oaQ)) return false;
      return true;
    });
  }, [cards, dateFrom, dateTo, oaFilter]);

  const { title, columns, rows } = useMemo<{
    title: string;
    columns: string[];
    rows: ReportRow[];
  }>(() => {
    if (reportKind === 'daily' || reportKind === 'weekly' || reportKind === 'monthly') {
      const groupMap = new Map<
        string,
        {
          period: string;
          cards: number;
          completed: number;
          produced: number;
          accepted: number;
          rework: number;
          rejected: number;
        }
      >();

      for (const card of filteredCards) {
        const dt = getCardProductionDate(card);
        const key =
          reportKind === 'daily'
            ? getDayKey(dt)
            : reportKind === 'weekly'
              ? getIsoWeekKey(dt)
              : getMonthKey(dt);
        const label =
          reportKind === 'daily'
            ? dt.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : reportKind === 'weekly'
              ? key
              : getMonthHeading(dt);

        const existing = groupMap.get(key) ?? {
          period: label,
          cards: 0,
          completed: 0,
          produced: 0,
          accepted: 0,
          rework: 0,
          rejected: 0,
        };
        existing.cards += 1;
        if (getCardStatus(card) === 'completed') existing.completed += 1;
        existing.produced += getCardProducedQty(card);
        existing.accepted += parseQty(card.values.acceptedQty);
        existing.rework += parseQty(card.values.reworkQty);
        existing.rejected += parseQty(card.values.rejectedQty);
        groupMap.set(key, existing);
      }

      const sortedRows: ReportRow[] = Array.from(groupMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([, g]) => ({
          Period: g.period,
          'Job Cards': g.cards,
          Completed: g.completed,
          'Produced Qty': g.produced,
          'Accepted Qty': g.accepted,
          'Rework Qty': g.rework,
          'Rejected Qty': g.rejected,
        }));

      const titleMap = {
        daily: 'Daily Production Report',
        weekly: 'Weekly Production Report',
        monthly: 'Monthly Production Report',
      };

      return {
        title: titleMap[reportKind],
        columns: [
          'Period',
          'Job Cards',
          'Completed',
          'Produced Qty',
          'Accepted Qty',
          'Rework Qty',
          'Rejected Qty',
        ],
        rows: sortedRows,
      };
    }

    if (reportKind === 'rejection') {
      const rejRows: ReportRow[] = filteredCards
        .filter(
          (c) =>
            parseQty(c.values.reworkQty) > 0 ||
            parseQty(c.values.rejectedQty) > 0 ||
            c.values.reworkRejectionDetail.trim().length > 0
        )
        .sort((a, b) =>
          getCardProductionDate(b).getTime() - getCardProductionDate(a).getTime()
        )
        .map((c) => ({
          'Job Card No': c.values.jobCardNo || 'Untitled',
          Date: c.values.jobCardDt || getDayKey(getCardProductionDate(c)),
          'OA No': c.values.oaNo || '-',
          'Item Code': c.values.itemCode || '-',
          'Rework Qty': parseQty(c.values.reworkQty),
          'Rejected Qty': parseQty(c.values.rejectedQty),
          Detail: c.values.reworkRejectionDetail.trim() || '-',
          Status: c.values.statusAfterRework.trim() || '-',
        }));

      return {
        title: 'Rejection & Rework Report',
        columns: [
          'Job Card No',
          'Date',
          'OA No',
          'Item Code',
          'Rework Qty',
          'Rejected Qty',
          'Detail',
          'Status',
        ],
        rows: rejRows,
      };
    }

    // Production Summary (detailed per card)
    const prodRows: ReportRow[] = [...filteredCards]
      .sort(
        (a, b) => getCardProductionDate(b).getTime() - getCardProductionDate(a).getTime()
      )
      .map((c) => ({
        'Job Card No': c.values.jobCardNo || 'Untitled',
        Date: c.values.jobCardDt || getDayKey(getCardProductionDate(c)),
        'OA No': c.values.oaNo || '-',
        'Drawing No': c.values.drawingNo || c.values.drgNo || '-',
        'Item Code': c.values.itemCode || '-',
        Status: getCardStatus(c).toUpperCase(),
        'Total Qty': parseQty(c.values.totalQuantity),
        Accepted: parseQty(c.values.acceptedQty),
        Rework: parseQty(c.values.reworkQty),
        Rejected: parseQty(c.values.rejectedQty),
      }));

    return {
      title: 'Production Summary Report',
      columns: [
        'Job Card No',
        'Date',
        'OA No',
        'Drawing No',
        'Item Code',
        'Status',
        'Total Qty',
        'Accepted',
        'Rework',
        'Rejected',
      ],
      rows: prodRows,
    };
  }, [filteredCards, reportKind]);

  const handleExportExcel = () => {
    if (rows.length === 0) {
      onNotify('Export ke liye koi data nahi hai');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rows, { header: columns });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, reportKind.toUpperCase());
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `leakproof-${reportKind}-report-${stamp}.xlsx`);
    onNotify('Excel report download ho gayi!');
  };

  const handleExportPdf = () => {
    if (rows.length === 0) {
      onNotify('Export ke liye koi data nahi hai');
      return;
    }
    const doc = new jsPDF({
      orientation: columns.length > 7 ? 'landscape' : 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const company = companyProfile.name.trim() || 'Leak-Proof Engineering (1) Pvt. Ltd';
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(company, 14, 14);

    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'normal');
    doc.text(title, 14, 20);

    const filterNote = [
      dateFrom && `From: ${dateFrom}`,
      dateTo && `To: ${dateTo}`,
      oaFilter.trim() && `OA No: ${oaFilter.trim()}`,
    ]
      .filter(Boolean)
      .join('  |  ');

    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(
      filterNote || `Generated: ${new Date().toLocaleDateString('en-IN')} · Format P/PR/02`,
      14,
      25
    );
    doc.setTextColor(0);

    autoTable(doc, {
      startY: 29,
      head: [columns],
      body: rows.map((r) => columns.map((col) => String(r[col] ?? ''))),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    doc.save(`leakproof-${reportKind}-report-${stamp}.pdf`);
    onNotify('PDF report download ho gayi!');
  };

  const totalCardsCount = filteredCards.length;
  const totalProduced = filteredCards.reduce((s, c) => s + getCardProducedQty(c), 0);
  const totalRework = filteredCards.reduce((s, c) => s + parseQty(c.values.reworkQty), 0);
  const totalRejected = filteredCards.reduce((s, c) => s + parseQty(c.values.rejectedQty), 0);

  return (
    <div className="space-y-4">
      {/* Report Type Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-md overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'daily', label: 'Daily' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'rejection', label: 'Rejection' },
              { id: 'production', label: 'Production Summary' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportKind(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                reportKind === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap min-h-[38px]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap min-h-[38px]"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters: Date From, Date To, OA No */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600">Date From</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600">Date To</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600">OA No Filter</span>
          <input
            type="text"
            value={oaFilter}
            onChange={(e) => setOaFilter(e.target.value)}
            placeholder="e.g. OA-12"
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            setDateFrom('');
            setDateTo('');
            setOaFilter('');
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md min-h-[34px]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Clear Filter
        </button>
      </div>

      {/* Filtered Totals Line */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 px-1 tabular-nums">
        <span>
          Cards: <strong className="text-slate-900 font-mono">{totalCardsCount}</strong>
        </span>
        <span>
          Produced Qty: <strong className="text-blue-700 font-mono">{totalProduced}</strong>
        </span>
        <span>
          Rework: <strong className="text-amber-700 font-mono">{totalRework}</strong>
        </span>
        <span>
          Rejected: <strong className="text-red-700 font-mono">{totalRejected}</strong>
        </span>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 font-display">{title}</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {rows.length} {rows.length === 1 ? 'row' : 'rows'}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500">
            <Download className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Is filter ke liye koi report record nahi mila.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  {columns.map((col) => (
                    <th key={col} className="px-3 py-2.5 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {columns.map((col) => (
                      <td
                        key={col}
                        className="px-3 py-2 font-mono tabular-nums text-slate-800 whitespace-nowrap max-w-[220px] truncate"
                      >
                        {row[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
