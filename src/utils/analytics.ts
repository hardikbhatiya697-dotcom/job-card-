import { JobCardRecord } from '../types/jobCard';
import { getMonthKey, parseJobCardDate } from './storage';

export type CardStatus = 'completed' | 'running' | 'pending';

/** Safely parses a numeric string (handles spaces, commas, "12 pcs", etc.) */
export function parseQty(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!cleaned) return 0;
  const n = Number(cleaned[0]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Determines shop-floor status cleanly from real filled fields */
export function getCardStatus(card: JobCardRecord): CardStatus {
  const v = card.values;
  const completedDate = v.jobCompletedOn.trim().length > 0;
  const accepted = parseQty(v.acceptedQty);
  const completedQty = parseQty(v.completedQty);
  const rejected = parseQty(v.rejectedQty);
  const fiDone =
    completedDate ||
    accepted > 0 ||
    completedQty > 0 ||
    (v.inspectionDate.trim().length > 0 && (accepted > 0 || rejected > 0));

  if (fiDone) return 'completed';

  const hasAnyOp = card.operations.some(
    (op) =>
      op.date.trim().length > 0 ||
      op.machineNo.trim().length > 0 ||
      op.operationSequenceNo.trim().length > 0 ||
      op.operatorCode.trim().length > 0 ||
      op.totalQuantity.trim().length > 0
  );
  if (hasAnyOp) return 'running';

  return 'pending';
}

/** Returns the best production date for a card */
export function getCardProductionDate(card: JobCardRecord): Date {
  const v = card.values;
  const preferred =
    v.jobCompletedOn.trim() ||
    v.inspectionDate.trim() ||
    v.jobCardDt.trim() ||
    v.planDate.trim();
  return parseJobCardDate(preferred, card.updatedAt || card.createdAt);
}

/** Returns produced qty for charts (Accepted Qty -> Completed Qty -> Total Qty) */
export function getCardProducedQty(card: JobCardRecord): number {
  const v = card.values;
  const accepted = parseQty(v.acceptedQty);
  if (accepted > 0) return accepted;
  const completed = parseQty(v.completedQty);
  if (completed > 0) return completed;
  const fiTotal = parseQty(v.fiTotalQty);
  if (fiTotal > 0) return fiTotal;
  return parseQty(v.totalQuantity);
}

/** Deduplicates saved cards + active workspace cards by ID (workspace wins if edited) */
export function getUniqueCards(
  savedCards: JobCardRecord[],
  workspaceCards: JobCardRecord[]
): JobCardRecord[] {
  const map = new Map<string, JobCardRecord>();
  for (const c of savedCards) map.set(c.id, c);
  for (const c of workspaceCards) map.set(c.id, c);
  return Array.from(map.values());
}

export interface DashboardSummary {
  total: number;
  running: number;
  completed: number;
  pending: number;
  totalQty: number;
  acceptedQty: number;
  reworkQty: number;
  rejectedQty: number;
  completionRate: number;
  rejectionRate: number;
}

export interface ProductionPoint {
  key: string;
  label: string;
  produced: number;
  rework: number;
  rejected: number;
  cards: number;
}

export function computeDashboardSummary(cards: JobCardRecord[]): DashboardSummary {
  let running = 0;
  let completed = 0;
  let pending = 0;
  let totalQty = 0;
  let acceptedQty = 0;
  let reworkQty = 0;
  let rejectedQty = 0;

  for (const card of cards) {
    const st = getCardStatus(card);
    if (st === 'completed') completed += 1;
    else if (st === 'running') running += 1;
    else pending += 1;

    totalQty += getCardProducedQty(card);
    acceptedQty += parseQty(card.values.acceptedQty);
    reworkQty += parseQty(card.values.reworkQty);
    rejectedQty += parseQty(card.values.rejectedQty);
  }

  const total = cards.length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const denom = Math.max(acceptedQty + reworkQty + rejectedQty, totalQty);
  const rejectionRate = denom > 0 ? Math.round((rejectedQty / denom) * 1000) / 10 : 0;

  return {
    total,
    running,
    completed,
    pending,
    totalQty,
    acceptedQty,
    reworkQty,
    rejectedQty,
    completionRate,
    rejectionRate,
  };
}

function getDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDailyProductionSeries(
  cards: JobCardRecord[],
  days = 14
): ProductionPoint[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const buckets = new Map<string, ProductionPoint>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = getDayKey(d);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    buckets.set(key, { key, label, produced: 0, rework: 0, rejected: 0, cards: 0 });
  }

  for (const card of cards) {
    const dt = getCardProductionDate(card);
    const key = getDayKey(dt);
    const pt = buckets.get(key);
    if (!pt) continue;
    pt.produced += getCardProducedQty(card);
    pt.rework += parseQty(card.values.reworkQty);
    pt.rejected += parseQty(card.values.rejectedQty);
    pt.cards += 1;
  }

  return Array.from(buckets.values());
}

export function buildMonthlyProductionSeries(
  cards: JobCardRecord[],
  months = 6
): ProductionPoint[] {
  const now = new Date();
  const buckets = new Map<string, ProductionPoint>();

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = getMonthKey(d);
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    buckets.set(key, { key, label, produced: 0, rework: 0, rejected: 0, cards: 0 });
  }

  for (const card of cards) {
    const dt = getCardProductionDate(card);
    const key = getMonthKey(dt);
    const pt = buckets.get(key);
    if (!pt) continue;
    pt.produced += getCardProducedQty(card);
    pt.rework += parseQty(card.values.reworkQty);
    pt.rejected += parseQty(card.values.rejectedQty);
    pt.cards += 1;
  }

  return Array.from(buckets.values());
}
