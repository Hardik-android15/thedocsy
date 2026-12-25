import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calculateLineAmounts,
  formatCurrencyAscii,
  type FinancialBreakdown,
  type LineItem,
  type SupportedCurrency,
} from './calc';

export type BusinessDocumentType =
  | 'invoice-generator'
  | 'gst-invoice'
  | 'quotation-generator'
  | 'receipt-generator'
  | 'estimate-generator';

export interface BusinessDocumentPayload {
  docType: BusinessDocumentType;
  heading: string;
  docNumber: string;
  issueDate: string;
  secondaryDateLabel: string;
  secondaryDate: string;
  currency: SupportedCurrency;
  sellerName: string;
  sellerAddress: string;
  sellerEmail: string;
  sellerGstin?: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  clientGstin?: string;
  placeOfSupply?: string;
  isInterState: boolean;
  applyTax: boolean;
  items: LineItem[];
  breakdown: FinancialBreakdown;
  paymentDetails?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  amountReceived?: number;
  projectDescription?: string;
  projectScope?: string;
  terms?: string;
  notes?: string;
  disclaimer?: string;
}

const DARK_HEADER: [number, number, number] = [11, 13, 18];
const ACCENT_CYAN: [number, number, number] = [39, 215, 232];
const TEXT_DARK: [number, number, number] = [20, 24, 33];
const TEXT_MUTED: [number, number, number] = [100, 108, 124];
const BORDER_LIGHT: [number, number, number] = [220, 225, 235];
const SURFACE_LIGHT: [number, number, number] = [245, 247, 250];

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-');
}

function writeWrappedBlock(
  doc: jsPDF,
  title: string,
  content: string,
  x: number,
  y: number,
  maxWidth: number
): number {
  const cleaned = content.trim();
  if (!cleaned) return y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(title.toUpperCase(), x, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DARK);
  const lines = doc.splitTextToSize(cleaned, maxWidth) as string[];
  doc.text(lines, x, y + 4.5);
  return y + 4.5 + lines.length * 4.2 + 4;
}

function ensureSpace(doc: jsPDF, currentY: number, requiredHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + requiredHeight > pageHeight - 18) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

/**
 * Generates and downloads a print-ready A4 PDF purely in the browser.
 */
