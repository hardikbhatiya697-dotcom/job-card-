import QRCode from 'qrcode';
import { JobCardRecord } from '../types/jobCard';

const QR_PREFIX = 'LPJC:';

/** Builds a compact, unique, offline-scannable QR string for a job card */
export function getJobCardQrPayload(card: JobCardRecord): string {
  if (card.qrCode && card.qrCode.trim()) return card.qrCode.trim();
  return `${QR_PREFIX}${card.id}`;
}

/** Generates a crisp offline SVG string for printing & display without any network request */
export async function generateQrSvgString(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

/** Generates a PNG Data URL (for modal preview/download/share) */
export async function generateQrDataUrl(payload: string, width = 240): Promise<string> {
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

/**
 * Matches a scanned QR string against active workspace cards and saved history cards.
 * Supports:
 * - Full payload: "LPJC:<cardId>"
 * - Raw card ID: "<cardId>"
 * - Exact Job Card No match (e.g., "JC-101")
 */
export function findCardByScan(
  rawScan: string,
  allCards: JobCardRecord[]
): JobCardRecord | null {
  const cleaned = rawScan.trim();
  if (!cleaned) return null;

  // Strip prefix if present
  const idCandidate = cleaned.startsWith(QR_PREFIX)
    ? cleaned.slice(QR_PREFIX.length).trim()
    : cleaned;

  const byQr = allCards.find(
    (c) =>
      getJobCardQrPayload(c).toLowerCase() === cleaned.toLowerCase() ||
      c.id.toLowerCase() === idCandidate.toLowerCase()
  );
  if (byQr) return byQr;

  // Fallback match by exact Job Card No
  const byJobNo = allCards.find(
    (c) =>
      c.values.jobCardNo.trim().length > 0 &&
      c.values.jobCardNo.trim().toLowerCase() === idCandidate.toLowerCase()
  );
  return byJobNo ?? null;
}
