import React from 'react';
import { ScanBarcode } from 'lucide-react';
import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  JobCardValues,
  OperationRowValues,
} from '../types/jobCard';

export type SheetVariant = 'screen' | 'print';

interface JobCardSheetProps {
  /** Always pass card.formatSnapshot so old saved cards keep their original format */
  format: JobCardFormat;
  card: JobCardRecord;
  companyProfile: CompanyProfile;
  variant?: SheetVariant;
  onChangeValue?: (key: keyof JobCardValues, value: string) => void;
  onChangeOperation?: (
    rowId: string,
    field: keyof Omit<OperationRowValues, 'rowId' | 'operationName'>,
    value: string
  ) => void;
  onScanOperation?: (
    rowId: string,
    field: 'machineNo' | 'operatorCode',
    operationName: string
  ) => void;
}

/* ============================================================================
 * EXACT MILLIMETRE GEOMETRY FOR PRINT (NO PERCENTAGES, NO ZOOM, NO TAILWIND)
 * Card outer box: 180.70mm × 126.00mm (border 0.45mm each side)
 * Inner box:      179.80mm × 125.10mm
 * Master vertical divider: 121.37mm (left) | 58.43mm (right) = 179.80mm
 * ============================================================================ */
const P = {
  CARD_W: 180.7,
  CARD_H: 126.0,
  BORDER: 0.45,
  INNER_W: 179.8,
  LEFT_W: 121.37,
  RIGHT_W: 58.43,
  // Top 3 rows
  TOP_C1: 65.63,
  TOP_C2: 55.74, // 65.63 + 55.74 = 121.37mm
  TOP_C3: 58.43,
  // Middle block
  MID_ITEM: 60.68,
  MID_DRG: 60.69, // 60.68 + 60.69 = 121.37mm
  MID_SIM: 31.11,
  MID_ISS: 27.32, // 31.11 + 27.32 = 58.43mm
  // Operation table 6 cols (sum = 121.37mm)
  OP_C1: 21.24,
  OP_C2: 12.99,
  OP_C3: 14.32,
  OP_C4: 36.9,
  OP_C5: 19.18,
  OP_C6: 16.74,
  // Bottom signature 5 cols (sum = 179.80mm; divider at 121.37mm)
  SG_C1: 42.25,
  SG_C2: 19.78,
  SG_C3: 59.34, // 42.25 + 19.78 + 59.34 = 121.37mm
  SG_C4: 40.81,
  SG_C5: 17.62,
  // Vertical bands (sum = 125.10mm)
  H_HEADER: 10.6,
  H_INFO_ROW: 4.5, // ×3 = 13.50mm
  H_MID: 13.4,
  H_SPACER: 2.4,
  H_TBL_HDR: 7.8,
  H_BODY: 67.4,
  H_SIGN_LBL: 4.3,
  H_SIGN_VAL: 5.7,
} as const;

const FONT_SANS = 'Arial, Helvetica, sans-serif';
const FONT_MONO = '"Courier New", Consolas, monospace';

interface PrintTextProps {
  text: string;
  align?: 'left' | 'center' | 'right';
  fontSize?: string;
  bold?: boolean;
  mono?: boolean;
  nowrap?: boolean;
}

/** Pure plain-text span with zero input/border/focus drift for print & Android PDF */
const PrintText: React.FC<PrintTextProps> = ({
  text,
  align = 'left',
  fontSize = '2.15mm',
  bold = false,
  mono = false,
  nowrap = true,
}) => (
  <span
    style={{
      display: 'block',
      fontFamily: mono ? FONT_MONO : FONT_SANS,
      fontSize,
      lineHeight: '1.1',
      fontWeight: bold ? 700 : 400,
      color: '#000000',
      textAlign: align,
      whiteSpace: nowrap ? 'nowrap' : 'pre-wrap',
      overflow: 'hidden',
      textOverflow: nowrap ? 'ellipsis' : 'clip',
      minWidth: 0,
      margin: 0,
      padding: 0,
      border: 'none',
      background: 'transparent',
    }}
  >
    {text}
  </span>
);

interface InlineCellProps {
  label: string;
  value: string;
  valueKey: keyof JobCardValues;
  isPrint: boolean;
  width?: string;
  height?: string;
  borderLeft?: string;
  borderRight?: string;
  borderBottom?: string;
  padClass?: string;
  padPrint?: string;
  labelClass?: string;
  valClass?: string;
  labelSizePrint?: string;
  valSizePrint?: string;
  labelBold?: boolean;
  onChangeValue?: (key: keyof JobCardValues, value: string) => void;
}

