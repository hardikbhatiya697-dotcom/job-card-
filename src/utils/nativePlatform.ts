import { Capacitor } from '@capacitor/core';
import { Printer } from '@capgo/capacitor-printer';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/** Returns true when running inside the Capacitor Android/iOS native shell */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Triggers native Android PrintManager inside the Capacitor APK via @capgo/capacitor-printer.
 * Falls back smoothly to window.print() on desktop/mobile web browsers.
 */
export async function printA4Document(): Promise<'native' | 'web'> {
  if (!isNativeApp()) {
    window.print();
    return 'web';
  }

  try {
    const printRoot = document.querySelector('.print-only-root');
    if (!printRoot) {
      window.print();
      return 'web';
    }

    // Inline exact A4 portrait print stylesheet (pure mm, zero zoom, zero margins) for Android PrintManager
    const fullHtml = `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 210mm !important;
      zoom: 1 !important;
      transform: none !important;
      background: #ffffff !important;
      font-family: Arial, Helvetica, sans-serif;
      color: #000000;
      -webkit-text-size-adjust: none !important;
      text-size-adjust: none !important;
    }
    .print-a4-page {
      position: relative;
      width: 210mm;
      height: 297mm;
      margin: 0;
      padding: 0;
      zoom: 1;
      transform: none;
      overflow: hidden;
      background: #ffffff;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: always;
      break-after: page;
    }
    .print-a4-page:last-child { page-break-after: auto; break-after: auto; }
    .print-card-slot {
      position: absolute;
      left: 15.24mm;
      width: 180.7mm;
      height: 126mm;
      zoom: 1;
      transform: none;
      overflow: visible !important;
      background: #ffffff;
    }
    .print-card-top { top: 10.16mm; }
    .print-card-bottom { top: 160mm; }
    .print-cut-line {
      position: absolute;
      left: 0;
      top: 148.5mm;
      width: 210mm;
      border-top: 0.35mm dashed #333333;
      margin: 0;
      padding: 0;
    }
    svg { display: block; width: 100%; height: 100%; }
    .no-print, header, footer, nav, button { display: none !important; }
  </style>
</head>
<body>${printRoot.innerHTML}</body>
</html>`;

    await Printer.printHtml({
      html: fullHtml,
      name: 'Leak-Proof Job Card',
    });
    return 'native';
  } catch (err) {
    console.warn('Native print failed, falling back to browser print:', err);
    window.print();
    return 'web';
  }
}

/**
 * Saves a JSON backup file natively inside the Capacitor APK (Documents + Share sheet),
 * or downloads it cleanly in web browsers.
 */
export async function downloadJsonFile(
  filename: string,
  jsonContent: string
): Promise<boolean> {
  if (isNativeApp()) {
    try {
      const result = await Filesystem.writeFile({
        path: filename,
        data: jsonContent,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'Leak-Proof Job Card Backup',
        text: filename,
        url: result.uri,
        dialogTitle: 'Backup File Save Karein',
      });
      return true;
    } catch {
      return false;
    }
  }

  try {
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