export function exportBusinessDocumentPdf(payload: BusinessDocumentPayload): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const isGst = payload.docType === 'gst-invoice';
  const isReceipt = payload.docType === 'receipt-generator';
  const isEstimate = payload.docType === 'estimate-generator';
  const fmt = (val: number) => formatCurrencyAscii(val, payload.currency);

  // Header band
  doc.setFillColor(...DARK_HEADER);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(245, 245, 247);
  doc.text(payload.heading.toUpperCase(), margin, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(180, 188, 204);
  doc.text(payload.sellerName || 'Business Document', margin, 25);

  // Document meta (right-aligned)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text(`# ${payload.docNumber || 'DRAFT'}`, pageWidth - margin, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 224, 232);
  doc.text(`Issue Date: ${payload.issueDate || '-'}`, pageWidth - margin, 21.5, {
    align: 'right',
  });
  doc.text(
    `${payload.secondaryDateLabel}: ${payload.secondaryDate || '-'}`,
    pageWidth - margin,
    27,
    { align: 'right' }
  );

  // Seller & Client info columns
  let cursorY = 44;
  const colWidth = contentWidth / 2 - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('FROM', margin, cursorY);
  doc.text(isReceipt ? 'PAYMENT RECEIVED FROM' : 'BILL TO', margin + colWidth + 8, cursorY);

  const buildPartyLines = (
    name: string,
    address: string,
    email: string,
    gstin?: string
  ): string[] => {
    const out: string[] = [];
    if (name.trim()) out.push(name.trim());
    if (address.trim()) out.push(...address.trim().split('\n'));
    if (email.trim()) out.push(email.trim());
    if (isGst && gstin?.trim()) out.push(`GSTIN: ${gstin.trim().toUpperCase()}`);
    return out;
  };

  const sellerLines = buildPartyLines(
    payload.sellerName,
    payload.sellerAddress,
    payload.sellerEmail,
    payload.sellerGstin
  );
  const clientLines = buildPartyLines(
    payload.clientName,
    payload.clientAddress,
    payload.clientEmail,
    payload.clientGstin
  );

  const renderLines = (lines: string[], x: number, startY: number): number => {
    let y = startY;
    lines.forEach((line, idx) => {
      doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
      doc.setFontSize(idx === 0 ? 10 : 8.8);
      doc.setTextColor(...(idx === 0 ? TEXT_DARK : TEXT_MUTED));
      const wrapped = doc.splitTextToSize(line, colWidth) as string[];
      doc.text(wrapped, x, y);
      y += wrapped.length * 4.2;
    });
    return y;
  };

  const sellerEndY = renderLines(sellerLines, margin, cursorY + 5);
  const clientEndY = renderLines(clientLines, margin + colWidth + 8, cursorY + 5);
  cursorY = Math.max(sellerEndY, clientEndY) + 4;

  // Optional GST Place of Supply strip
  if (isGst && payload.placeOfSupply?.trim()) {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin, cursorY, contentWidth, 9, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      `Place of Supply: ${payload.placeOfSupply.trim()}   |   Tax Regime: ${
        payload.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'
      }`,
      margin + 3,
      cursorY + 5.8
    );
    cursorY += 14;
  }

  // Receipt payment acknowledgment banner
  if (isReceipt) {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin, cursorY, contentWidth, 16, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_MUTED);
    doc.text('PAYMENT METHOD', margin + 4, cursorY + 5.5);
    doc.text('REFERENCE #', margin + contentWidth * 0.42, cursorY + 5.5);
    doc.text('AMOUNT RECEIVED', pageWidth - margin - 4, cursorY + 5.5, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(payload.paymentMethod || '-', margin + 4, cursorY + 11.5);
    doc.text(payload.referenceNumber || '-', margin + contentWidth * 0.42, cursorY + 11.5);
    doc.setTextColor(12, 125, 140);
    doc.text(
      fmt(payload.amountReceived ?? payload.breakdown.grandTotal),
      pageWidth - margin - 4,
      cursorY + 11.5,
      { align: 'right' }
    );
    cursorY += 22;
  }

  // Estimate project description / scope
  if (isEstimate && (payload.projectDescription?.trim() || payload.projectScope?.trim())) {
    if (payload.projectDescription?.trim()) {
      cursorY = writeWrappedBlock(
        doc,
        'Project Description',
        payload.projectDescription,
        margin,
        cursorY,
        contentWidth
      );
    }
    if (payload.projectScope?.trim()) {
      cursorY = writeWrappedBlock(
        doc,
        'Scope of Work',
        payload.projectScope,
        margin,
        cursorY,
        contentWidth
      );
    }
  }

  // Line-items table using jspdf-autotable
  const headColumns = isGst
    ? ['Description', 'HSN/SAC', 'Qty', 'Unit Price', 'Disc %', 'Tax %', 'Amount']
    : ['Description', 'Qty', 'Unit Price', 'Disc %', 'Tax %', 'Amount'];

  const bodyRows = payload.items.map((item) => {
    const line = calculateLineAmounts(item, payload.applyTax);
    const common = [
      String(item.quantity),
      fmt(item.unitPrice),
      `${item.discountPercentage ?? 0}%`,
      payload.applyTax ? `${item.taxRatePercentage ?? 0}%` : '0%',
      fmt(line.lineTotal),
    ];
    return isGst
      ? [item.description || '-', item.hsnCode || '-', ...common]
      : [item.description || '-', ...common];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [headColumns],
    body: bodyRows,
    theme: 'grid',
    headStyles: {
      fillColor: DARK_HEADER,
      textColor: [245, 245, 247],
      fontStyle: 'bold',
      fontSize: 8.3,
      cellPadding: 2.8,
    },
    bodyStyles: {
      textColor: TEXT_DARK,
      fontSize: 8.3,
      cellPadding: 2.6,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
    alternateRowStyles: {
      fillColor: [250, 251, 253],
    },
    columnStyles: isGst
      ? {
          0: { cellWidth: 'auto' },
          1: { cellWidth: 18, halign: 'center' },
          2: { cellWidth: 12, halign: 'right' },
          3: { cellWidth: 26, halign: 'right' },
          4: { cellWidth: 14, halign: 'right' },
          5: { cellWidth: 14, halign: 'right' },
          6: { cellWidth: 28, halign: 'right' },
        }
      : {
          0: { cellWidth: 'auto' },
          1: { cellWidth: 13, halign: 'right' },
          2: { cellWidth: 28, halign: 'right' },
          3: { cellWidth: 16, halign: 'right' },
          4: { cellWidth: 15, halign: 'right' },
          5: { cellWidth: 30, halign: 'right' },
        },
  });

  const finalTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
    ?.finalY;
  cursorY = (finalTableY ?? cursorY + 25) + 8;

  // Totals summary box (right-aligned)
  cursorY = ensureSpace(doc, cursorY, 44);
  const summaryWidth = 78;
  const summaryX = pageWidth - margin - summaryWidth;

  const summaryRows: Array<[string, string]> = [
    ['Subtotal', fmt(payload.breakdown.subtotal)],
  ];
  if (payload.breakdown.totalDiscount > 0) {
    summaryRows.push(['Discount', `- ${fmt(payload.breakdown.totalDiscount)}`]);
    summaryRows.push(['Taxable Amount', fmt(payload.breakdown.taxableAmount)]);
  }
  if (payload.applyTax) {
    if (payload.isInterState) {
      summaryRows.push(['IGST', fmt(payload.breakdown.igst)]);
    } else {
      summaryRows.push(['CGST', fmt(payload.breakdown.cgst)]);
      summaryRows.push(['SGST', fmt(payload.breakdown.sgst)]);
    }
  }

  let sy = cursorY;
  summaryRows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(label, summaryX + 2, sy);
    doc.setTextColor(...TEXT_DARK);
    doc.text(value, pageWidth - margin - 2, sy, { align: 'right' });
    sy += 5.5;
  });

  doc.setFillColor(...DARK_HEADER);
  doc.roundedRect(summaryX, sy - 1, summaryWidth, 9.5, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(245, 245, 247);
  doc.text('GRAND TOTAL', summaryX + 3, sy + 5.2);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text(fmt(payload.breakdown.grandTotal), pageWidth - margin - 3, sy + 5.2, {
    align: 'right',
  });

  // Left-side payment details / terms / notes
  let leftY = cursorY;
  const leftWidth = contentWidth - summaryWidth - 8;

  if (payload.paymentDetails?.trim()) {
    leftY = writeWrappedBlock(
      doc,
      'Payment Details',
      payload.paymentDetails,
      margin,
      leftY,
      leftWidth
    );
  }
  if (payload.terms?.trim()) {
    leftY = writeWrappedBlock(
      doc,
      'Terms & Conditions',
      payload.terms,
      margin,
      leftY,
      leftWidth
    );
  }
  if (payload.notes?.trim()) {
    leftY = writeWrappedBlock(doc, 'Notes', payload.notes, margin, leftY, leftWidth);
  }

  cursorY = Math.max(sy + 14, leftY + 4);

  // Compliance Disclaimer (required on GST Invoice)
  if (payload.disclaimer?.trim()) {
    cursorY = ensureSpace(doc, cursorY, 18);
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_LIGHT);
    const discLines = doc.splitTextToSize(payload.disclaimer.trim(), contentWidth - 8) as string[];
    const boxHeight = Math.max(10, discLines.length * 4 + 5);
    doc.roundedRect(margin, cursorY, contentWidth, boxHeight, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(discLines, margin + 4, cursorY + 5);
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_MUTED);
    doc.text('Generated locally on your device · TheDocsy by EarthInfo System', margin, pageHeight - 7.5);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }

  const filename = sanitizeFilename(`${payload.heading}-${payload.docNumber || 'document'}.pdf`);
  doc.save(filename);
  return filename;
}
