import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, ImageUp, Keyboard, X } from 'lucide-react';

export type ScanMode = 'card' | 'machine' | 'operator';

interface ScannerModalProps {
  open: boolean;
  mode: ScanMode;
  contextLabel?: string;
  onClose: () => void;
  onScanSuccess: (decodedText: string) => void;
}

const MODE_COPY: Record<ScanMode, { title: string; subtitle: string; placeholder: string }> = {
  card: {
    title: 'Scan Job Card QR',
    subtitle: 'Card par printed QR code camera ke samne rakhein.',
    placeholder: 'Ya QR / Job Card No yahan likhein (e.g. JC-101)',
  },
  machine: {
    title: 'Scan Machine Barcode / QR',
    subtitle: 'Machine code scan karein — row mein auto fill hoga.',
    placeholder: 'Ya Machine No manually likhein (e.g. CNC-02)',
  },
  operator: {
    title: 'Scan Operator Barcode / QR',
    subtitle: 'Operator badge code scan karein — row mein auto fill hoga.',
    placeholder: 'Ya Operator Code manually likhein (e.g. OP-14)',
  },
};

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
];

export const ScannerModal: React.FC<ScannerModalProps> = ({
  open,
  mode,
  contextLabel,
  onClose,
  onScanSuccess,
}) => {
  const reactId = useId().replace(/[:]/g, '');
  const readerId = `lpjc-scanner-${reactId}`;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [manualValue, setManualValue] = useState('');

  const stopScanner = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      inst.clear();
    } catch {
      // Ignore cleanup errors if stream already closed
    }
  };

  useEffect(() => {
    if (!open) {
      setManualValue('');
      setCameraError(null);
      return;
    }

    handledRef.current = false;
    setCameraError(null);
    setStarting(true);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      try {
        const html5Qr = new Html5Qrcode(readerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = html5Qr;

        await html5Qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: mode === 'card' ? { width: 220, height: 220 } : { width: 250, height: 140 },
          },
          async (decodedText) => {
            if (handledRef.current) return;
            handledRef.current = true;
            await stopScanner();
            onScanSuccess(decodedText.trim());
          },
          () => {
            // Ignore frame-by-frame decode misses
          }
        );
        if (!cancelled) setStarting(false);
      } catch {
        if (!cancelled) {
          setStarting(false);
          setCameraError(
            'Camera access nahi mila. Neeche image upload karein ya code manually likhein.'
          );
        }
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [open, mode, readerId, onScanSuccess]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    try {
      await stopScanner();
      const fileScanner = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const result = await fileScanner.scanFile(file, true);
      fileScanner.clear();
      onScanSuccess(result.trim());
    } catch {
      setCameraError('Image mein QR ya barcode nahi mila. Saaf photo try karein.');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualValue.trim();
    if (!val) return;
    void stopScanner();
    onScanSuccess(val);
  };

  if (!open) return null;

  const copy = MODE_COPY[mode];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 font-display">{copy.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {contextLabel ? `${contextLabel} · ` : ''}
              {copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopScanner();
              onClose();
            }}
            aria-label="Close scanner"
            className="p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3 bg-slate-50">
          <div className="relative rounded-md overflow-hidden bg-slate-950 min-h-[230px] flex items-center justify-center">
            <div id={readerId} className="w-full" />
            {starting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 text-xs gap-2 bg-slate-950/90">
                <Camera className="w-6 h-6" />
                <span>Camera start ho raha hai...</span>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              {cameraError}
            </p>
          )}

          {/* Upload QR/Barcode Image Fallback */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors min-h-[40px]"
            >
              <ImageUp className="w-4 h-4" />
              Gallery / Photo se Scan Karein
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          {/* Manual Entry Fallback */}
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1 border-t border-slate-200">
            <div className="relative flex-1 min-w-0">
              <Keyboard className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                placeholder={copy.placeholder}
                className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-2.5 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualValue.trim()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap min-h-[38px]"
            >
              Use Code
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
