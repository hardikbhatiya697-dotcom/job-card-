import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Printer, ZoomIn, ZoomOut } from 'lucide-react';
import { CompanyProfile, JobCardRecord } from '../types/jobCard';
import { A4PrintPages, chunkCardsIntoPages } from './A4PrintPages';

interface PrintPreviewModalProps {
  open: boolean;
  cards: JobCardRecord[];
  companyProfile: CompanyProfile;
  onClose: () => void;
  onPrint: () => void;
  onSavePdf: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  open,
  cards,
  companyProfile,
  onClose,
  onPrint,
  onSavePdf,
}) => {
  // Choose sensible initial zoom to fit mobile or desktop cleanly
  const computeFitZoom = () => {
    if (typeof window === 'undefined') return 0.7;
    const avail = window.innerWidth - 36;
    const pagePx = 793.7;
    const fit = avail / pagePx;
    return Math.min(0.88, Math.max(0.38, Math.round(fit * 20) / 20));
  };

  const [zoom, setZoom] = useState<number>(computeFitZoom);

  useEffect(() => {
    if (open) {
      setZoom(computeFitZoom());
    }
  }, [open]);

  if (!open) return null;

  const totalPages = chunkCardsIntoPages(cards).length;

  const zoomOut = () => setZoom((z) => Math.max(0.35, Math.round((z - 0.1) * 100) / 100));
  const zoomIn = () => setZoom((z) => Math.min(1.3, Math.round((z + 0.1) * 100) / 100));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex flex-col bg-[#cbd5e1]"
      role="dialog"
      aria-modal="true"
      aria-label="A4 Print Preview"
    >
      {/* Top Preview Action Bar (strictly hidden in print) */}
      <div className="bg-slate-900 text-white px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Edit
          </button>
          <span className="hidden md:inline text-xs text-slate-300 tabular-nums whitespace-nowrap">
            {cards.length} {cards.length === 1 ? 'card' : 'cards'} · {totalPages} A4{' '}
            {totalPages === 1 ? 'page' : 'pages'} (210 × 297mm)
          </span>
        </div>

        {/* Zoom Controls */}
        <div className="inline-flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
          <button
            type="button"
            onClick={zoomOut}
            aria-label="Zoom out"
            className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-700 rounded"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs font-mono tabular-nums text-slate-100 min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            aria-label="Zoom in"
            className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-700 rounded"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Print & Save as PDF buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSavePdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            Save as PDF
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap min-h-[36px]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Scrollable Real-mm A4 Preview Canvas */}
      <div className="flex-1 overflow-auto px-3 sm:px-6 py-5 flex flex-col items-center gap-6">
        <p className="text-xs text-slate-700 bg-white/85 px-3 py-1.5 rounded-md border border-slate-300 text-center max-w-xl">
          Print dialog mein <strong>A4 Portrait</strong>, <strong>Margins: None</strong> aur{' '}
          <strong>Scale: 100%</strong> rakhein. <strong>Save as PDF</strong> ke liye Destination mein{' '}
          <em>Save as PDF</em> chunein.
        </p>

        <A4PrintPages
          cards={cards}
          companyProfile={companyProfile}
          mode="preview"
          zoom={zoom}
        />

        <div className="h-4 shrink-0" />
      </div>
    </div>
  );
};
