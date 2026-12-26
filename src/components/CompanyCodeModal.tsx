import React, { useEffect, useState } from 'react';
import { Cloud, X } from 'lucide-react';
import { isValidCompanyCode, normalizeCompanyCode } from '../utils/firebase';

interface CompanyCodeModalProps {
  open: boolean;
  currentCode: string;
  onSaveCode: (code: string) => void;
  onSkipOffline: () => void;
  onClose?: () => void;
}

export const CompanyCodeModal: React.FC<CompanyCodeModalProps> = ({
  open,
  currentCode,
  onSaveCode,
  onSkipOffline,
  onClose,
}) => {
  const [raw, setRaw] = useState(currentCode || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setRaw(currentCode || '');
      setError('');
    }
  }, [currentCode, open]);

  if (!open) return null;

  const normalized = normalizeCompanyCode(raw);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidCompanyCode(normalized)) {
      setError('Code 3–24 letters/numbers ka hona chahiye (jaise: LPE-01)');
      return;
    }
    onSaveCode(normalized);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Company Sync Code"
    >
      <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-bold text-slate-900 font-display">
              Company Sync Code
            </h2>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Koi login nahi chahiye. Apna ek <strong>Company Code</strong> daalein (jaise{' '}
            <span className="font-mono font-semibold text-slate-900">LPE-01</span>). Jis device
            par same code hoga, wahan saare Job Cards automatic sync ho jayenge.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="company-sync-code-input"
              className="block text-xs font-semibold text-slate-800"
            >
              Company Code
            </label>
            <input
              id="company-sync-code-input"
              type="text"
              autoFocus
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value.toUpperCase());
                setError('');
              }}
              placeholder="LPE-01"
              maxLength={24}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono font-semibold tracking-wider text-slate-900 uppercase placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            {raw && normalized !== raw.trim().toUpperCase() && (
              <p className="text-[11px] text-slate-500">
                Save hoga as: <span className="font-mono font-semibold">{normalized}</span>
              </p>
            )}
            {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          </div>

          <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
            Data pehle phone/computer ke <strong>IndexedDB</strong> mein save hota hai. Internet
            aane par automatic upload/download hota hai.
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors min-h-[42px]"
            >
              Save &amp; Connect Sync
            </button>
            <button
              type="button"
              onClick={onSkipOffline}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors min-h-[42px]"
            >
              Sirf Offline Chalayein
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
