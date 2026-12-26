import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { CompanyProfile, JobCardFormat, JobCardLabels } from '../types/jobCard';
import {
  cloneFormat,
  createBlankRecord,
  createDefaultFormat,
  generateId,
} from '../data/defaultFormat';
import { JobCardSheet } from './JobCardSheet';

interface FormatEditViewProps {
  format: JobCardFormat;
  companyProfile: CompanyProfile;
  onSaveFormat: (nextFormat: JobCardFormat) => void;
  onResetFormat: () => void;
}

const LABEL_GROUPS: { title: string; fields: { key: keyof JobCardLabels; hint: string }[] }[] = [
  {
    title: 'Header & Format Number',
    fields: [
      { key: 'documentTitle', hint: 'Document Title' },
      { key: 'formatNo', hint: 'Format Number' },
      { key: 'revNo', hint: 'Revision' },
    ],
  },
  {
    title: 'Job Info Boxes (15 fields)',
    fields: [
      { key: 'jobCardNo', hint: 'Job Card No' },
      { key: 'jobCardDt', hint: 'Job Card Dt' },
      { key: 'totalQuantity', hint: 'Total Quantity' },
      { key: 'itemCode', hint: 'Item Code' },
      { key: 'drawingNo', hint: 'Drawing No' },
      { key: 'planDate', hint: 'Plan Date' },
      { key: 'qtyReqdPlanning', hint: 'Qty (Reqd. Planning)' },
      { key: 'drgNo', hint: 'Drg No' },
      { key: 'oaNo', hint: 'OA No' },
      { key: 'oaDt', hint: 'OA Dt' },
      { key: 'qtyIssuedStore', hint: 'Qty (Issued Store)' },
      { key: 'simNo', hint: 'SIM No' },
      { key: 'materialRequired', hint: 'Material Required' },
      { key: 'grirNo', hint: 'GRIR No' },
      { key: 'issuedBy', hint: 'Issued By' },
    ],
  },
  {
    title: 'Operation Table Headers',
    fields: [
      { key: 'colOperationSequence', hint: 'Column 1' },
      { key: 'colDate', hint: 'Column 2' },
      { key: 'colMachineNo', hint: 'Column 3' },
      { key: 'colOperationSequenceNo', hint: 'Column 4' },
      { key: 'colOperatorCode', hint: 'Column 5' },
      { key: 'colTotalQuantity', hint: 'Column 6' },
    ],
  },
  {
    title: 'Final Inspection Labels',
    fields: [
      { key: 'finalInspectionTitle', hint: 'Section Heading' },
      { key: 'inspectionNo', hint: 'Inspection No' },
      { key: 'inspectionDate', hint: 'Inspection Date' },
      { key: 'checkedBy', hint: 'Checked By' },
      { key: 'fiTotalQty', hint: 'Total Qty' },
      { key: 'acceptedQty', hint: 'Accepted Qty' },
      { key: 'reworkQty', hint: 'Rework Qty' },
      { key: 'rejectedQty', hint: 'Rejected Qty' },
      { key: 'reworkRejectionDetail', hint: 'Rework/Rejection Detail' },
      { key: 'statusAfterRework', hint: 'Status After Rework' },
      { key: 'jobCompletedOn', hint: 'Job Completed On' },
      { key: 'completedQty', hint: 'Completed Qty' },
      { key: 'productionSign', hint: 'Production Sign' },
      { key: 'qaInspectorSign', hint: 'QA Inspector Sign' },
      { key: 'signQty', hint: 'Bottom Sign Qty' },
    ],
  },
];

