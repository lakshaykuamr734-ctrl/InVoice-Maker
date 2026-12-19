import { jsPDF } from 'jspdf';
import type { Invoice, InvoiceStatus } from '../types';
import { formatMoney } from './currency';

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return 'WEBP';
  }
  return 'PNG';
}

interface StatusStyle {
  label: string;
  subtext: string;
  fill: [number, number, number];
  border: [number, number, number];
  text: [number, number, number];
}

const PDF_STATUS_STYLES: Record<InvoiceStatus, StatusStyle> = {
  Paid: {
    label: 'PAID',
    subtext: 'Payment Received in Full',
    fill: [236, 253, 245],
    border: [5, 150, 105],
    text: [6, 95, 70],
  },
  Sent: {
    label: 'SENT',
    subtext: 'Awaiting Payment',
    fill: [255, 251, 235],
    border: [217, 119, 6],
    text: [146, 64, 14],
  },
  Overdue: {
    label: 'OVERDUE',
    subtext: 'Payment Overdue',
    fill: [254, 242, 242],
    border: [220, 38, 38],
    text: [153, 27, 27],
  },
  Draft: {
    label: 'DRAFT',
    subtext: 'Not Issued',
    fill: [241, 245, 249],
    border: [148, 163, 184],
    text: [51, 65, 85],
  },
};

export interface PdfExportOptions {
  autoPrint?: boolean;
}