const InlineCell: React.FC<InlineCellProps> = ({
  label,
  value,
  valueKey,
  isPrint,
  width,
  height,
  borderLeft,
  borderRight,
  borderBottom,
  padClass = '',
  padPrint = '0mm 1.2mm',
  labelClass = '',
  valClass = '',
  labelSizePrint = '2.1mm',
  valSizePrint = '2.2mm',
  labelBold = true,
  onChangeValue,
}) => {
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPrint) return;
    const inp = e.currentTarget.querySelector('input') as HTMLInputElement | null;
    if (inp && document.activeElement !== inp && e.target === e.currentTarget) {
      inp.focus();
    }
  };

  if (isPrint) {
    return (
      <div
        style={{
          width,
          height,
          borderLeft,
          borderRight,
          borderBottom,
          padding: padPrint,
          display: 'flex',
          alignItems: 'center',
          gap: '0.9mm',
          overflow: 'hidden',
          boxSizing: 'border-box',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontFamily: FONT_SANS,
            fontSize: labelSizePrint,
            lineHeight: '1.08',
            fontWeight: labelBold ? 700 : 400,
            color: '#000000',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {label}
        </span>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: valSizePrint,
            lineHeight: '1.08',
            fontWeight: 400,
            color: '#000000',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            flex: '1 1 0',
            minWidth: 0,
          }}
        >
          {value}
        </span>
      </div>
    );
  }

  return (
    <div
      onClick={handleClick}
      style={{
        borderLeft,
        borderRight,
        borderBottom,
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
      className={`${padClass} cursor-text hover:bg-blue-50/40`}
    >
      <span className={`font-bold text-black whitespace-nowrap shrink-0 ${labelClass}`}>
        {label}
      </span>
      <input
        type="text"
        value={value}
        aria-label={label}
        onChange={(e) => onChangeValue?.(valueKey, e.target.value)}
        className={`font-mono text-black flex-1 min-w-0 tabular-nums ${valClass}`}
      />
    </div>
  );
};

/**
 * Exact HTML/CSS replica of master PDF:
 * Leak-Proof Engineering (1) Pvt. Ltd — Job Card (Format No.: P/PR/02,Rev.01)
 *
 * - Print mode (`variant="print"`): 100% pure millimetre (mm) absolute/flex layout
 *   with plain-text spans (NO percentages, NO zoom, NO inputs, NO Tailwind dependency)
 *   so Android PrintManager / Save-as-PDF and Desktop Chrome match pixel-for-pixel.
 * - Screen mode (`variant="screen"`): Responsive editable form inputs with barcode scanners.
 */
export const JobCardSheet: React.FC<JobCardSheetProps> = ({
  format,
  card,
  companyProfile,
  variant = 'screen',
  onChangeValue,
  onChangeOperation,
  onScanOperation,
}) => {
  const isPrint = variant === 'print';
  const { labels } = format;
  const { values } = card;

  const displayCompanyName = companyProfile.name.trim() || labels.companyName;
  const formatLine =
    labels.revNo && labels.revNo.trim()
      ? `${labels.formatNo} ${labels.revNo}`
      : labels.formatNo;

  const contactLine = [
    companyProfile.address.trim(),
    companyProfile.phone.trim() && `Ph: ${companyProfile.phone.trim()}`,
    companyProfile.email.trim(),
    companyProfile.gstNo.trim() && `GST: ${companyProfile.gstNo.trim()}`,
  ]
    .filter(Boolean)
    .join(' | ');

  // Align operation rows with the card's own format snapshot
  const rowMap = new Map(card.operations.map((r) => [r.rowId, r]));
  const rows: OperationRowValues[] = format.operations.map((op) => {
    const existing = rowMap.get(op.id);
    return (
      existing ?? {
        rowId: op.id,
        operationName: op.name,
        date: '',
        machineNo: '',
        operationSequenceNo: '',
        operatorCode: '',
        totalQuantity: '',
      }
    );
  });

  const N = Math.max(rows.length, 1);
  const fiSimpleRows: { label: string; key: keyof JobCardValues }[] = [
    { label: labels.inspectionDate, key: 'inspectionDate' },
    { label: labels.checkedBy, key: 'checkedBy' },
    { label: labels.fiTotalQty, key: 'fiTotalQty' },
    { label: labels.acceptedQty, key: 'acceptedQty' },
    { label: labels.reworkQty, key: 'reworkQty' },
    { label: labels.rejectedQty, key: 'rejectedQty' },
  ];

  // =========================================================================
  // DEDICATED PRINT RENDER — 100% EXACT MILLIMETRES (mm), ZERO PERCENTAGES
  // =========================================================================
  if (isPrint) {
    const line = '0.26mm solid #000000';
    const heavy = `${P.BORDER}mm solid #000000`;
    const rowHMm = P.H_BODY / N;
    const detailBoxRows = Math.max(1, N - 10);
    const detailBoxHMm = rowHMm * detailBoxRows;
    const opFontMm = rows.length > 19 ? '1.8mm' : '2.05mm';

    // Exact Y coordinates inside inner 179.80mm × 125.10mm card box
    const Y_HEADER = 0;
    const Y_ROW1 = P.H_HEADER; // 10.60mm
    const Y_ROW2 = Y_ROW1 + P.H_INFO_ROW; // 15.10mm
    const Y_ROW3 = Y_ROW2 + P.H_INFO_ROW; // 19.60mm
    const Y_MID = Y_ROW3 + P.H_INFO_ROW; // 24.10mm
    const Y_SPACER = Y_MID + P.H_MID; // 37.50mm
    const Y_TBL_HDR = Y_SPACER + P.H_SPACER; // 39.90mm
    const Y_BODY = Y_TBL_HDR + P.H_TBL_HDR; // 47.70mm
    const Y_SIGN_LBL = Y_BODY + P.H_BODY; // 115.10mm
    const Y_SIGN_VAL = Y_SIGN_LBL + P.H_SIGN_LBL; // 119.40mm

    const opCols = [P.OP_C1, P.OP_C2, P.OP_C3, P.OP_C4, P.OP_C5, P.OP_C6];
    const opHeaders = [
      labels.colOperationSequence,
      labels.colDate,
      labels.colMachineNo,
      labels.colOperationSequenceNo,
      labels.colOperatorCode,
      labels.colTotalQuantity,
    ];
    const sgCols = [P.SG_C1, P.SG_C2, P.SG_C3, P.SG_C4, P.SG_C5];
    const sgItems: { label: string; key: keyof JobCardValues }[] = [
      { label: labels.jobCompletedOn, key: 'jobCompletedOn' },
      { label: labels.completedQty, key: 'completedQty' },
      { label: labels.productionSign, key: 'productionSign' },
      { label: labels.qaInspectorSign, key: 'qaInspectorSign' },
      { label: labels.signQty, key: 'signQty' },
    ];

    return (
      <div
        className="jobcard-sheet jc-card-mm"
        style={{
          position: 'relative',
          width: `${P.CARD_W}mm`,
          height: `${P.CARD_H}mm`,
          border: heavy,
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          overflow: 'hidden',
          fontFamily: FONT_SANS,
          color: '#000000',
          margin: 0,
          padding: 0,
        }}
      >
        {/* 1. HEADER BAND (0mm .. 10.60mm) */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_HEADER}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_HEADER}mm`,
            borderBottom: line,
            boxSizing: 'border-box',
          }}
        >
          {/* Format No.: P/PR/02,Rev.01 */}
          <span
            style={{
              position: 'absolute',
              top: '0.9mm',
              right: '1.8mm',
              fontFamily: FONT_SANS,
              fontSize: '2.5mm',
              lineHeight: 1,
              color: '#000000',
              whiteSpace: 'nowrap',
            }}
          >
            {formatLine}
          </span>

          {/* Company Logo + Name */}
          <div
            style={{
              position: 'absolute',
              left: '1.8mm',
              bottom: '1.1mm',
              width: '78mm',
              display: 'flex',
              alignItems: 'center',
              gap: '1.5mm',
              overflow: 'hidden',
            }}
          >
            {companyProfile.logoDataUrl && (
              <img
                src={companyProfile.logoDataUrl}
                alt={displayCompanyName}
                style={{
                  height: '6.2mm',
                  width: 'auto',
                  maxWidth: '13mm',
                  objectFit: 'contain',
                  flexShrink: 0,
                }}
              />
            )}
            <div style={{ minWidth: 0, overflow: 'hidden' }}>
              <PrintText text={displayCompanyName} fontSize="2.85mm" bold />
              {contactLine && (
                <PrintText text={contactLine} fontSize="1.55mm" />
              )}
            </div>
          </div>

          {/* Center Title: Job Card */}
          <span
            style={{
              position: 'absolute',
              left: '89.9mm',
              bottom: '1.05mm',
              transform: 'translateX(-50%)',
              fontFamily: FONT_SANS,
              fontSize: '3.9mm',
              lineHeight: 1,
              fontWeight: 700,
              color: '#000000',
              whiteSpace: 'nowrap',
            }}
          >
            {labels.documentTitle}
          </span>
        </div>

        {/* 2. TOP 3 INFO ROWS (exact mm columns locking divider at 121.37mm) */}
        {[
          {
            top: Y_ROW1,
            c1: { label: labels.jobCardNo, key: 'jobCardNo' as const },
            c2: { label: labels.drawingNo, key: 'drawingNo' as const },
            c3: { label: labels.oaNo, key: 'oaNo' as const },
          },
          {
            top: Y_ROW2,
            c1: { label: labels.jobCardDt, key: 'jobCardDt' as const },
            c2: { label: labels.planDate, key: 'planDate' as const },
            c3: { label: labels.oaDt, key: 'oaDt' as const },
          },
          {
            top: Y_ROW3,
            c1: { label: labels.totalQuantity, key: 'totalQuantity' as const },
            c2: { label: labels.qtyReqdPlanning, key: 'qtyReqdPlanning' as const },
            c3: { label: labels.qtyIssuedStore, key: 'qtyIssuedStore' as const },
          },
        ].map((r, ri) => (
          <div
            key={ri}
            style={{
              position: 'absolute',
              left: 0,
              top: `${r.top}mm`,
              width: `${P.INNER_W}mm`,
              height: `${P.H_INFO_ROW}mm`,
              display: 'flex',
              borderBottom: line,
              boxSizing: 'border-box',
            }}
          >
            <InlineCell
              isPrint
              label={r.c1.label}
              value={values[r.c1.key]}
              valueKey={r.c1.key}
              width={`${P.TOP_C1}mm`}
              height={`${P.H_INFO_ROW}mm`}
            />
            <InlineCell
              isPrint
              label={r.c2.label}
              value={values[r.c2.key]}
              valueKey={r.c2.key}
              width={`${P.TOP_C2}mm`}
              height={`${P.H_INFO_ROW}mm`}
              borderLeft={line}
            />
            <InlineCell
              isPrint
              label={r.c3.label}
              value={values[r.c3.key]}
              valueKey={r.c3.key}
              width={`${P.TOP_C3}mm`}
              height={`${P.H_INFO_ROW}mm`}
              borderLeft={line}
            />
          </div>
        ))}

        {/* 3. MIDDLE BLOCK (Item Code / Drg No / Material | SIM / GRIR | ISSUED BY) */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_MID}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_MID}mm`,
            display: 'flex',
            borderBottom: line,
            boxSizing: 'border-box',
          }}
        >
          {/* Left 121.37mm */}
          <div
            style={{
              width: `${P.LEFT_W}mm`,
              height: `${P.H_MID}mm`,
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', height: '4.8mm', paddingTop: '0.4mm', boxSizing: 'border-box' }}>
              <InlineCell
                isPrint
                label={labels.itemCode}
                value={values.itemCode}
                valueKey="itemCode"
                width={`${P.MID_ITEM}mm`}
                height="4.4mm"
              />
              <InlineCell
                isPrint
                label={labels.drgNo}
                value={values.drgNo}
                valueKey="drgNo"
                width={`${P.MID_DRG}mm`}
                height="4.4mm"
              />
            </div>
            <div
              style={{
                height: '8.6mm',
                padding: '0.6mm 1.2mm 0.4mm 1.2mm',
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={labels.materialRequired} fontSize="2.1mm" bold />
              <div style={{ marginTop: '0.35mm' }}>
                <PrintText
                  text={values.materialRequired}
                  fontSize="2.15mm"
                  mono
                  nowrap={false}
                />
              </div>
            </div>
          </div>

          {/* Middle 31.11mm (SIM No. / GRIR No.) */}
          <div
            style={{
              width: `${P.MID_SIM}mm`,
              height: `${P.H_MID}mm`,
              borderLeft: line,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              paddingBottom: '2mm',
              boxSizing: 'border-box',
            }}
          >
            <InlineCell
              isPrint
              label={labels.simNo}
              value={values.simNo}
              valueKey="simNo"
              width={`${P.MID_SIM}mm`}
              height="4.6mm"
              padPrint="0.3mm 1.1mm 0mm 1.1mm"
            />
            <InlineCell
              isPrint
              label={labels.grirNo}
              value={values.grirNo}
              valueKey="grirNo"
              width={`${P.MID_SIM}mm`}
              height="4.4mm"
              padPrint="0mm 1.1mm"
            />
          </div>

          {/* Right 27.32mm (ISSUED BY) */}
          <div
            style={{
              width: `${P.MID_ISS}mm`,
              height: `${P.H_MID}mm`,
              borderLeft: line,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '0.7mm 1mm',
              boxSizing: 'border-box',
            }}
          >
            <PrintText text={labels.issuedBy} fontSize="2.1mm" bold align="center" />
            <PrintText text={values.issuedBy} fontSize="2.15mm" mono align="center" />
          </div>
        </div>

        {/* 4. BLANK SPACER BAND */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_SPACER}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_SPACER}mm`,
            borderBottom: line,
            boxSizing: 'border-box',
          }}
        />

        {/* 5A. TABLE HEADER BAND (Left 121.37mm + Right 58.43mm) */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_TBL_HDR}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_TBL_HDR}mm`,
            display: 'flex',
            borderBottom: line,
            boxSizing: 'border-box',
          }}
        >
          {/* Left 6 Operation headers */}
          <div style={{ display: 'flex', width: `${P.LEFT_W}mm`, height: `${P.H_TBL_HDR}mm` }}>
            {opHeaders.map((text, idx) => (
              <div
                key={idx}
                style={{
                  width: `${opCols[idx]}mm`,
                  height: `${P.H_TBL_HDR}mm`,
                  borderLeft: idx > 0 ? line : undefined,
                  padding: '0.8mm 0.5mm 0.2mm 0.5mm',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                }}
              >
                <span
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: '2.05mm',
                    lineHeight: '1.08',
                    fontWeight: 700,
                    color: '#000000',
                  }}
                >
                  {text}
                </span>
              </div>
            ))}
          </div>

          {/* Right Final Inspection Header (2 equal rows = 3.9mm each) */}
          <div
            style={{
              width: `${P.RIGHT_W}mm`,
              height: `${P.H_TBL_HDR}mm`,
              borderLeft: line,
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                height: `${P.H_TBL_HDR / 2}mm`,
                borderBottom: line,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={labels.finalInspectionTitle} fontSize="2mm" bold align="center" />
            </div>
            <InlineCell
              isPrint
              label={labels.inspectionNo}
              value={values.inspectionNo}
              valueKey="inspectionNo"
              width={`${P.RIGHT_W}mm`}
              height={`${P.H_TBL_HDR / 2}mm`}
              padPrint="0mm 1.1mm"
              labelSizePrint="1.95mm"
              valSizePrint="2.05mm"
              labelBold={false}
            />
          </div>
        </div>

        {/* 5B. MAIN TABLE BODY (exact row heights in mm — left & right match row-for-row!) */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_BODY}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_BODY}mm`,
            display: 'flex',
            boxSizing: 'border-box',
          }}
        >
          {/* Left 121.37mm: Operation rows */}
          <div
            style={{
              width: `${P.LEFT_W}mm`,
              height: `${P.H_BODY}mm`,
              boxSizing: 'border-box',
            }}
          >
            {rows.map((row, idx) => {
              const opLabel = format.operations[idx]?.name ?? row.operationName;
              const isLastRow = idx === rows.length - 1;
              const cellVals = [
                row.date,
                row.machineNo,
                row.operationSequenceNo,
                row.operatorCode,
                row.totalQuantity,
              ];
              return (
                <div
                  key={row.rowId}
                  style={{
                    display: 'flex',
                    width: `${P.LEFT_W}mm`,
                    height: `${rowHMm}mm`,
                    borderBottom: isLastRow ? undefined : line,
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      width: `${opCols[0]}mm`,
                      height: `${rowHMm}mm`,
                      padding: '0mm 1mm',
                      display: 'flex',
                      alignItems: 'center',
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                    }}
                  >
                    <PrintText text={opLabel} fontSize={opFontMm} />
                  </div>
                  {cellVals.map((val, cIdx) => (
                    <div
                      key={cIdx}
                      style={{
                        width: `${opCols[cIdx + 1]}mm`,
                        height: `${rowHMm}mm`,
                        borderLeft: line,
                        padding: '0mm 0.6mm',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        boxSizing: 'border-box',
                      }}
                    >
                      <PrintText
                        text={val}
                        fontSize={opFontMm}
                        mono
                        align="center"
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Right 58.43mm: Final Inspection aligned row-for-row */}
          <div
            style={{
              width: `${P.RIGHT_W}mm`,
              height: `${P.H_BODY}mm`,
              borderLeft: line,
              boxSizing: 'border-box',
            }}
          >
            {fiSimpleRows.map((item) => (
              <div
                key={item.key}
                style={{
                  width: `${P.RIGHT_W}mm`,
                  height: `${rowHMm}mm`,
                  borderBottom: line,
                  boxSizing: 'border-box',
                }}
              >
                <InlineCell
                  isPrint
                  label={item.label}
                  value={values[item.key]}
                  valueKey={item.key}
                  width={`${P.RIGHT_W}mm`}
                  height={`${rowHMm}mm`}
                  padPrint="0mm 1.1mm"
                  labelSizePrint="1.95mm"
                  valSizePrint="2.05mm"
                  labelBold={false}
                />
              </div>
            ))}

            {/* 1 blank separator strip */}
            <div
              style={{
                width: `${P.RIGHT_W}mm`,
                height: `${rowHMm}mm`,
                borderBottom: line,
                boxSizing: 'border-box',
              }}
            />

            {/* Rework/Rejection Detail header */}
            <div
              style={{
                width: `${P.RIGHT_W}mm`,
                height: `${rowHMm}mm`,
                borderBottom: line,
                padding: '0mm 1.1mm',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={labels.reworkRejectionDetail} fontSize="1.95mm" />
            </div>

            {/* Tall open Rework/Rejection Detail text box */}
            <div
              style={{
                width: `${P.RIGHT_W}mm`,
                height: `${detailBoxHMm}mm`,
                borderBottom: line,
                padding: '0.8mm 1.1mm',
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <PrintText
                text={values.reworkRejectionDetail}
                fontSize="2.05mm"
                mono
                nowrap={false}
              />
            </div>

            {/* Status After Rework label */}
            <div
              style={{
                width: `${P.RIGHT_W}mm`,
                height: `${rowHMm}mm`,
                borderBottom: line,
                padding: '0mm 1.1mm',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={labels.statusAfterRework} fontSize="1.95mm" />
            </div>

            {/* Status After Rework value */}
            <div
              style={{
                width: `${P.RIGHT_W}mm`,
                height: `${rowHMm}mm`,
                padding: '0mm 1.1mm',
                display: 'flex',
                alignItems: 'center',
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={values.statusAfterRework} fontSize="2.05mm" mono />
            </div>
          </div>
        </div>

        {/* 6A. BOTTOM SIGNATURE LABEL STRIP */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_SIGN_LBL}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_SIGN_LBL}mm`,
            display: 'flex',
            borderTop: line,
            borderBottom: line,
            boxSizing: 'border-box',
          }}
        >
          {sgItems.map((item, idx) => (
            <div
              key={item.key}
              style={{
                width: `${sgCols[idx]}mm`,
                height: `${P.H_SIGN_LBL}mm`,
                borderLeft: idx > 0 ? line : undefined,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0mm 0.6mm',
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <PrintText text={item.label} fontSize="2.1mm" bold align="center" />
            </div>
          ))}
        </div>

        {/* 6B. BOTTOM SIGNATURE VALUE STRIP */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: `${Y_SIGN_VAL}mm`,
            width: `${P.INNER_W}mm`,
            height: `${P.H_SIGN_VAL}mm`,
            display: 'flex',
            boxSizing: 'border-box',
          }}
        >
          {sgItems.map((item, idx) => (
            <div
              key={item.key}
              style={{
                width: `${sgCols[idx]}mm`,
                height: `${P.H_SIGN_VAL}mm`,
                borderLeft: idx > 0 ? line : undefined,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0mm 0.8mm',
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <PrintText
                text={values[item.key]}
                fontSize="2.15mm"
                mono
                align="center"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // INTERACTIVE SCREEN RENDER (Responsive editable inputs + barcode scanners)
  // =========================================================================
  const line = '1px solid #000000';
  const heavy = '1.6px solid #000000';
  const lblCls = 'text-[10.5px] sm:text-[11px] leading-tight';
  const valCls = 'text-[12px] sm:text-[12.5px] leading-tight';
  const padCls = 'px-2 py-1';
  const opHdrCls = 'text-[9.5px] sm:text-[10.5px] leading-tight font-bold text-black';
  const opRowCls = 'text-[11px] sm:text-[12px] leading-tight';
  const fiLblCls = 'text-[10px] sm:text-[10.5px] leading-tight text-black';
  const fiValCls = 'text-[11px] sm:text-[12px] leading-tight font-mono text-black tabular-nums';
  const rowH = '27px';
  const detailBoxRows = Math.max(1, N - 10);
  const detailBoxH = `${detailBoxRows * 27}px`;

  return (
    <div
      className="jobcard-sheet"
      style={{
        width: '100%',
        border: heavy,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#ffffff',
        fontFamily: FONT_SANS,
        color: '#000000',
      }}
    >
      {/* 1. HEADER BAND */}
      <div
        style={{
          borderBottom: line,
          position: 'relative',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
        className="px-3 pt-6 sm:pt-3 pb-2"
      >
        <div
          style={{ position: 'absolute', top: '4px', right: '10px' }}
          className="font-normal text-black whitespace-nowrap text-[10px] sm:text-[12px] leading-none"
        >
          {formatLine}
        </div>

        <div className="flex items-center gap-1.5 min-w-0 max-w-[44%]">
          {companyProfile.logoDataUrl && (
            <img
              src={companyProfile.logoDataUrl}
              alt={displayCompanyName}
              className="h-7 sm:h-8 w-auto max-w-[56px] object-contain shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="font-bold text-black truncate text-[12.5px] sm:text-[15.5px] leading-tight">
              {displayCompanyName}
            </div>
            {contactLine && (
              <div className="text-black/80 truncate text-[9px] leading-tight">
                {contactLine}
              </div>
            )}
          </div>
        </div>

        <div
          style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: '6px' }}
          className="font-bold text-black whitespace-nowrap text-[16px] sm:text-[21px] leading-none"
        >
          {labels.documentTitle}
        </div>

        <div className="w-4 shrink-0" />
      </div>

      {/* 2. TOP 3 ROWS */}
      <div style={{ flexShrink: 0 }}>
        {[
          [
            ['jobCardNo', labels.jobCardNo],
            ['drawingNo', labels.drawingNo],
            ['oaNo', labels.oaNo],
          ],
          [
            ['jobCardDt', labels.jobCardDt],
            ['planDate', labels.planDate],
            ['oaDt', labels.oaDt],
          ],
          [
            ['totalQuantity', labels.totalQuantity],
            ['qtyReqdPlanning', labels.qtyReqdPlanning],
            ['qtyIssuedStore', labels.qtyIssuedStore],
          ],
        ].map((triplet, rIdx) => (
          <div
            key={rIdx}
            style={{
              display: 'grid',
              gridTemplateColumns: '36.5% 31% 32.5%',
              borderBottom: line,
            }}
          >
            {(triplet as [keyof JobCardValues, string][]).map(([k, lbl], cIdx) => (
              <InlineCell
                key={k}
                label={lbl}
                value={values[k]}
                valueKey={k}
                isPrint={false}
                borderLeft={cIdx > 0 ? line : undefined}
                padClass={padCls}
                labelClass={lblCls}
                valClass={valCls}
                onChangeValue={onChangeValue}
              />
            ))}
          </div>
        ))}
      </div>

      {/* 3. MIDDLE BLOCK */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '67.5% 17.3% 15.2%',
          borderBottom: line,
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
      >
        <div className="flex flex-col justify-between min-w-0">
          <div style={{ display: 'grid', gridTemplateColumns: '50% 50%' }} className="pt-1">
            <InlineCell
              label={labels.itemCode}
              value={values.itemCode}
              valueKey="itemCode"
              isPrint={false}
              padClass={padCls}
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
            <InlineCell
              label={labels.drgNo}
              value={values.drgNo}
              valueKey="drgNo"
              isPrint={false}
              padClass={padCls}
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
          </div>

          <div
            className="flex flex-col flex-1 justify-start px-2 pt-2 pb-1.5 min-h-[42px] hover:bg-blue-50/40 cursor-text"
            onClick={(e) => {
              const ta = e.currentTarget.querySelector('textarea');
              if (ta && document.activeElement !== ta && e.target === e.currentTarget) ta.focus();
            }}
          >
            <span className={`font-bold text-black ${lblCls}`}>{labels.materialRequired}</span>
            <textarea
              rows={1}
              value={values.materialRequired}
              aria-label={labels.materialRequired}
              onChange={(e) => onChangeValue?.('materialRequired', e.target.value)}
              className={`font-mono text-black resize-none mt-0.5 ${valCls}`}
            />
          </div>
        </div>

        <div style={{ borderLeft: line }} className="flex flex-col justify-between min-w-0">
          <InlineCell
            label={labels.simNo}
            value={values.simNo}
            valueKey="simNo"
            isPrint={false}
            padClass="px-2 pt-1.5 pb-1"
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <div className="pb-3">
            <InlineCell
              label={labels.grirNo}
              value={values.grirNo}
              valueKey="grirNo"
              isPrint={false}
              padClass="px-2 py-1"
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
          </div>
        </div>

        <div
          style={{ borderLeft: line }}
          className="flex flex-col justify-between items-center text-center min-w-0 px-1.5 py-1.5 hover:bg-blue-50/40 cursor-text"
          onClick={(e) => {
            const inp = e.currentTarget.querySelector('input');
            if (inp && document.activeElement !== inp && e.target === e.currentTarget) inp.focus();
          }}
        >
          <span className={`font-bold text-black uppercase tracking-[0.02em] ${lblCls}`}>
            {labels.issuedBy}
          </span>
          <input
            type="text"
            value={values.issuedBy}
            aria-label={labels.issuedBy}
            onChange={(e) => onChangeValue?.('issuedBy', e.target.value)}
            className={`font-mono text-black text-center w-full mt-2 ${valCls}`}
          />
        </div>
      </div>

      {/* 4. SPACER BAND */}
      <div style={{ height: '8px', borderBottom: line, flexShrink: 0 }} />

      {/* 5. MAIN SIDE-BY-SIDE BODY */}
      <div
        style={{ display: 'grid', gridTemplateColumns: '67.5% 32.5%', flex: '1 1 auto', minWidth: 0 }}
        className="overflow-x-auto"
      >
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: '420px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '17.5% 10.7% 11.8% 30.4% 15.8% 13.8%',
              borderBottom: line,
              boxSizing: 'border-box',
            }}
            className="min-h-[42px]"
          >
            {[
              labels.colOperationSequence,
              labels.colDate,
              labels.colMachineNo,
              labels.colOperationSequenceNo,
              labels.colOperatorCode,
              labels.colTotalQuantity,
            ].map((text, idx) => (
              <div
                key={idx}
                style={{
                  borderLeft: idx > 0 ? line : undefined,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  textAlign: 'center',
                }}
                className="px-1 pt-2 pb-1"
              >
                <span className={opHdrCls}>{text}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {rows.map((row, idx) => {
              const opLabel = format.operations[idx]?.name ?? row.operationName;
              const isLastRow = idx === rows.length - 1;
              return (
                <div
                  key={row.rowId}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '17.5% 10.7% 11.8% 30.4% 15.8% 13.8%',
                    height: rowH,
                    borderBottom: isLastRow ? undefined : line,
                    boxSizing: 'border-box',
                  }}
                >
                  <div className="flex items-center min-w-0 px-1.5">
                    <span className={`font-normal text-black truncate ${opRowCls}`}>
                      {opLabel}
                    </span>
                  </div>

                  {(
                    [
                      ['date', row.date],
                      ['machineNo', row.machineNo],
                      ['operationSequenceNo', row.operationSequenceNo],
                      ['operatorCode', row.operatorCode],
                      ['totalQuantity', row.totalQuantity],
                    ] as [keyof Omit<OperationRowValues, 'rowId' | 'operationName'>, string][]
                  ).map(([field, val]) => {
                    const canScan =
                      Boolean(onScanOperation) &&
                      (field === 'machineNo' || field === 'operatorCode');
                    return (
                      <div
                        key={field}
                        style={{ borderLeft: line }}
                        className="flex items-center min-w-0 gap-0.5 px-1 hover:bg-blue-50/40 cursor-text"
                      >
                        <input
                          type="text"
                          value={val}
                          aria-label={`${opLabel} ${field}`}
                          onChange={(e) =>
                            onChangeOperation?.(row.rowId, field, e.target.value)
                          }
                          className={`font-mono text-black text-center flex-1 min-w-0 h-full tabular-nums ${opRowCls}`}
                        />
                        {canScan && (
                          <button
                            type="button"
                            onClick={() =>
                              onScanOperation?.(
                                row.rowId,
                                field as 'machineNo' | 'operatorCode',
                                opLabel
                              )
                            }
                            title={
                              field === 'machineNo'
                                ? `Scan Machine No (${opLabel})`
                                : `Scan Operator Code (${opLabel})`
                            }
                            aria-label={
                              field === 'machineNo'
                                ? `Scan Machine No for ${opLabel}`
                                : `Scan Operator Code for ${opLabel}`
                            }
                            className="no-print p-0.5 text-slate-400 hover:text-blue-700 shrink-0 transition-colors"
                          >
                            <ScanBarcode className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ borderLeft: line, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div
            style={{ display: 'flex', flexDirection: 'column', borderBottom: line, boxSizing: 'border-box' }}
            className="min-h-[42px]"
          >
            <div
              style={{
                flex: '1 1 50%',
                borderBottom: line,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span className={`font-bold text-black ${fiLblCls}`}>
                {labels.finalInspectionTitle}
              </span>
            </div>
            <div style={{ flex: '1 1 50%', display: 'flex', alignItems: 'center' }}>
              <InlineCell
                label={labels.inspectionNo}
                value={values.inspectionNo}
                valueKey="inspectionNo"
                isPrint={false}
                padClass="px-1.5 w-full"
                labelClass={`${fiLblCls} font-normal`}
                valClass={fiValCls}
                onChangeValue={onChangeValue}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {fiSimpleRows.map((item) => (
              <div
                key={item.key}
                style={{ height: rowH, borderBottom: line, display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}
              >
                <InlineCell
                  label={item.label}
                  value={values[item.key]}
                  valueKey={item.key}
                  isPrint={false}
                  padClass="px-1.5 w-full"
                  labelClass={`${fiLblCls} font-normal`}
                  valClass={fiValCls}
                  onChangeValue={onChangeValue}
                />
              </div>
            ))}
            <div style={{ height: rowH, borderBottom: line, boxSizing: 'border-box' }} />
            <div
              style={{ height: rowH, borderBottom: line, display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}
              className="px-1.5"
            >
              <span className={fiLblCls}>{labels.reworkRejectionDetail}</span>
            </div>
            <div
              style={{ height: detailBoxH, borderBottom: line, boxSizing: 'border-box' }}
              className="p-1.5 hover:bg-blue-50/40 cursor-text flex"
              onClick={(e) => {
                const ta = e.currentTarget.querySelector('textarea');
                if (ta && document.activeElement !== ta && e.target === e.currentTarget) ta.focus();
              }}
            >
              <textarea
                value={values.reworkRejectionDetail}
                aria-label={labels.reworkRejectionDetail}
                onChange={(e) => onChangeValue?.('reworkRejectionDetail', e.target.value)}
                className={`w-full h-full resize-none ${fiValCls}`}
              />
            </div>
            <div
              style={{ height: rowH, borderBottom: line, display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}
              className="px-1.5"
            >
              <span className={fiLblCls}>{labels.statusAfterRework}</span>
            </div>
            <div
              style={{ height: rowH, display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}
              className="px-1.5 hover:bg-blue-50/40 cursor-text"
            >
              <input
                type="text"
                value={values.statusAfterRework}
                aria-label={labels.statusAfterRework}
                onChange={(e) => onChangeValue?.('statusAfterRework', e.target.value)}
                className={`w-full h-full ${fiValCls}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6. BOTTOM SIGNATURE ROW */}
      <div style={{ borderTop: line, flexShrink: 0 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '23.5% 11% 33% 22.7% 9.8%',
            borderBottom: line,
            boxSizing: 'border-box',
          }}
          className="min-h-[26px]"
        >
          {[
            labels.jobCompletedOn,
            labels.completedQty,
            labels.productionSign,
            labels.qaInspectorSign,
            labels.signQty,
          ].map((lbl, idx) => (
            <div
              key={idx}
              style={{
                borderLeft: idx > 0 ? line : undefined,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
              }}
              className="px-1 py-1"
            >
              <span className={`font-bold text-black truncate ${lblCls}`}>{lbl}</span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '23.5% 11% 33% 22.7% 9.8%',
            height: '34px',
            boxSizing: 'border-box',
          }}
        >
          {(
            [
              ['jobCompletedOn', labels.jobCompletedOn],
              ['completedQty', labels.completedQty],
              ['productionSign', labels.productionSign],
              ['qaInspectorSign', labels.qaInspectorSign],
              ['signQty', labels.signQty],
            ] as [keyof JobCardValues, string][]
          ).map(([key, lbl], idx) => (
            <div
              key={key}
              style={{
                borderLeft: idx > 0 ? line : undefined,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              className="px-1.5 hover:bg-blue-50/40 cursor-text"
            >
              <input
                type="text"
                value={values[key]}
                aria-label={lbl}
                onChange={(e) => onChangeValue?.(key, e.target.value)}
                className={`font-mono text-black text-center w-full h-full tabular-nums ${valCls}`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
