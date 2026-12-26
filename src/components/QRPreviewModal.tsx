import React, { useEffect, useState } from 'react';
import { Copy, Download, X } from 'lucide-react';
import { JobCardRecord } from '../types/jobCard';
import { generateQrDataUrl, getJobCardQrPayload } from '../utils/qr';

interface QRPreviewModalProps {
  card: JobCardRecord | null;
  onClose: () => void;
  onCopied: () => void;
}

export const QRPreviewModal: React.FC<QRPreviewModalProps> = ({
  card,
  onClose,
  onCopied,
}) => {
  const [dataUrl, setDataUrl] = useState('');

  const payload = card ? getJobCardQrPayload(card) : '';

  useEffect(() => {
    if (!payload) {
      setDataUrl('');
      return;
    }
    let active = true;
    generateQrDataUrl(payload, 320)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  if (!card) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      onCopied();
    } catch {
      onCopied();
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `qr-${card.values.jobCardNo || card.id}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Job Card QR Code"
    >
      <div className="w-full max-w-xs rounded-lg bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 font-display truncate">
              {card.values.jobCardNo || 'Job Card QR'}
            </h3>
            <p className="text-[11px] text-slate-500">Any phone camera se details dikhengi</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-3">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="Job Card QR Code"
              className="w-48 h-48 border border-slate-200 rounded bg-white p-1"
            />
          ) : (
            <div className="w-48 h-48 bg-slate-100 rounded" />
          )}

          <div className="w-full text-left text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-2 whitespace-pre-wrap break-words max-h-40 overflow-y-auto leading-snug">
            {payload}
          </div>

          <div className="w-full grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Details
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
            >
              <Download className="w-3.5 h-3.5" />
              Save PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