export function exportInvoicePdf(
  invoice: Invoice,
  logoDataUrl?: string,
  options: PdfExportOptions = {}
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  // Top accent bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 3, 'F');

  let y = 14;

  // Header left: Logo + Company
  let textStartX = margin;
  if (logoDataUrl && logoDataUrl.startsWith('data:image/')) {
    try {
      doc.addImage(logoDataUrl, getImageFormat(logoDataUrl), margin, y, 16, 16, undefined, 'FAST');
      textStartX = margin + 20;
    } catch {
      textStartX = margin;
    }
  } else {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, y, 14, 14, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const initials = (invoice.billedByName || 'LV')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    doc.text(initials || 'LV', margin + 7, y + 8.5, { align: 'center' });
    textStartX = margin + 18;
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(invoice.billedByName || 'Lakshay Visuals', textStartX, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const headerDetails: string[] = [];
  if (invoice.billedByAddress) headerDetails.push(invoice.billedByAddress);
  const contactLine = [invoice.billedByEmail, invoice.billedByPhone].filter(Boolean).join('  |  ');
  if (contactLine) headerDetails.push(contactLine);
  if (invoice.billedByGst) headerDetails.push(`GSTIN: ${invoice.billedByGst}`);

  let leftBottomY = y + 10;
  for (const line of headerDetails) {
    const wrapped = doc.splitTextToSize(line, 92) as string[];
    doc.text(wrapped, textStartX, leftBottomY);
    leftBottomY += wrapped.length * 4;
  }

  // Header right: INVOICE title, Number & Status Stamp Badge
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text(invoice.billedByGst ? 'TAX INVOICE' : 'INVOICE', pageWidth - margin, y + 5.5, {
    align: 'right',
  });

  doc.setTextColor(29, 78, 216);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(invoice.invoiceNumber || 'DRAFT', pageWidth - margin, y + 11.5, { align: 'right' });

  // Status Badge Stamp
  const st = PDF_STATUS_STYLES[invoice.status] || PDF_STATUS_STYLES.Draft;
  const badgeW = 26;
  const badgeH = 6.8;
  const badgeX = pageWidth - margin - badgeW;
  const badgeY = y + 14;
  doc.setFillColor(...st.fill);
  doc.setDrawColor(...st.border);
  doc.setLineWidth(0.5);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.2, 1.2, 'FD');
  doc.setTextColor(...st.text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(st.label, badgeX + badgeW / 2, badgeY + 4.6, { align: 'center' });

  let rightBottomY = badgeY + badgeH + 3.5;
  if (invoice.status === 'Paid') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(5, 150, 105);
    doc.text('Payment Received in Full', pageWidth - margin, rightBottomY, { align: 'right' });
    rightBottomY += 4.2;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Issue Date: ${invoice.issueDate}`, pageWidth - margin, rightBottomY, {
    align: 'right',
  });
  doc.text(`Due Date: ${invoice.dueDate}`, pageWidth - margin, rightBottomY + 4.3, {
    align: 'right',
  });

  y = Math.max(leftBottomY, rightBottomY + 7) + 4;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Billed By & Billed To two-column cards
  const colGap = 6;
  const colWidth = (contentWidth - colGap) / 2;

  const measurePartyHeight = (
    name: string,
    address: string,
    email: string,
    phone: string,
    gst: string
  ): number => {
    let h = 10;
    const nameLines = doc.splitTextToSize(name || '-', colWidth - 6) as string[];
    h += nameLines.length * 4.5;
    if (address) h += (doc.splitTextToSize(address, colWidth - 6) as string[]).length * 3.8;
    if (email) h += 4;
    if (phone) h += 4;
    if (gst) h += 4;
    return h + 4;
  };

  const boxH = Math.max(
    measurePartyHeight(
      invoice.billedByName,
      invoice.billedByAddress,
      invoice.billedByEmail,
      invoice.billedByPhone,
      invoice.billedByGst
    ),
    measurePartyHeight(
      invoice.billedToName,
      invoice.billedToAddress,
      invoice.billedToEmail,
      invoice.billedToPhone,
      invoice.billedToGst
    )
  );

  // Draw party boxes
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, colWidth, boxH, 1.5, 1.5, 'FD');
  doc.roundedRect(margin + colWidth + colGap, y, colWidth, boxH, 1.5, 1.5, 'FD');

  const drawPartyBox = (
    title: string,
    x: number,
    startY: number,
    name: string,
    address: string,
    email: string,
    phone: string,
    gst: string
  ) => {
    let py = startY + 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(title, x + 3, py);
    py += 4.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const nameLines = doc.splitTextToSize(name || '-', colWidth - 6) as string[];
    doc.text(nameLines, x + 3, py);
    py += nameLines.length * 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    if (address) {
      const addrLines = doc.splitTextToSize(address, colWidth - 6) as string[];
      doc.text(addrLines, x + 3, py);
      py += addrLines.length * 3.8;
    }
    if (email) {
      doc.text(email, x + 3, py);
      py += 4;
    }
    if (phone) {
      doc.text(phone, x + 3, py);
      py += 4;
    }
    if (gst) {
      doc.text(`GSTIN: ${gst}`, x + 3, py);
    }
  };

  drawPartyBox(
    'BILLED BY',
    margin,
    y,
    invoice.billedByName,
    invoice.billedByAddress,
    invoice.billedByEmail,
    invoice.billedByPhone,
    invoice.billedByGst
  );
  drawPartyBox(
    'BILLED TO',
    margin + colWidth + colGap,
    y,
    invoice.billedToName,
    invoice.billedToAddress,
    invoice.billedToEmail,
    invoice.billedToPhone,
    invoice.billedToGst
  );

  y += boxH + 7;

  // Services Table
  const colIdxX = margin + 3;
  const colDescX = margin + 12;
  const colQtyX = margin + 114;
  const colRateX = margin + 144;
  const colAmtX = pageWidth - margin - 3;

  const drawTableHeader = (headerY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, headerY, contentWidth, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text('#', colIdxX, headerY + 5.3);
    doc.text('SERVICE DESCRIPTION', colDescX, headerY + 5.3);
    doc.text('QTY', colQtyX, headerY + 5.3, { align: 'right' });
    doc.text('RATE', colRateX, headerY + 5.3, { align: 'right' });
    doc.text('AMOUNT', colAmtX, headerY + 5.3, { align: 'right' });
  };

  drawTableHeader(y);
  y += 8;

  invoice.items.forEach((item, index) => {
    const descLines = doc.splitTextToSize(item.description || '-', 82) as string[];
    const rowHeight = Math.max(8, descLines.length * 4.2 + 3.5);

    if (y + rowHeight > pageHeight - 48) {
      doc.addPage();
      y = 18;
      drawTableHeader(y);
      y += 8;
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(String(index + 1), colIdxX, y + 5.2);

    doc.setTextColor(15, 23, 42);
    doc.text(descLines, colDescX, y + 5.2);
    doc.text(String(item.quantity), colQtyX, y + 5.2, { align: 'right' });
    doc.text(formatMoney(item.rate, invoice.currency, true), colRateX, y + 5.2, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(formatMoney(item.amount, invoice.currency, true), colAmtX, y + 5.2, { align: 'right' });

    y += rowHeight;
  });

  y += 7;
  if (y > pageHeight - 78) {
    doc.addPage();
    y = 20;
  }

  // Amount in words box (left) & Totals (right)
  const totalsStartY = y;
  const totalsBoxX = pageWidth - margin - 72;
  const totalsBoxW = 72;

  const wordLines = doc.splitTextToSize(invoice.amountInWords || '-', 94) as string[];
  const wordsBoxH = Math.max(16, 9 + wordLines.length * 4.5);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, totalsStartY, 100, wordsBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL AMOUNT IN WORDS', margin + 3.5, totalsStartY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(wordLines, margin + 3.5, totalsStartY + 10);

  // Payment Status line below words box
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Payment Status:', margin, totalsStartY + wordsBoxH + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...st.text);
  doc.text(`${st.label} (${st.subtext})`, margin + 24, totalsStartY + wordsBoxH + 5.5);

  // Totals right card
  const rowCount =
    2 + (invoice.discountPercent > 0 ? 1 : 0) + (invoice.taxPercent > 0 ? 1 : 0);
  const totalsBoxH = rowCount * 5.8 + 8;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(totalsBoxX, totalsStartY, totalsBoxW, totalsBoxH, 1.5, 1.5, 'FD');

  let ty = totalsStartY + 6;
  const tLabelX = totalsBoxX + 4;
  const tValX = totalsBoxX + totalsBoxW - 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', tLabelX, ty);
  doc.setTextColor(15, 23, 42);
  doc.text(formatMoney(invoice.subtotal, invoice.currency, true), tValX, ty, { align: 'right' });
  ty += 5.5;

  if (invoice.discountPercent > 0) {
    doc.setTextColor(71, 85, 105);
    doc.text(`Discount (${invoice.discountPercent}%)`, tLabelX, ty);
    doc.setTextColor(5, 150, 105);
    doc.text(`-${formatMoney(invoice.discountAmount, invoice.currency, true)}`, tValX, ty, {
      align: 'right',
    });
    ty += 5.5;
  }

  if (invoice.taxPercent > 0) {
    doc.setTextColor(71, 85, 105);
    doc.text(`Tax / GST (${invoice.taxPercent}%)`, tLabelX, ty);
    doc.setTextColor(15, 23, 42);
    doc.text(formatMoney(invoice.taxAmount, invoice.currency, true), tValX, ty, { align: 'right' });
    ty += 5.5;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(tLabelX, ty - 1.5, tValX, ty - 1.5);
  ty += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.status === 'Paid' ? 'Total Paid' : 'Total Due', tLabelX, ty);
  doc.text(formatMoney(invoice.grandTotal, invoice.currency, true), tValX, ty, { align: 'right' });

  y = Math.max(totalsStartY + wordsBoxH + 10, totalsStartY + totalsBoxH + 6);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Footer: Payment Details & Notes / Terms
  const footerColWidth = (contentWidth - 8) / 2;
  let payY = y;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text('PAYMENT DETAILS', margin, payY);
  payY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  const bankRows = [
    invoice.bankName ? `Bank: ${invoice.bankName}` : '',
    invoice.accountNumber ? `Account No: ${invoice.accountNumber}` : '',
    invoice.ifscCode ? `IFSC: ${invoice.ifscCode}` : '',
    invoice.upiId ? `UPI ID: ${invoice.upiId}` : '',
  ].filter(Boolean);

  if (bankRows.length === 0) {
    doc.text('Payment details not specified.', margin, payY);
  } else {
    for (const row of bankRows) {
      doc.text(row, margin, payY);
      payY += 4.3;
    }
  }

  let notesY = y;
  const notesX = margin + footerColWidth + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text('NOTES & TERMS', notesX, notesY);
  notesY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(51, 65, 85);
  if (invoice.notes) {
    const noteLines = doc.splitTextToSize(invoice.notes, footerColWidth) as string[];
    doc.text(noteLines, notesX, notesY);
    notesY += noteLines.length * 4 + 2;
  }
  if (invoice.terms) {
    const termLines = doc.splitTextToSize(invoice.terms, footerColWidth) as string[];
    doc.text(termLines, notesX, notesY);
    notesY += termLines.length * 4;
  }

  // Bottom Signatory Line
  const bottomY = Math.min(pageHeight - 14, Math.max(payY, notesY) + 12);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, bottomY - 4, pageWidth - margin, bottomY - 4);
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'This is a computer-generated invoice and does not require a physical signature.',
    margin,
    bottomY
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text(`For ${invoice.billedByName || 'Lakshay Visuals'}`, pageWidth - margin, bottomY, {
    align: 'right',
  });

  if (options.autoPrint) {
    doc.autoPrint();
  }

  const safeFilename = (invoice.invoiceNumber || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeFilename}.pdf`);
}
