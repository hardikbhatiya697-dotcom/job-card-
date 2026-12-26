import React from 'react';
import { ScanBarcode } from 'lucide-react';
import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  JobCardValues,
  OperationRowValues,
} from '../types/jobCard';
import { getJobCardQrPayload } from '../utils/qr';
import { CardQRCode } from './CardQRCode';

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
  onTapQr?: (card: JobCardRecord) => void;
}

interface InlineCellProps {
  label: string;
  value: string;
  valueKey: keyof JobCardValues;
  isPrint: boolean;
  borderLeft?: string;
  borderRight?: string;
  borderBottom?: string;
  padClass: string;
  labelClass: string;
  valClass: string;
  onChangeValue?: (key: keyof JobCardValues, value: string) => void;
}

const InlineCell: React.FC<InlineCellProps> = ({
  label,
  value,
  valueKey,
  isPrint,
  borderLeft,
  borderRight,
  borderBottom,
  padClass,
  labelClass,
  valClass,
  onChangeValue,
}) => {
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPrint) return;
    const inp = e.currentTarget.querySelector('input') as HTMLInputElement | null;
    if (inp && document.activeElement !== inp && e.target === e.currentTarget) {
      inp.focus();
    }
  };

  return (
    <div
      onClick={handleClick}
      style={{
        borderLeft,
        borderRight,
        borderBottom,
        display: 'flex',
        alignItems: 'center',
        gap: isPrint ? '1mm' : '4px',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
      className={`${padClass} ${isPrint ? '' : 'cursor-text hover:bg-blue-50/40'}`}
    >
      <span className={`font-bold text-black whitespace-nowrap shrink-0 ${labelClass}`}>
        {label}
      </span>
      {isPrint ? (
        <span className={`font-mono text-black truncate flex-1 min-w-0 tabular-nums ${valClass}`}>
          {value}
        </span>
      ) : (
        <input
          type="text"
          value={value}
          aria-label={label}
          onChange={(e) => onChangeValue?.(valueKey, e.target.value)}
          className={`font-mono text-black flex-1 min-w-0 tabular-nums ${valClass}`}
        />
      )}
    </div>
  );
};

/**
 * Exact HTML/CSS replica of master PDF:
 * Leak-Proof Engineering (1) Pvt. Ltd — Job Card (Format No.: P/PR/02,Rev.01)
 * Master vertical axis: 67.5% divides Left (Operation Sequence) and Right (Final Inspection).
 * Exact print dimensions: 180.7mm × 126mm.
 */
export const JobCardSheet: React.FC<JobCardSheetProps> = ({
  format,
  card,
  companyProfile,
  variant = 'screen',
  onChangeValue,
  onChangeOperation,
  onScanOperation,
  onTapQr,
}) => {
  const isPrint = variant === 'print';
  const qrPayload = getJobCardQrPayload(card);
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

  const line = isPrint ? '0.26mm solid #000000' : '1px solid #000000';
  const heavy = isPrint ? '0.45mm solid #000000' : '1.6px solid #000000';

  const outerStyle: React.CSSProperties = isPrint
    ? {
        width: '180.7mm',
        height: '126mm',
        border: heavy,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: '#000000',
      }
    : {
        width: '100%',
        border: heavy,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#ffffff',
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: '#000000',
      };

  const lblCls = isPrint
    ? 'text-[6.1pt] leading-[1.08]'
    : 'text-[10.5px] sm:text-[11px] leading-tight';
  const valCls = isPrint
    ? 'text-[6.3pt] leading-[1.08]'
    : 'text-[12px] sm:text-[12.5px] leading-tight';
  const padCls = isPrint ? 'px-[1.2mm] py-[0.25mm]' : 'px-2 py-1';
  const opHdrCls = isPrint
    ? 'text-[5.9pt] leading-[1.08] font-bold text-black'
    : 'text-[9.5px] sm:text-[10.5px] leading-tight font-bold text-black';
  const opRowCls = isPrint
    ? rows.length > 19
      ? 'text-[5.2pt] leading-[1.04]'
      : 'text-[5.9pt] leading-[1.05]'
    : 'text-[11px] sm:text-[12px] leading-tight';
  const fiLblCls = isPrint
    ? 'text-[5.65pt] leading-[1.05] text-black'
    : 'text-[10px] sm:text-[10.5px] leading-tight text-black';
  const fiValCls = isPrint
    ? 'text-[5.9pt] leading-[1.05] font-mono text-black tabular-nums'
    : 'text-[11px] sm:text-[12px] leading-tight font-mono text-black tabular-nums';

  // Exact mm vertical budget for 126.0mm card height (outer border top+bottom ≈ 0.9mm)
  const headerH = isPrint ? '10.6mm' : undefined;
  const infoRowH = isPrint ? '4.5mm' : undefined;
  const midBlockH = isPrint ? '13.4mm' : undefined;
  const spacerH = isPrint ? '2.4mm' : '8px';
  const tableHdrH = isPrint ? '7.8mm' : undefined;
  const bodyTotalH = isPrint ? '67.4mm' : undefined;
  const signLblH = isPrint ? '4.3mm' : undefined;
  const signValH = isPrint ? '5.7mm' : '34px';

  // Master Final Inspection vertical row alignment relative to operation rows
  const N = Math.max(rows.length, 1);
  // 6 inline rows: Inspection Date, Checked by, Total Qty, Accepted Qty, Rework Qty, Rejected Qty
  // 1 thin empty row (matches Tapping in master PDF)
  // 1 "Rework/Rejection Detail :" header row (matches Grinding #1)
  // Remaining (N - 10) rows = open textarea box (7 rows for default 17-row PDF)
  // 1 "Status After Rework" label row (matches welding)
  // 1 Status After Rework input row (matches Testing)
  const fiSimpleRows: { label: string; key: keyof JobCardValues }[] = [
    { label: labels.inspectionDate, key: 'inspectionDate' },
    { label: labels.checkedBy, key: 'checkedBy' },
    { label: labels.fiTotalQty, key: 'fiTotalQty' },
    { label: labels.acceptedQty, key: 'acceptedQty' },
    { label: labels.reworkQty, key: 'reworkQty' },
    { label: labels.rejectedQty, key: 'rejectedQty' },
  ];

  // Exact row unit height in print (mm) so left & right grid lines match pixel-for-pixel
  const rowH = isPrint ? `${67.4 / N}mm` : '27px';
  const detailBoxRows = Math.max(1, N - 10);
  const detailBoxH = isPrint ? `${(67.4 / N) * detailBoxRows}mm` : `${detailBoxRows * 27}px`;

  return (
    <div className="jobcard-sheet" style={outerStyle}>
      {/* 1. HEADER BAND */}
      <div
        style={{
          height: headerH,
          borderBottom: line,
          position: 'relative',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
        className={isPrint ? 'px-[1.8mm] pb-[1.1mm] pt-[1.2mm]' : 'px-3 pt-6 sm:pt-3 pb-2'}
      >
        {/* Top-Right Format No.: P/PR/02,Rev.01 (shifted cleanly left of QR code) */}
        <div
          style={{
            position: 'absolute',
            top: isPrint ? '1.1mm' : '5px',
            right: isPrint ? '11.4mm' : '52px',
          }}
          className={`font-normal text-black whitespace-nowrap ${
            isPrint ? 'text-[7.0pt] leading-none' : 'text-[10px] sm:text-[11.5px] leading-none'
          }`}
        >
          {formatLine}
        </div>

        {/* Unique Job Card QR Code inside header corner — zero overlap with any box */}
        <div
          style={{
            position: 'absolute',
            top: isPrint ? '0.6mm' : '4px',
            right: isPrint ? '0.9mm' : '6px',
          }}
        >
          <CardQRCode
            payload={qrPayload}
            sizeStyle={
              isPrint
                ? { width: '9.0mm', height: '9.0mm' }
                : { width: '36px', height: '36px' }
            }
            title="QR code dekhein / download karein"
            onClick={!isPrint && onTapQr ? () => onTapQr(card) : undefined}
          />
        </div>

        {/* Left: Company Name + optional uploaded logo */}
        <div className="flex items-center gap-1.5 min-w-0 max-w-[44%]">
          {companyProfile.logoDataUrl && (
            <img
              src={companyProfile.logoDataUrl}
              alt={displayCompanyName}
              className={
                isPrint
                  ? 'h-[6.2mm] w-auto max-w-[13mm] object-contain shrink-0'
                  : 'h-7 sm:h-8 w-auto max-w-[56px] object-contain shrink-0'
              }
            />
          )}
          <div className="min-w-0">
            <div
              className={`font-bold text-black truncate ${
                isPrint
                  ? 'text-[8.2pt] leading-[1.08]'
                  : 'text-[12.5px] sm:text-[15.5px] leading-tight'
              }`}
            >
              {displayCompanyName}
            </div>
            {contactLine && (
              <div
                className={`text-black/80 truncate ${
                  isPrint ? 'text-[4.4pt] leading-[1.05]' : 'text-[9px] leading-tight'
                }`}
              >
                {contactLine}
              </div>
            )}
          </div>
        </div>

        {/* Center: Job Card */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            transform: 'translateX(-50%)',
            bottom: isPrint ? '1.05mm' : '6px',
          }}
          className={`font-bold text-black whitespace-nowrap ${
            isPrint ? 'text-[11.2pt] leading-none' : 'text-[16px] sm:text-[21px] leading-none'
          }`}
        >
          {labels.documentTitle}
        </div>

        <div className="w-4 shrink-0" />
      </div>

      {/* 2. TOP 3 ROWS (36.5% | 31% | 32.5% — right vertical divider locks at 67.5%) */}
      <div style={{ flexShrink: 0 }}>
        {/* Row 1: Job Card No: | Drawing No | OA No: */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '36.5% 31% 32.5%',
            height: infoRowH,
            borderBottom: line,
          }}
        >
          <InlineCell
            label={labels.jobCardNo}
            value={values.jobCardNo}
            valueKey="jobCardNo"
            isPrint={isPrint}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.drawingNo}
            value={values.drawingNo}
            valueKey="drawingNo"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.oaNo}
            value={values.oaNo}
            valueKey="oaNo"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
        </div>

        {/* Row 2: Job Card Dt: | PlanDate: | OA Dt: */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '36.5% 31% 32.5%',
            height: infoRowH,
            borderBottom: line,
          }}
        >
          <InlineCell
            label={labels.jobCardDt}
            value={values.jobCardDt}
            valueKey="jobCardDt"
            isPrint={isPrint}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.planDate}
            value={values.planDate}
            valueKey="planDate"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.oaDt}
            value={values.oaDt}
            valueKey="oaDt"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
        </div>

        {/* Row 3: Total Quantity: | Qty. (Reqd. Planning): | Qty. (Issued. Store): */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '36.5% 31% 32.5%',
            height: infoRowH,
            borderBottom: line,
          }}
        >
          <InlineCell
            label={labels.totalQuantity}
            value={values.totalQuantity}
            valueKey="totalQuantity"
            isPrint={isPrint}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.qtyReqdPlanning}
            value={values.qtyReqdPlanning}
            valueKey="qtyReqdPlanning"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <InlineCell
            label={labels.qtyIssuedStore}
            value={values.qtyIssuedStore}
            valueKey="qtyIssuedStore"
            isPrint={isPrint}
            borderLeft={line}
            padClass={padCls}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
        </div>
      </div>

      {/* 3. ITEM CODE / DRG NO / MATERIAL REQUIRED | SIM NO. / GRIR NO. | ISSUED BY */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '67.5% 17.3% 15.2%',
          height: midBlockH,
          borderBottom: line,
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
      >
        {/* Left 67.5%: Item Code + Drg No on top, Material Required below (no internal borders matching PDF) */}
        <div className="flex flex-col justify-between min-w-0">
          <div
            style={{ display: 'grid', gridTemplateColumns: '50% 50%' }}
            className={isPrint ? 'pt-[0.4mm]' : 'pt-1'}
          >
            <InlineCell
              label={labels.itemCode}
              value={values.itemCode}
              valueKey="itemCode"
              isPrint={isPrint}
              padClass={padCls}
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
            <InlineCell
              label={labels.drgNo}
              value={values.drgNo}
              valueKey="drgNo"
              isPrint={isPrint}
              padClass={padCls}
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
          </div>

          <div
            className={`flex flex-col flex-1 justify-start ${
              isPrint ? 'px-[1.2mm] pt-[0.8mm] pb-[0.5mm]' : 'px-2 pt-2 pb-1.5 min-h-[42px]'
            } ${isPrint ? '' : 'hover:bg-blue-50/40 cursor-text'}`}
            onClick={(e) => {
              if (isPrint) return;
              const ta = e.currentTarget.querySelector('textarea');
              if (ta && document.activeElement !== ta && e.target === e.currentTarget) ta.focus();
            }}
          >
            <span className={`font-bold text-black ${lblCls}`}>{labels.materialRequired}</span>
            {isPrint ? (
              <div className={`font-mono text-black whitespace-pre-wrap break-words ${valCls}`}>
                {values.materialRequired}
              </div>
            ) : (
              <textarea
                rows={1}
                value={values.materialRequired}
                aria-label={labels.materialRequired}
                onChange={(e) => onChangeValue?.('materialRequired', e.target.value)}
                className={`font-mono text-black resize-none mt-0.5 ${valCls}`}
              />
            )}
          </div>
        </div>

        {/* Middle 17.3%: SIM No. & GRIR No. stacked cleanly (no horizontal line between them, matching PDF) */}
        <div
          style={{ borderLeft: line }}
          className="flex flex-col justify-between min-w-0"
        >
          <InlineCell
            label={labels.simNo}
            value={values.simNo}
            valueKey="simNo"
            isPrint={isPrint}
            padClass={isPrint ? 'px-[1.1mm] pt-[0.5mm] pb-[0.2mm]' : 'px-2 pt-1.5 pb-1'}
            labelClass={lblCls}
            valClass={valCls}
            onChangeValue={onChangeValue}
          />
          <div className={isPrint ? 'pb-[2.2mm]' : 'pb-3'}>
            <InlineCell
              label={labels.grirNo}
              value={values.grirNo}
              valueKey="grirNo"
              isPrint={isPrint}
              padClass={isPrint ? 'px-[1.1mm] py-[0.2mm]' : 'px-2 py-1'}
              labelClass={lblCls}
              valClass={valCls}
              onChangeValue={onChangeValue}
            />
          </div>
        </div>

        {/* Right 15.2%: ISSUED BY merged box */}
        <div
          style={{ borderLeft: line }}
          className={`flex flex-col justify-between items-center text-center min-w-0 ${
            isPrint ? 'px-[1mm] py-[0.7mm]' : 'px-1.5 py-1.5'
          } ${isPrint ? '' : 'hover:bg-blue-50/40 cursor-text'}`}
          onClick={(e) => {
            if (isPrint) return;
            const inp = e.currentTarget.querySelector('input');
            if (inp && document.activeElement !== inp && e.target === e.currentTarget) inp.focus();
          }}
        >
          <span className={`font-bold text-black uppercase tracking-[0.02em] ${lblCls}`}>
            {labels.issuedBy}
          </span>
          {isPrint ? (
            <div className={`font-mono text-black text-center truncate w-full ${valCls}`}>
              {values.issuedBy}
            </div>
          ) : (
            <input
              type="text"
              value={values.issuedBy}
              aria-label={labels.issuedBy}
              onChange={(e) => onChangeValue?.('issuedBy', e.target.value)}
              className={`font-mono text-black text-center w-full mt-2 ${valCls}`}
            />
          )}
        </div>
      </div>

      {/* 4. THIN BLANK SPACER BAND (matching PDF gap above Operation Sequence / Final Inspection) */}
      <div style={{ height: spacerH, borderBottom: line, flexShrink: 0 }} />

      {/* 5. MAIN SIDE-BY-SIDE BODY: 67.5% Operation Table | 32.5% Final Inspection */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '67.5% 32.5%',
          flex: isPrint ? '0 0 auto' : '1 1 auto',
          minWidth: 0,
        }}
        className={isPrint ? '' : 'overflow-x-auto'}
      >
        {/* LEFT 67.5%: OPERATION SEQUENCE TABLE */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: isPrint ? 0 : '420px',
          }}
        >
          {/* Header Row (tall 2-line headers matching PDF) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '17.5% 10.7% 11.8% 30.4% 15.8% 13.8%',
              height: tableHdrH,
              borderBottom: line,
              boxSizing: 'border-box',
            }}
            className={isPrint ? '' : 'min-h-[42px]'}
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
                className={isPrint ? 'px-[0.7mm] pt-[0.9mm]' : 'px-1 pt-2 pb-1'}
              >
                <span className={opHdrCls}>{text}</span>
              </div>
            ))}
          </div>

          {/* Operation Rows (17 exact PDF rows by default) */}
          <div style={{ height: bodyTotalH, display: 'flex', flexDirection: 'column' }}>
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
                  {/* Operation Name */}
                  <div
                    className={`flex items-center min-w-0 ${
                      isPrint ? 'px-[1.1mm]' : 'px-1.5'
                    }`}
                  >
                    <span className={`font-normal text-black truncate ${opRowCls}`}>
                      {opLabel}
                    </span>
                  </div>

                  {/* 5 Editable Columns */}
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
                      !isPrint &&
                      onScanOperation &&
                      (field === 'machineNo' || field === 'operatorCode');
                    return (
                      <div
                        key={field}
                        style={{ borderLeft: line }}
                        className={`flex items-center min-w-0 gap-0.5 ${
                          isPrint ? 'px-[0.6mm]' : 'px-1 hover:bg-blue-50/40 cursor-text'
                        }`}
                      >
                        {isPrint ? (
                          <span
                            className={`font-mono text-black text-center truncate w-full tabular-nums ${opRowCls}`}
                          >
                            {val}
                          </span>
                        ) : (
                          <>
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
                                  onScanOperation(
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
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT 32.5%: FINAL INSPECTION PANEL (row-aligned with left table!) */}
        <div
          style={{
            borderLeft: line,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
          }}
        >
          {/* Header band split into 2 equal sub-rows: "Final Inspection" + "Inspection No." */}
          <div
            style={{
              height: tableHdrH,
              display: 'flex',
              flexDirection: 'column',
              borderBottom: line,
              boxSizing: 'border-box',
            }}
            className={isPrint ? '' : 'min-h-[42px]'}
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
                isPrint={isPrint}
                padClass={isPrint ? 'px-[1.1mm] w-full' : 'px-1.5 w-full'}
                labelClass={`${fiLblCls} font-normal`}
                valClass={fiValCls}
                onChangeValue={onChangeValue}
              />
            </div>
          </div>

          {/* Body aligned row-for-row with Operation rows */}
          <div style={{ height: bodyTotalH, display: 'flex', flexDirection: 'column' }}>
            {/* 6 simple inline rows: Inspection Date .. Rejected Qty */}
            {fiSimpleRows.map((item) => (
              <div
                key={item.key}
                style={{
                  height: rowH,
                  borderBottom: line,
                  display: 'flex',
                  alignItems: 'center',
                  boxSizing: 'border-box',
                }}
              >
                <InlineCell
                  label={item.label}
                  value={values[item.key]}
                  valueKey={item.key}
                  isPrint={isPrint}
                  padClass={isPrint ? 'px-[1.1mm] w-full' : 'px-1.5 w-full'}
                  labelClass={`${fiLblCls} font-normal`}
                  valClass={fiValCls}
                  onChangeValue={onChangeValue}
                />
              </div>
            ))}

            {/* 1 blank separator strip (aligns with Tapping) */}
            <div style={{ height: rowH, borderBottom: line, boxSizing: 'border-box' }} />

            {/* Rework/Rejection Detail : header row (aligns with Grinding #1) */}
            <div
              style={{
                height: rowH,
                borderBottom: line,
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
              className={isPrint ? 'px-[1.1mm]' : 'px-1.5'}
            >
              <span className={fiLblCls}>{labels.reworkRejectionDetail}</span>
            </div>

            {/* Tall open Rework/Rejection Detail writing area (7 rows tall on default PDF) */}
            <div
              style={{
                height: detailBoxH,
                borderBottom: line,
                boxSizing: 'border-box',
              }}
              className={`${isPrint ? 'p-[1mm]' : 'p-1.5 hover:bg-blue-50/40 cursor-text'} flex`}
              onClick={(e) => {
                if (isPrint) return;
                const ta = e.currentTarget.querySelector('textarea');
                if (ta && document.activeElement !== ta && e.target === e.currentTarget) ta.focus();
              }}
            >
              {isPrint ? (
                <div
                  className={`whitespace-pre-wrap break-words w-full h-full overflow-hidden ${fiValCls}`}
                >
                  {values.reworkRejectionDetail}
                </div>
              ) : (
                <textarea
                  value={values.reworkRejectionDetail}
                  aria-label={labels.reworkRejectionDetail}
                  onChange={(e) => onChangeValue?.('reworkRejectionDetail', e.target.value)}
                  className={`w-full h-full resize-none ${fiValCls}`}
                />
              )}
            </div>

            {/* Status After Rework label row (aligns with welding) */}
            <div
              style={{
                height: rowH,
                borderBottom: line,
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
              className={isPrint ? 'px-[1.1mm]' : 'px-1.5'}
            >
              <span className={fiLblCls}>{labels.statusAfterRework}</span>
            </div>

            {/* Status After Rework value row (aligns with Testing) */}
            <div
              style={{
                height: rowH,
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
              className={isPrint ? 'px-[1.1mm]' : 'px-1.5 hover:bg-blue-50/40 cursor-text'}
            >
              {isPrint ? (
                <span className={`truncate w-full ${fiValCls}`}>
                  {values.statusAfterRework}
                </span>
              ) : (
                <input
                  type="text"
                  value={values.statusAfterRework}
                  aria-label={labels.statusAfterRework}
                  onChange={(e) => onChangeValue?.('statusAfterRework', e.target.value)}
                  className={`w-full h-full ${fiValCls}`}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 6. BOTTOM SIGNATURE ROW (23.5% | 11% | 33% | 22.7% | 9.8% — divider locks at 67.5%) */}
      <div style={{ borderTop: line, flexShrink: 0 }}>
        {/* Label Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '23.5% 11% 33% 22.7% 9.8%',
            height: signLblH,
            borderBottom: line,
            boxSizing: 'border-box',
          }}
          className={isPrint ? '' : 'min-h-[26px]'}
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
              className={isPrint ? 'px-[0.8mm]' : 'px-1 py-1'}
            >
              <span className={`font-bold text-black truncate ${lblCls}`}>{lbl}</span>
            </div>
          ))}
        </div>

        {/* Editable Value Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '23.5% 11% 33% 22.7% 9.8%',
            height: signValH,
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
              className={isPrint ? 'px-[1mm]' : 'px-1.5 hover:bg-blue-50/40 cursor-text'}
            >
              {isPrint ? (
                <span className={`font-mono text-black text-center truncate w-full tabular-nums ${valCls}`}>
                  {values[key]}
                </span>
              ) : (
                <input
                  type="text"
                  value={values[key]}
                  aria-label={lbl}
                  onChange={(e) => onChangeValue?.(key, e.target.value)}
                  className={`font-mono text-black text-center w-full h-full tabular-nums ${valCls}`}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
