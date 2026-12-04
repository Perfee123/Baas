import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { ApprovalItemLine, CustomerJobItem } from '@/context/AppStateContext';
import { formatLkr } from '@/utils/validation';

export interface PdfLineItem {
  label: string;
  amountLkr: number;
  isDiscount?: boolean;
}

export interface InvoicePdfInput {
  kind?: 'invoice' | 'receipt';
  documentId: string;
  title: string;
  categoryName?: string;
  workerName?: string;
  workerRole?: string;
  customerName?: string;
  customerEmail?: string;
  address?: string;
  scheduledLabel?: string;
  paymentMethodLabel?: string;
  paymentStatusLabel?: string;
  lineItems: PdfLineItem[];
  totalLkr: number;
  notes?: string;
}

export interface PdfResult {
  uri?: string;
  downloaded?: boolean;
  error?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toPdfSafeAscii(raw: string): string {
  // Standard PDF Helvetica WinAnsiEncoding supports printable ASCII reliably.
  return raw
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const clean = toPdfSafeAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
      if (word.length > maxChars) {
        lines.push(current);
        current = word.slice(maxChars);
      }
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates an HTML template formatted for Baas Invoices and Payment Receipts.
 */
export function buildInvoicePdfHtml(input: InvoicePdfInput): string {
  const isReceipt = input.kind === 'receipt';
  const docHeading = isReceipt ? 'OFFICIAL PAYMENT RECEIPT' : 'OFFICIAL SERVICE INVOICE';
  const issueDate = new Date().toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const rowsHtml = input.lineItems
    .map((item) => {
      const amountDisplay = item.isDiscount
        ? `- ${formatLkr(Math.abs(item.amountLkr))}`
        : formatLkr(item.amountLkr);
      const amountStyle = item.isDiscount ? 'color: #059669;' : 'color: #0B1324;';
      return `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; color: #334155; font-size: 13px; word-break: break-word;">
            ${escapeHtml(item.label)}
          </td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600; font-size: 13px; white-space: nowrap; ${amountStyle}">
            ${escapeHtml(amountDisplay)}
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          * { box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            margin: 0;
            padding: 28px;
            color: #0B1324;
            background: #FFFFFF;
          }
          .header {
            background-color: #1E40AF;
            color: #FFFFFF;
            padding: 22px 24px;
            border-radius: 14px;
            width: 100%;
          }
          .headerTable {
            width: 100%;
            border-collapse: collapse;
            border: none;
          }
          .headerTable td {
            border: none;
            padding: 0;
            vertical-align: top;
          }
          .brand {
            font-size: 22px;
            font-weight: 800;
            letter-spacing: -0.4px;
            color: #FFFFFF;
          }
          .sub {
            font-size: 11px;
            opacity: 0.9;
            letter-spacing: 0.9px;
            margin-top: 4px;
            color: #DBEAFE;
          }
          .docBadge {
            text-align: right;
          }
          .docId {
            font-size: 15px;
            font-weight: 700;
            color: #FFFFFF;
          }
          .statusPill {
            display: inline-block;
            margin-top: 6px;
            padding: 4px 10px;
            border-radius: 999px;
            background: rgba(255,255,255,0.2);
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.5px;
            color: #FFFFFF;
          }
          .metaTable {
            margin-top: 18px;
            width: 100%;
            border-collapse: separate;
            border-spacing: 12px 10px;
            border-radius: 14px;
            border: 1px solid #E2E8F0;
            background: #F8FAFC;
          }
          .metaTable td {
            border: none;
            padding: 4px 6px;
            vertical-align: top;
            width: 50%;
          }
          .metaLabel {
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.6px;
            color: #64748B;
            text-transform: uppercase;
          }
          .metaVal {
            font-size: 13px;
            font-weight: 600;
            color: #0B1324;
            margin-top: 2px;
            word-break: break-word;
          }
          .sectionTitle {
            margin-top: 22px;
            margin-bottom: 8px;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.7px;
            color: #475569;
            text-transform: uppercase;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            border: 1px solid #E2E8F0;
            border-radius: 12px;
            overflow: hidden;
          }
          th {
            background: #EFF6FF;
            color: #1E40AF;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 10px 12px;
            text-align: left;
          }
          th:last-child { text-align: right; }
          .totalBar {
            margin-top: 14px;
            padding: 14px 16px;
            border-radius: 12px;
            background: #EFF6FF;
            border: 1px solid #BFDBFE;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .totalLabel {
            font-size: 14px;
            font-weight: 700;
            color: #0B1324;
          }
          .totalAmount {
            font-size: 20px;
            font-weight: 800;
            color: #1E40AF;
          }
          .notes {
            margin-top: 16px;
            padding: 12px 14px;
            border-radius: 10px;
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            font-size: 12px;
            color: #475569;
            line-height: 1.5;
          }
          .footer {
            margin-top: 26px;
            padding-top: 14px;
            border-top: 1px solid #E2E8F0;
            font-size: 11px;
            color: #64748B;
            text-align: center;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <table class="headerTable">
            <tr>
              <td>
                <div class="brand">BAAS (බාස්)</div>
                <div class="sub">${escapeHtml(docHeading)}</div>
              </td>
              <td class="docBadge">
                <div class="docId">${escapeHtml(input.documentId)}</div>
                ${
                  input.paymentStatusLabel
                    ? `<div class="statusPill">${escapeHtml(input.paymentStatusLabel)}</div>`
                    : ''
                }
              </td>
            </tr>
          </table>
        </div>

        <table class="metaTable">
          <tr>
            <td>
              <div class="metaLabel">Service</div>
              <div class="metaVal">${escapeHtml(input.title)}</div>
            </td>
            <td>
              <div class="metaLabel">Issued Date</div>
              <div class="metaVal">${escapeHtml(input.scheduledLabel || issueDate)}</div>
            </td>
          </tr>
          ${
            input.workerName || input.paymentMethodLabel
              ? `<tr>
                  <td>${
                    input.workerName
                      ? `<div class="metaLabel">Professional</div>
                         <div class="metaVal">${escapeHtml(input.workerName)}${
                           input.workerRole ? ` (${escapeHtml(input.workerRole)})` : ''
                         }</div>`
                      : ''
                  }</td>
                  <td>${
                    input.paymentMethodLabel
                      ? `<div class="metaLabel">Payment Method</div>
                         <div class="metaVal">${escapeHtml(input.paymentMethodLabel)}</div>`
                      : ''
                  }</td>
                </tr>`
              : ''
          }
          ${
            input.address
              ? `<tr>
                  <td colspan="2">
                    <div class="metaLabel">Service Address</div>
                    <div class="metaVal">${escapeHtml(input.address)}</div>
                  </td>
                </tr>`
              : ''
          }
          ${
            input.customerName || input.customerEmail
              ? `<tr>
                  <td colspan="2">
                    <div class="metaLabel">Customer</div>
                    <div class="metaVal">${escapeHtml(
                      [input.customerName, input.customerEmail].filter(Boolean).join(' • ')
                    )}</div>
                  </td>
                </tr>`
              : ''
          }
        </table>

        <div class="sectionTitle">Itemized Breakdown</div>
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Amount (LKR)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="totalBar">
          <div class="totalLabel">${isReceipt ? 'Total Settled' : 'Total Amount'}</div>
          <div class="totalAmount">${escapeHtml(formatLkr(input.totalLkr))}</div>
        </div>

        ${input.notes ? `<div class="notes">${escapeHtml(input.notes)}</div>` : ''}

        <div class="footer">
          Thank you for using Baas • Trusted pros across Sri Lanka • Generated ${escapeHtml(issueDate)}
        </div>
      </body>
    </html>
  `;
}

/**
 * Pure valid PDF 1.4 binary builder used for direct .pdf downloads on Web.
 */
export function buildRawPdfBytes(input: InvoicePdfInput): Uint8Array {
  const isReceipt = input.kind === 'receipt';
  const heading = isReceipt ? 'OFFICIAL PAYMENT RECEIPT' : 'OFFICIAL SERVICE INVOICE';
  const commands: string[] = [];

  // Cobalt header rectangle
  commands.push('0.118 0.251 0.686 rg');
  commands.push('44 714 524 62 re f');

  // Header text
  commands.push('BT /F2 18 Tf 1 1 1 rg 58 750 Td (BAAS) Tj ET');
  commands.push(`BT /F1 9 Tf 0.88 0.93 1 rg 58 730 Td (${toPdfSafeAscii(heading)}) Tj ET`);
  commands.push(
    `BT /F2 12 Tf 1 1 1 rg 410 750 Td (${toPdfSafeAscii(input.documentId)}) Tj ET`
  );
  if (input.paymentStatusLabel) {
    commands.push(
      `BT /F1 9 Tf 0.88 0.93 1 rg 410 732 Td (${toPdfSafeAscii(input.paymentStatusLabel)}) Tj ET`
    );
  }

  let y = 688;
  const drawMeta = (label: string, val?: string) => {
    if (!val) return;
    const wrapped = wrapTextLines(val, 68);
    commands.push(`BT /F2 9 Tf 0.39 0.45 0.55 rg 48 ${y} Td (${toPdfSafeAscii(label)}) Tj ET`);
    y -= 13;
    for (const line of wrapped) {
      if (y < 140) break;
      commands.push(`BT /F1 11 Tf 0.04 0.07 0.14 rg 48 ${y} Td (${line}) Tj ET`);
      y -= 15;
    }
    y -= 4;
  };

  drawMeta('SERVICE', input.title);
  if (input.workerName) {
    drawMeta(
      'PROFESSIONAL',
      input.workerRole ? `${input.workerName} (${input.workerRole})` : input.workerName
    );
  }
  drawMeta('SCHEDULE', input.scheduledLabel);
  drawMeta('ADDRESS', input.address);
  drawMeta('PAYMENT METHOD', input.paymentMethodLabel);

  // Divider
  y -= 6;
  commands.push('0.89 0.91 0.94 RG 1 w');
  commands.push(`48 ${y} m 564 ${y} l S`);
  y -= 20;

  commands.push('BT /F2 10 Tf 0.12 0.25 0.69 rg 48 ' + y + ' Td (ITEMIZED BREAKDOWN) Tj ET');
  y -= 18;

  for (const item of input.lineItems) {
    if (y < 110) break;
    const labelLines = wrapTextLines(item.label, 52);
    const amtText = item.isDiscount
      ? `- ${formatLkr(Math.abs(item.amountLkr))}`
      : formatLkr(item.amountLkr);

    labelLines.forEach((line, idx) => {
      if (y < 110) return;
      commands.push(`BT /F1 10.5 Tf 0.2 0.25 0.33 rg 48 ${y} Td (${line}) Tj ET`);
      if (idx === 0) {
        commands.push(
          `BT /F2 10.5 Tf 0.04 0.07 0.14 rg 445 ${y} Td (${toPdfSafeAscii(amtText)}) Tj ET`
        );
      }
      y -= 16;
    });
  }

  y -= 6;
  commands.push('0.94 0.96 1 rg');
  commands.push(`44 ${y - 12} 524 32 re f`);
  commands.push(
    `BT /F2 12 Tf 0.04 0.07 0.14 rg 56 ${y} Td (${
      isReceipt ? 'TOTAL SETTLED' : 'TOTAL AMOUNT'
    }) Tj ET`
  );
  commands.push(
    `BT /F2 13 Tf 0.12 0.25 0.69 rg 440 ${y} Td (${toPdfSafeAscii(
      formatLkr(input.totalLkr)
    )}) Tj ET`
  );

  commands.push(
    'BT /F1 9 Tf 0.45 0.51 0.6 rg 48 48 Td (Baas Sri Lanka - Official PDF Document) Tj ET'
  );

  const streamContent = commands.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/**
 * Generates an actual .pdf file for an invoice or payment receipt and opens the
 * native share/save sheet (or downloads directly on Web).
 */
export async function generateAndSharePdf(input: InvoicePdfInput): Promise<PdfResult> {
  const safeFilename = `${input.kind === 'receipt' ? 'Baas-Receipt' : 'Baas-Invoice'}-${input.documentId.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const pdfBytes = buildRawPdfBytes(input);
      const copyBuffer = new Uint8Array(pdfBytes.byteLength);
      copyBuffer.set(pdfBytes);
      const blob = new Blob([copyBuffer.buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = safeFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      return { downloaded: true };
    } catch {
      // fallback to browser print dialog
      try {
        await Print.printAsync({ html: buildInvoicePdfHtml(input) });
        return { downloaded: true };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to generate PDF.' };
      }
    }
  }

  const html = buildInvoicePdfHtml(input);
  try {
    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: safeFilename,
      });
    } else {
      await Print.printAsync({ uri });
    }
    return { uri };
  } catch {
    // Fallback to native print/save-as-PDF sheet when printToFileAsync rejects on Android
    try {
      await Print.printAsync({ html });
      return { downloaded: true };
    } catch (fallbackErr) {
      const msg = fallbackErr instanceof Error ? fallbackErr.message : '';
      if (/cancel/i.test(msg)) {
        return { downloaded: false };
      }
      return {
        error: 'Could not create or print PDF right now. Please try again.',
      };
    }
  }
}

/**
 * Convenience helper to generate & share an invoice PDF from a CustomerJobItem.
 */
export async function shareJobInvoicePdf(
  job: CustomerJobItem,
  extraItems?: ApprovalItemLine[]
): Promise<PdfResult> {
  const baseLabor = job.hourlyRateLkr * job.estimatedHours;
  const lineItems: PdfLineItem[] = [
    {
      label: `Base Service Labor (${job.estimatedHours} hr × ${formatLkr(job.hourlyRateLkr)}/hr)`,
      amountLkr: baseLabor,
    },
  ];

  let materialsTotal = 0;
  if (extraItems && extraItems.length > 0) {
    for (const item of extraItems) {
      materialsTotal += item.priceLkr;
      lineItems.push({ label: item.name, amountLkr: item.priceLkr });
    }
  } else if (job.upfrontMaterialLkr > 0) {
    materialsTotal = job.upfrontMaterialLkr;
    lineItems.push({ label: 'Approved Materials & Hardware', amountLkr: job.upfrontMaterialLkr });
  }

  if (job.priorityBoostLkr > 0) {
    lineItems.push({ label: 'Priority Dispatch Boost', amountLkr: job.priorityBoostLkr });
  }

  const subtotal = baseLabor + materialsTotal + job.priorityBoostLkr;
  const tax = Math.round(subtotal * 0.05);
  lineItems.push({ label: 'Tax & Service Levy (5%)', amountLkr: tax });

  const tip = job.tipLkr ?? 0;
  if (tip > 0) {
    lineItems.push({ label: 'Professional Tip', amountLkr: tip });
  }

  const totalLkr = subtotal + tax + tip;
  const isPaid = job.paymentStatus === 'paid' || job.paymentStatus === 'cash_deposited';

  return generateAndSharePdf({
    kind: 'invoice',
    documentId: `INV-${job.id.slice(-6).toUpperCase()}`,
    title: job.title,
    categoryName: job.categoryName,
    workerName: job.workerName,
    workerRole: job.workerRole,
    address: job.address,
    scheduledLabel: `${job.scheduledDateLabel} • ${job.scheduledTimeLabel}`,
    paymentMethodLabel:
      job.paymentMethod === 'stripe'
        ? 'Card (Stripe)'
        : job.paymentMethod === 'cash'
          ? 'Cash'
          : 'Pending Selection',
    paymentStatusLabel: isPaid ? 'SETTLED' : 'PENDING',
    lineItems,
    totalLkr,
    notes: job.description,
  });
}

/**
 * Convenience helper for checkout payment receipts.
 */
export async function shareReceiptPdf(input: Omit<InvoicePdfInput, 'kind'>): Promise<PdfResult> {
  return generateAndSharePdf({ ...input, kind: 'receipt' });
}
