import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  RecentActivityItem,
} from '../types/jobCard';
import {
  cloneFormat,
  createDefaultCompanyProfile,
  createDefaultFormat,
  createEmptyValues,
} from '../data/defaultFormat';

const STORAGE_KEYS = {
  FORMAT: 'leakproof_jc_format_v3',
  CARDS: 'leakproof_jc_cards_v2',
  WORKSPACE: 'leakproof_jc_workspace_v3',
  RECENT: 'leakproof_jc_recent_v2',
  PROFILE: 'leakproof_jc_profile_v2',
  // Legacy keys preserved for migration
  LEGACY_FORMAT: 'leakproof_jc_format_v1',
  LEGACY_CARDS: 'leakproof_jc_cards_v1',
  LEGACY_DRAFT: 'leakproof_jc_draft_v1',
} as const;

function normalizeFormat(raw: unknown): JobCardFormat {
  const defaults = createDefaultFormat();
  if (!raw || typeof raw !== 'object') return defaults;
  const parsed = raw as Partial<JobCardFormat>;
  return {
    labels: {
      ...defaults.labels,
      ...(parsed.labels ?? {}),
    },
    operations:
      Array.isArray(parsed.operations) && parsed.operations.length > 0
        ? parsed.operations.map((op, i) => ({
            id: typeof op?.id === 'string' && op.id ? op.id : `op-${i + 1}`,
            name: typeof op?.name === 'string' ? op.name : '',
          }))
        : defaults.operations,
  };
}

function normalizeCard(raw: unknown, fallbackFormat: JobCardFormat): JobCardRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<JobCardRecord>;
  if (typeof c.id !== 'string' || !c.id) return null;
  const now = new Date().toISOString();
  const snapshot = c.formatSnapshot
    ? normalizeFormat(c.formatSnapshot)
    : cloneFormat(fallbackFormat);
  const emptyVals = createEmptyValues();
  const opsById = new Map(
    (Array.isArray(c.operations) ? c.operations : []).map((row) => [row.rowId, row])
  );
  return {
    id: c.id,
    values: { ...emptyVals, ...(c.values ?? {}) },
    operations: snapshot.operations.map((op) => {
      const existing = opsById.get(op.id);
      return existing
        ? { ...existing, rowId: op.id, operationName: existing.operationName ?? op.name }
        : {
            rowId: op.id,
            operationName: op.name,
            date: '',
            machineNo: '',
            operationSequenceNo: '',
            operatorCode: '',
            totalQuantity: '',
          };
    }),
    formatSnapshot: snapshot,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : now,
    updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : now,
    lastPrintedAt: typeof c.lastPrintedAt === 'string' ? c.lastPrintedAt : undefined,
  };
}

export function loadFormat(): JobCardFormat {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEYS.FORMAT) ||
      localStorage.getItem(STORAGE_KEYS.LEGACY_FORMAT);
    if (!raw) return createDefaultFormat();
    return normalizeFormat(JSON.parse(raw));
  } catch {
    return createDefaultFormat();
  }
}

export function saveFormat(format: JobCardFormat): void {
  try {
    localStorage.setItem(STORAGE_KEYS.FORMAT, JSON.stringify(format));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadCompanyProfile(): CompanyProfile {
  const defaults = createDefaultCompanyProfile();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CompanyProfile>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : defaults.name,
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : '',
      address: typeof parsed.address === 'string' ? parsed.address : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      gstNo: typeof parsed.gstNo === 'string' ? parsed.gstNo : '',
    };
  } catch {
    return defaults;
  }
}

export function saveCompanyProfile(profile: CompanyProfile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadSavedCards(fallbackFormat: JobCardFormat): JobCardRecord[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEYS.CARDS) ||
      localStorage.getItem(STORAGE_KEYS.LEGACY_CARDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeCard(item, fallbackFormat))
      .filter((c): c is JobCardRecord => c !== null);
  } catch {
    return [];
  }
}

