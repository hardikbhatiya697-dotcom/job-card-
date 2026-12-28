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

export type AppTab = 'home' | 'dashboard' | 'recent' | 'format' | 'profile';