export const FormatEditView: React.FC<FormatEditViewProps> = ({
  format,
  companyProfile,
  onSaveFormat,
  onResetFormat,
}) => {
  const [draft, setDraft] = useState<JobCardFormat>(() => cloneFormat(format));
  const [showConfirmReset, setShowConfirmReset] = useState(false);

  const previewCard = useMemo(() => createBlankRecord(draft), [draft]);

  const updateLabel = (key: keyof JobCardLabels, val: string) => {
    setDraft((prev) => ({
      ...prev,
      labels: { ...prev.labels, [key]: val },
    }));
  };

  const updateOpName = (id: string, name: string) => {
    setDraft((prev) => ({
      ...prev,
      operations: prev.operations.map((op) => (op.id === id ? { ...op, name } : op)),
    }));
  };

  const addOpRow = () => {
    setDraft((prev) => ({
      ...prev,
      operations: [...prev.operations, { id: generateId('op'), name: 'New Operation' }],
    }));
  };

  const removeOpRow = (id: string) => {
    setDraft((prev) => {
      if (prev.operations.length <= 1) return prev;
      return {
        ...prev,
        operations: prev.operations.filter((op) => op.id !== id),
      };
    });
  };

  const moveOpRow = (id: string, dir: 'up' | 'down') => {
    setDraft((prev) => {
      const idx = prev.operations.findIndex((op) => op.id === id);
      if (idx === -1) return prev;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.operations.length) return prev;
      const next = [...prev.operations];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, operations: next };
    });
  };

  const handleReset = () => {
    const defaults = createDefaultFormat();
    setDraft(defaults);
    onResetFormat();
    setShowConfirmReset(false);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 font-display">Format Edit</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Naye cards ke labels aur rows badlein. Purane saved cards apna purana format rakhenge.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showConfirmReset ? (
            <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-md px-2.5 py-1.5">
              <span className="text-xs font-medium text-amber-900">Original karein?</span>
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-amber-700 rounded"
              >
                Haan
              </button>
              <button
                type="button"
                onClick={() => setShowConfirmReset(false)}
                className="px-2 py-1 text-xs font-medium text-amber-900"
              >
                Nahi
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to original
            </button>
          )}
          <button
            type="button"
            onClick={() => onSaveFormat(draft)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap min-h-[40px]"
          >
            <Save className="w-3.5 h-3.5" />
            Save Format
          </button>
        </div>
      </div>

      {/* Live Scaled Preview matching exact 180.7mm × 126mm master PDF proportions */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Live Card Preview</span>
          <span className="font-mono tabular-nums">180.7mm × 126mm</span>
        </div>
        <div className="overflow-x-auto bg-[#eef1f5] rounded-md p-2.5 flex justify-center">
          <div
            style={{
              width: '546px',
              height: '381px',
              position: 'relative',
              overflow: 'hidden',
              backgroundColor: '#ffffff',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.1)',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: '180.7mm',
                height: '126mm',
                transform: 'scale(0.8)',
                transformOrigin: 'top left',
              }}
            >
              <JobCardSheet
                format={draft}
                card={previewCard}
                companyProfile={companyProfile}
                variant="print"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Operation Rows Editor */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 font-display">
              Operation Rows ({draft.operations.length})
            </h2>
            <p className="text-xs text-slate-500">
              Row rename, add, remove ya upar-neeche reorder karein
            </p>
          </div>
          <button
            type="button"
            onClick={addOpRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap min-h-[38px]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {draft.operations.map((op, idx) => (
            <div
              key={op.id}
              className="flex items-center gap-1.5 border border-slate-200 rounded-md px-2 py-1.5 bg-slate-50/50"
            >
              <span className="text-[11px] font-mono text-slate-400 w-5 text-right tabular-nums shrink-0">
                {idx + 1}.
              </span>
              <input
                type="text"
                value={op.name}
                onChange={(e) => updateOpName(op.id, e.target.value)}
                aria-label={`Operation row ${idx + 1}`}
                className="flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => moveOpRow(op.id, 'up')}
                disabled={idx === 0}
                aria-label="Move up"
                className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveOpRow(op.id, 'down')}
                disabled={idx === draft.operations.length - 1}
                aria-label="Move down"
                className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeOpRow(op.id)}
                disabled={draft.operations.length <= 1}
                aria-label="Remove row"
                className="p-1.5 text-red-600 hover:text-red-800 disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Labels Editor */}
      {LABEL_GROUPS.map((group) => (
        <div key={group.title} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 font-display">{group.title}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {group.fields.map(({ key, hint }) => (
              <label key={key} className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">{hint}</span>
                <input
                  type="text"
                  value={draft.labels[key]}
                  onChange={(e) => updateLabel(key, e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