export function saveCardsList(cards: JobCardRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CARDS, JSON.stringify(cards));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadWorkspaceCards(fallbackFormat: JobCardFormat): JobCardRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WORKSPACE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed
          .map((item) => normalizeCard(item, fallbackFormat))
          .filter((c): c is JobCardRecord => c !== null);
        if (normalized.length > 0) return normalized;
      }
    }
    const legacyDraft = localStorage.getItem(STORAGE_KEYS.LEGACY_DRAFT);
    if (legacyDraft) {
      const migrated = normalizeCard(JSON.parse(legacyDraft), fallbackFormat);
      if (migrated) return [migrated];
    }
    return [];
  } catch {
    return [];
  }
}

export function saveWorkspaceCards(cards: JobCardRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.WORKSPACE, JSON.stringify(cards));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadRecentActivity(): RecentActivityItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 20);
  } catch {
    return [];
  }
}

export function saveRecentActivity(items: RecentActivityItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore quota errors gracefully
  }
}

export interface FullBackupPayload {
  version: 2;
  exportedAt: string;
  format: JobCardFormat;
  companyProfile: CompanyProfile;
  cards: JobCardRecord[];
  recent: RecentActivityItem[];
}

export function exportFullBackup(
  format: JobCardFormat,
  companyProfile: CompanyProfile,
  cards: JobCardRecord[],
  recent: RecentActivityItem[]
): void {
  const payload: FullBackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    format,
    companyProfile,
    cards,
    recent: recent.slice(0, 20),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `leakproof-job-cards-backup-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function parseFullBackup(rawText: string): FullBackupPayload | null {
  try {
    const parsed = JSON.parse(rawText) as Partial<FullBackupPayload>;
    if (!parsed || !Array.isArray(parsed.cards)) return null;
    const format = normalizeFormat(parsed.format);
    const defaultProfile = createDefaultCompanyProfile();
    const companyProfile: CompanyProfile = {
      name:
        typeof parsed.companyProfile?.name === 'string'
          ? parsed.companyProfile.name
          : defaultProfile.name,
      logoDataUrl:
        typeof parsed.companyProfile?.logoDataUrl === 'string'
          ? parsed.companyProfile.logoDataUrl
          : '',
      address:
        typeof parsed.companyProfile?.address === 'string'
          ? parsed.companyProfile.address
          : '',
      phone:
        typeof parsed.companyProfile?.phone === 'string' ? parsed.companyProfile.phone : '',
      email:
        typeof parsed.companyProfile?.email === 'string' ? parsed.companyProfile.email : '',
      gstNo:
        typeof parsed.companyProfile?.gstNo === 'string' ? parsed.companyProfile.gstNo : '',
    };
    const cards = parsed.cards
      .map((item) => normalizeCard(item, format))
      .filter((c): c is JobCardRecord => c !== null);
    const recent = Array.isArray(parsed.recent) ? parsed.recent.slice(0, 20) : [];
    return {
      version: 2,
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      format,
      companyProfile,
      cards,
      recent,
    };
  } catch {
    return null;
  }
}

/** Parse flexible user-typed date strings (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY) for month grouping */
export function parseJobCardDate(dateStr: string, fallbackIso: string): Date {
  const clean = dateStr.trim();
  if (clean) {
    // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
    const dmy = clean.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]) - 1;
      let year = Number(dmy[3]);
      if (year < 100) year += 2000;
      const d = new Date(year, month, day);
      if (!Number.isNaN(d.getTime())) return d;
    }
    // YYYY-MM-DD
    const ymd = clean.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
    if (ymd) {
      const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      if (!Number.isNaN(d.getTime())) return d;
    }
    // Fallback native parse
    const native = new Date(clean);
    if (!Number.isNaN(native.getTime())) return native;
  }
  const fb = new Date(fallbackIso);
  return Number.isNaN(fb.getTime()) ? new Date() : fb;
}

export function getMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getMonthHeading(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatDisplayDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function formatDisplayDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function matchesCardQuery(card: JobCardRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const fields = [
    card.values.jobCardNo,
    card.values.itemCode,
    card.values.drawingNo,
    card.values.drgNo,
    card.values.oaNo,
    card.values.jobCardDt,
    card.values.planDate,
    card.values.oaDt,
  ];
  return fields.some((f) => (f || '').toLowerCase().includes(q));
}
