import QRCode from 'qrcode';
import { JobCardRecord } from '../types/jobCard';

/**
 * Builds a plain-text (NOT a URL/link) human-readable QR payload containing all filled
 * details of the Job Card so any normal phone camera shows the details directly.
 * Regenerated on every Save!
 */
export function buildCardDetailsQrText(card: JobCardRecord): string {
  const v = card.values;
  const labels = card.formatSnapshot.labels;
  const lines: string[] = [];

  lines.push(labels.companyName || 'Leak-Proof Engineering (1) Pvt. Ltd');
  lines.push(`JC ID: ${card.id}`);

  const pushIf = (label: string, val: string) => {
    const clean = (val || '').trim();
    if (clean) lines.push(`${label}: ${clean}`);
  };

  pushIf('JC No', v.jobCardNo);
  pushIf('JC Dt', v.jobCardDt);
  pushIf('Qty', v.totalQuantity);
  pushIf('Drawing No', v.drawingNo);
  pushIf('Drg No', v.drgNo);
  pushIf('PlanDate', v.planDate);
  pushIf('Reqd Qty', v.qtyReqdPlanning);
  pushIf('OA No', v.oaNo);
  pushIf('OA Dt', v.oaDt);
  pushIf('Issued Qty', v.qtyIssuedStore);
  pushIf('Item Code', v.itemCode);
  pushIf('SIM No', v.simNo);
  pushIf('GRIR No', v.grirNo);
  pushIf('Material', v.materialRequired);
  pushIf('Issued By', v.issuedBy);

  // Include filled operation rows compactly
  const filledOps = card.operations.filter(
    (op) =>
      op.date.trim() ||
      op.machineNo.trim() ||
      op.operationSequenceNo.trim() ||
      op.operatorCode.trim() ||
      op.totalQuantity.trim()
  );
  if (filledOps.length > 0) {
    lines.push('--- Operations ---');
    for (const op of filledOps) {
      const name =
        card.formatSnapshot.operations.find((t) => t.id === op.rowId)?.name ??
        op.operationName;
      const parts = [
        name,
        op.date.trim(),
        op.machineNo.trim() && `M:${op.machineNo.trim()}`,
        op.operationSequenceNo.trim() && `Seq:${op.operationSequenceNo.trim()}`,
        op.operatorCode.trim() && `Op:${op.operatorCode.trim()}`,
        op.totalQuantity.trim() && `Q:${op.totalQuantity.trim()}`,
      ].filter(Boolean);
      lines.push(parts.join(' | '));
    }
  }

  // Final Inspection
  const fiLines: string[] = [];
  const fiPush = (label: string, val: string) => {
    const clean = (val || '').trim();
    if (clean) fiLines.push(`${label}: ${clean}`);
  };
  fiPush('Insp No', v.inspectionNo);
  fiPush('Insp Dt', v.inspectionDate);
  fiPush('Checked By', v.checkedBy);
  fiPush('Total Qty', v.fiTotalQty);
  fiPush('Accepted', v.acceptedQty);
  fiPush('Rework', v.reworkQty);
  fiPush('Rejected', v.rejectedQty);
  fiPush('Detail', v.reworkRejectionDetail);
  fiPush('Status', v.statusAfterRework);
  fiPush('Completed', v.jobCompletedOn);
  fiPush('Comp Qty', v.completedQty);
  fiPush('Prod Sign', v.productionSign);
  fiPush('QA Sign', v.qaInspectorSign);
  fiPush('Sign Qty', v.signQty);

  if (fiLines.length > 0) {
    lines.push('--- Final Insp ---');
    lines.push(...fiLines);
  }

  // Guard max QR capacity so small 9mm printed QR stays scannable
  const joined = lines.join('\n');
  if (joined.length <= 1200) return joined;
  return `${joined.slice(0, 1185)}\n...(more)`;
}

/** Returns the card's current saved QR text (or builds a live preview text) */
export function getJobCardQrPayload(card: JobCardRecord): string {
  if (card.qrCode && card.qrCode.trim()) return card.qrCode.trim();
  return buildCardDetailsQrText(card);
}

/** Generates a crisp offline SVG string with white quiet zone */
export async function generateQrSvgString(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'L',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

/** Generates a PNG Data URL for enlarged view/download */
export async function generateQrDataUrl(payload: string, width = 320): Promise<string> {
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'L',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

/**
 * Matches a scanned QR payload (plain-text details, LPJC:<id>, raw ID, or Job Card No)
 * against saved and active cards.
 */
export function findCardByScan(
  rawScan: string,
  allCards: JobCardRecord[]
): JobCardRecord | null {
  const cleaned = rawScan.trim();
  if (!cleaned) return null;

  // 1. Check "JC ID: <id>" inside plain-text QR
  const idMatch = cleaned.match(/JC ID:\s*([^\n\r]+)/i);
  if (idMatch?.[1]) {
    const targetId = idMatch[1].trim().toLowerCase();
    const byId = allCards.find((c) => c.id.toLowerCase() === targetId);
    if (byId) return byId;
  }

  // 2. Check legacy "LPJC:<id>" or direct card ID
  const stripped = cleaned.startsWith('LPJC:') ? cleaned.slice(5).trim() : cleaned;
  const byDirect = allCards.find(
    (c) =>
      c.id.toLowerCase() === stripped.toLowerCase() ||
      (c.qrCode && c.qrCode.trim().toLowerCase() === cleaned.toLowerCase())
  );
  if (byDirect) return byDirect;

  // 3. Check "JC No: <no>" inside plain-text QR
  const jcNoMatch = cleaned.match(/JC No:\s*([^\n\r]+)/i);
  const jcCandidate = (jcNoMatch?.[1] ?? stripped).trim().toLowerCase();
  if (!jcCandidate) return null;

  return (
    allCards.find(
      (c) =>
        c.values.jobCardNo.trim().length > 0 &&
        c.values.jobCardNo.trim().toLowerCase() === jcCandidate
    ) ?? null
  );
}
