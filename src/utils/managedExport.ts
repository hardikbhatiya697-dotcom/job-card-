import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ManagedJobCard, PRODUCTION_STAGES } from '../types/jobCard';

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Exports Excel-compatible UTF-8 CSV with BOM so Excel opens cleanly */
export function exportManagedCardsCsv(cards: ManagedJobCard[], filename?: string): void {
  const headers = [
    'Job Card No',
    'Date',
    'Customer Name',
    'PO Number',
    'Order Number',
    'Drawing Number',
    'Material',
    'Quantity',
    'Status',
    'Job Description',
    'Remarks',
    ...PRODUCTION_STAGES.map((s) => s.label),
    'Owner',
    'Last Updated By',
    'Last Updated At',
  ];

  const rows = cards.map((c) => [
    c.jobCardNo,
    c.date,
    c.customerName,
    c.poNumber,
    c.orderNumber,
    c.drawingNumber,
    c.material,
    c.quantity,
    c.status,
    c.jobDescription,
    c.remarks,
    ...PRODUCTION_STAGES.map((s) => c.stages[s.key]?.status ?? 'Pending'),
    c.ownerName,
    c.updatedByName,
    c.updatedAt,
  ]);

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `leak-proof-job-cards-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Generates a clean industrial Navy & Orange PDF report via jsPDF + autoTable */
export function exportManagedCardsPdf(cards: ManagedJobCard[], subtitle = 'Job Card Summary Report'): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const total = cards.length;
  const pending = cards.filter((c) => c.status === 'Pending').length;
  const inProgress = cards.filter((c) => c.status === 'In Progress').length;
  const completed = cards.filter((c) => c.status === 'Completed').length;

  // Navy header band + Orange accent stripe
  doc.setFillColor(15, 36, 66);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setFillColor(234, 88, 12);
  doc.rect(0, 22, 297, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LEAK PROOF ENGINEERING — JOB CARD REPORT', 12, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${subtitle}  |  Generated: ${new Date().toLocaleString()}`, 12, 16.5);

  // KPI strip
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `Total: ${total}    |    Pending: ${pending}    |    In Progress: ${inProgress}    |    Completed: ${completed}`,
    12,
    30
  );

  autoTable(doc, {
    startY: 34,
    margin: { left: 10, right: 10 },
    head: [
      [
        'Job Card No',
        'Date',
        'Customer',
        'PO / Order',
        'Drawing No',
        'Material',
        'Qty',
        'Status',
        'Stages Done',
      ],
    ],
    body: cards.map((c) => {
      const done = PRODUCTION_STAGES.filter((s) => c.stages[s.key]?.status === 'Completed').length;
      return [
        c.jobCardNo,
        c.date || '-',
        c.customerName,
        `${c.poNumber || '-'} / ${c.orderNumber || '-'}`,
        c.drawingNumber || '-',
        c.material || '-',
        String(c.quantity ?? 0),
        c.status,
        `${done} / ${PRODUCTION_STAGES.length}`,
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 36, 66], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`leak-proof-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/** Generates a single printable Job Card PDF sheet ready for shop-floor printing */
export function exportSingleJobCardPdf(card: ManagedJobCard): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(15, 36, 66);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setFillColor(234, 88, 12);
  doc.rect(0, 24, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LEAK PROOF ENGINEERING', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Production Job Card: ${card.jobCardNo}`, 14, 18);
  doc.text(`Status: ${card.status}`, 196, 18, { align: 'right' });

  autoTable(doc, {
    startY: 32,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3 },
    body: [
      ['Customer Name', card.customerName || '-', 'Date', card.date || '-'],
      ['PO Number', card.poNumber || '-', 'Order Number', card.orderNumber || '-'],
      ['Drawing Number', card.drawingNumber || '-', 'Material', card.material || '-'],
      ['Quantity', String(card.quantity ?? 0), 'Created By', card.ownerName || '-'],
      ['Job Description', { content: card.jobDescription || '-', colSpan: 3 }],
      ['Remarks', { content: card.remarks || '-', colSpan: 3 }],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 34 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 34 },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100;

  doc.setTextColor(15, 36, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Production Stage Checklist', 14, finalY + 10);

  autoTable(doc, {
    startY: finalY + 14,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    head: [['#', 'Stage', 'Status', 'Operator', 'Updated', 'Notes']],
    body: PRODUCTION_STAGES.map((s) => {
      const st = card.stages[s.key];
      return [
        String(s.order),
        s.label,
        st?.status ?? 'Pending',
        st?.operator || '-',
        st?.updatedAt ? st.updatedAt.slice(0, 10) : '-',
        st?.notes || '-',
      ];
    }),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 36, 66], textColor: 255, fontStyle: 'bold' },
  });

  doc.save(`${card.jobCardNo}.pdf`);
}
