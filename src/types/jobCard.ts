export interface OperationRowTemplate {
  id: string;
  name: string;
}

export interface JobCardLabels {
  companyName: string;
  documentTitle: string;
  formatNo: string;
  revNo: string;

  // 15 exact header / planning / store boxes
  jobCardNo: string;
  jobCardDt: string;
  totalQuantity: string;
  itemCode: string;
  drawingNo: string;
  planDate: string;
  qtyReqdPlanning: string;
  drgNo: string;
  oaNo: string;
  oaDt: string;
  qtyIssuedStore: string;
  simNo: string;
  materialRequired: string;
  grirNo: string;
  issuedBy: string;

  // 6 exact operation table columns
  colOperationSequence: string;
  colDate: string;
  colMachineNo: string;
  colOperationSequenceNo: string;
  colOperatorCode: string;
  colTotalQuantity: string;

  // Final Inspection section
  finalInspectionTitle: string;
  inspectionNo: string;
  inspectionDate: string;
  checkedBy: string;
  fiTotalQty: string;
  acceptedQty: string;
  reworkQty: string;
  rejectedQty: string;
  reworkRejectionDetail: string;
  statusAfterRework: string;
  jobCompletedOn: string;
  completedQty: string;
  productionSign: string;
  qaInspectorSign: string;
  signQty: string;
}

export interface JobCardFormat {
  labels: JobCardLabels;
  operations: OperationRowTemplate[];
}

export interface CompanyProfile {
  name: string;
  logoDataUrl: string;
  address: string;
  phone: string;
  email: string;
  gstNo: string;
}

export interface OperationRowValues {
  rowId: string;
  operationName: string;
  date: string;
  machineNo: string;
  operationSequenceNo: string;
  operatorCode: string;
  totalQuantity: string;
}

export interface JobCardValues {
  jobCardNo: string;
  jobCardDt: string;
  totalQuantity: string;
  itemCode: string;
  drawingNo: string;
  planDate: string;
  qtyReqdPlanning: string;
  drgNo: string;
  oaNo: string;
  oaDt: string;
  qtyIssuedStore: string;
  simNo: string;
  materialRequired: string;
  grirNo: string;
  issuedBy: string;

  inspectionNo: string;
  inspectionDate: string;
  checkedBy: string;
  fiTotalQty: string;
  acceptedQty: string;
  reworkQty: string;
  rejectedQty: string;
  reworkRejectionDetail: string;
  statusAfterRework: string;
  jobCompletedOn: string;
  completedQty: string;
  productionSign: string;
  qaInspectorSign: string;
  signQty: string;
}

export interface JobCardRecord {
  id: string;
  /** Unique offline QR payload (plain text details refreshed on Save) */
  qrCode?: string;
  values: JobCardValues;
  operations: OperationRowValues[];
  /** Preserves the exact format labels & rows active when this card was saved */
  formatSnapshot: JobCardFormat;
  createdAt: string;
  updatedAt: string;
  lastPrintedAt?: string;
  /** Epoch ms for offline-first latest-edit-wins conflict resolution */
  updatedAtMs?: number;
  updatedByDevice?: string;
  version?: number;
  /** Soft-delete timestamp (empty/undefined when active; ISO string when in 30-day Recycle Bin) */
  deletedAt?: string;
  deletedAtMs?: number;
  /** True locally when waiting in the offline sync queue */
  syncPending?: boolean;
}

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error';

export type SyncActionType = 'upsert' | 'delete' | 'restore' | 'purge';

export interface SyncQueueItem {
  id: string;
  cardId: string;
  companyCode: string;
  action: SyncActionType;
  cardSnapshot?: JobCardRecord;
  queuedAt: string;
  queuedAtMs: number;
  attempts: number;
  lastError?: string;
}

export interface CardVersionEntry {
  id: string;
  cardId: string;
  companyCode: string;
  reason: 'conflict' | 'edit' | 'delete';
  savedAt: string;
  sourceDevice: string;
  snapshot: JobCardRecord;
}

export interface RecentActivityItem {
  cardId: string;
  action: 'saved' | 'printed';
  timestamp: string;
  jobCardNo: string;
  itemCode: string;
  jobCardDt: string;
}

export type AppTab = 'manager' | 'home' | 'dashboard' | 'recent' | 'format' | 'profile';

/* ============================================================================
 * PRODUCTION JOB CARD MANAGEMENT (Auth RBAC + 8 Production Stages + Sync)
 * ============================================================================ */

export type ProductionStageKey =
  | 'welding'
  | 'hydroTesting'
  | 'painting'
  | 'blasting'
  | 'pickling'
  | 'buffing'
  | 'assembly'
  | 'dispatch';

export interface ProductionStageMeta {
  key: ProductionStageKey;
  label: string;
  shortLabel: string;
  order: number;
}

export const PRODUCTION_STAGES: ProductionStageMeta[] = [
  { key: 'welding', label: 'Welding', shortLabel: 'Weld', order: 1 },
  { key: 'hydroTesting', label: 'Hydro Testing', shortLabel: 'Hydro', order: 2 },
  { key: 'blasting', label: 'Blasting', shortLabel: 'Blast', order: 3 },
  { key: 'pickling', label: 'Pickling', shortLabel: 'Pickle', order: 4 },
  { key: 'buffing', label: 'Buffing', shortLabel: 'Buff', order: 5 },
  { key: 'painting', label: 'Painting', shortLabel: 'Paint', order: 6 },
  { key: 'assembly', label: 'Assembly', shortLabel: 'Assy', order: 7 },
  { key: 'dispatch', label: 'Dispatch', shortLabel: 'Disp', order: 8 },
];

export type StageStatus = 'Pending' | 'In Progress' | 'Completed';
export type JobCardOverallStatus = 'Pending' | 'In Progress' | 'Completed';

export interface StageProgress {
  status: StageStatus;
  updatedAt: string;
  operator: string;
  notes: string;
}

export type StagesMap = Record<ProductionStageKey, StageProgress>;

export interface ManagedJobCard {
  id: string;
  jobCardNo: string;
  customerName: string;
  poNumber: string;
  orderNumber: string;
  drawingNumber: string;
  material: string;
  quantity: number;
  jobDescription: string;
  date: string;
  remarks: string;
  status: JobCardOverallStatus;
  stages: StagesMap;
  ownerUid: string;
  ownerName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  updatedAtMs: number;
  version: number;
  deletedAt: string;
  deletedAtMs: number;
  /** Local-only flag indicating unsynced offline edits */
  syncPending?: boolean;
}

export type UserRole = 'admin' | 'supervisor';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedSyncItem {
  id: string;
  cardId: string;
  action: 'create' | 'update' | 'delete';
  payload: ManagedJobCard;
  baseUpdatedAtMs: number;
  queuedAt: string;
  queuedAtMs: number;
  attempts: number;
  status: 'pending' | 'failed';
  lastError?: string;
}

export interface ConflictRecord {
  id: string;
  cardId: string;
  jobCardNo: string;
  detectedAt: string;
  reason: string;
  localCard: ManagedJobCard;
  remoteCard: ManagedJobCard;
}

