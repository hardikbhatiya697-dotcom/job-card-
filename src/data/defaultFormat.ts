import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  JobCardValues,
  OperationRowTemplate,
} from '../types/jobCard';

/** Exact spellings and capitalization copied verbatim from attached PDF (Format No.: P/PR/02,Rev.01) */
const DEFAULT_OPERATION_NAMES: string[] = [
  'Band Saw',
  'Turning',
  'Turning',
  'Turning',
  'Drilling',
  'Drilling',
  'Tapping',
  'Grinding',
  'Grinding',
  'Milling',
  'Punching',
  'Sloting',
  'Finishing',
  'Lapping',
  'Shrink fitting',
  'welding',
  'Testing',
];

export function createDefaultOperations(): OperationRowTemplate[] {
  return DEFAULT_OPERATION_NAMES.map((name, index) => ({
    id: `op-${index + 1}`,
    name,
  }));
}

export function createDefaultFormat(): JobCardFormat {
  return {
    labels: {
      companyName: 'Leak-Proof Engineering (1) Pvt. Ltd',
      documentTitle: 'Job Card',
      formatNo: 'Format No.: P/PR/02,Rev.01',
      revNo: '',

      jobCardNo: 'Job Card No:',
      jobCardDt: 'Job Card Dt:',
      totalQuantity: 'Total Quantity:',
      itemCode: 'Item Code:',
      drawingNo: 'Drawing No',
      planDate: 'PlanDate:',
      qtyReqdPlanning: 'Qty. (Reqd. Planning):',
      drgNo: 'Drg No:',
      oaNo: 'OA No:',
      oaDt: 'OA Dt:',
      qtyIssuedStore: 'Qty. (Issued. Store):',
      simNo: 'SIM No.',
      materialRequired: 'Material Required :',
      grirNo: 'GRIR No.',
      issuedBy: 'ISSUED BY',

      colOperationSequence: 'Operation Sequence',
      colDate: 'Date',
      colMachineNo: 'Machine No',
      colOperationSequenceNo: 'Operation Sequence No',
      colOperatorCode: 'Operator Code',
      colTotalQuantity: 'Total Quantity',

      finalInspectionTitle: 'Final Inspection',
      inspectionNo: 'Inspection No.',
      inspectionDate: 'Inspection Date:',
      checkedBy: 'Checked by :',
      fiTotalQty: 'Total Qty :',
      acceptedQty: 'Accepted Qty. :',
      reworkQty: 'Rework Qty. :',
      rejectedQty: 'Rejected Qty. :',
      reworkRejectionDetail: 'Rework/Rejection Detail :',
      statusAfterRework: 'Status After Rework',
      jobCompletedOn: 'Job Completed On',
      completedQty: 'Qty.',
      productionSign: 'Production Sign.',
      qaInspectorSign: 'Qa Inspector Sign.',
      signQty: 'Qty.',
    },
    operations: createDefaultOperations(),
  };
}

/** Blank company details — never invent address, phone, email, or GST */
export function createDefaultCompanyProfile(): CompanyProfile {
  return {
    name: 'Leak-Proof Engineering (1) Pvt. Ltd',
    logoDataUrl: '',
    address: '',
    phone: '',
    email: '',
    gstNo: '',
  };
}

export function cloneFormat(format: JobCardFormat): JobCardFormat {
  return {
    labels: { ...format.labels },
    operations: format.operations.map((op) => ({ ...op })),
  };
}

export function createEmptyValues(): JobCardValues {
  return {
    jobCardNo: '',
    jobCardDt: '',
    totalQuantity: '',
    itemCode: '',
    drawingNo: '',
    planDate: '',
    qtyReqdPlanning: '',
    drgNo: '',
    oaNo: '',
    oaDt: '',
    qtyIssuedStore: '',
    simNo: '',
    materialRequired: '',
    grirNo: '',
    issuedBy: '',

    inspectionNo: '',
    inspectionDate: '',
    checkedBy: '',
    fiTotalQty: '',
    acceptedQty: '',
    reworkQty: '',
    rejectedQty: '',
    reworkRejectionDetail: '',
    statusAfterRework: '',
    jobCompletedOn: '',
    completedQty: '',
    productionSign: '',
    qaInspectorSign: '',
    signQty: '',
  };
}

export function generateId(prefix = 'jc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createBlankRecord(format: JobCardFormat): JobCardRecord {
  const now = new Date().toISOString();
  const snapshot = cloneFormat(format);
  const id = generateId('jc');
  return {
    id,
    qrCode: `LPJC:${id}`,
    values: createEmptyValues(),
    operations: snapshot.operations.map((op) => ({
      rowId: op.id,
      operationName: op.name,
      date: '',
      machineNo: '',
      operationSequenceNo: '',
      operatorCode: '',
      totalQuantity: '',
    })),
    formatSnapshot: snapshot,
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneCardAsNew(source: JobCardRecord): JobCardRecord {
  const now = new Date().toISOString();
  const id = generateId('jc');
  return {
    id,
    qrCode: `LPJC:${id}`,
    values: {
      ...source.values,
      jobCardNo: source.values.jobCardNo ? `${source.values.jobCardNo} (Copy)` : '',
    },
    operations: source.operations.map((row) => ({ ...row })),
    formatSnapshot: cloneFormat(source.formatSnapshot),
    createdAt: now,
    updatedAt: now,
  };
}
