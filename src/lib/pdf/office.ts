import { Document, PageBreak, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { PdfToolError } from './engine';

// Reuse Vite-bundled pdfjs-dist worker (zero external CDN requests).
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PositionedTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfPageTextData {
  pageNumber: number;
  items: PositionedTextItem[];
}

async function readPdfPositionedItems(file: File): Promise<{
  pages: PdfPageTextData[];
  totalChars: number;
}> {
  if (!file || file.size === 0) {
    throw new PdfToolError(`"${file?.name || 'Selected file'}" is empty. Choose a valid PDF.`);
  }

  const data = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });

  try {
    const pdf = await loadingTask.promise;
    const pages: PdfPageTextData[] = [];
    let totalChars = 0;

    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        try {
          const textContent = await page.getTextContent();
          const items: PositionedTextItem[] = [];

          for (const rawItem of textContent.items) {
            if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
            const trimmed = rawItem.str;
            if (!trimmed.trim()) continue;
            const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
            const x = Number(transform[4]) || 0;
            const y = Number(transform[5]) || 0;
            const height = Math.abs(Number(rawItem.height) || Number(transform[3]) || 10);
            const width = Number(rawItem.width) || 0;
            items.push({ text: trimmed, x, y, width, height });
            totalChars += trimmed.trim().length;
          }

          pages.push({ pageNumber, items });
        } finally {
          page.cleanup();
        }
      }
    } finally {
      await pdf.cleanup();
      await loadingTask.destroy();
    }

    return { pages, totalChars };
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    const name = error instanceof Error ? error.name : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
      throw new PdfToolError(
        `"${file.name}" is password-protected or encrypted. Remove the password and try again.`
      );
    }
    throw new PdfToolError(
      `Could not read "${file.name}". The file may be corrupted or not a valid PDF.`
    );
  }
}

function groupItemsByLine(items: PositionedTextItem[], yTolerance = 3.5): PositionedTextItem[][] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y; // Top-to-bottom (higher Y first in PDF coords)
    return a.x - b.x;
  });

  const rows: PositionedTextItem[][] = [];
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= yTolerance) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  // Sort each row left-to-right
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
  }

  return rows;
}

function checkNotScanned(totalChars: number, pageCount: number, fileName: string): void {
  const avgPerPage = pageCount > 0 ? totalChars / pageCount : 0;
  if (totalChars < 25 || (pageCount > 1 && avgPerPage < 15)) {
    throw new PdfToolError(
      `"${fileName}" appears to be a scanned or image-only PDF with almost no selectable text. OCR is required before converting to an editable Office file.`
    );
  }
}

/**
 * Converts a text-selectable PDF into an editable .docx file preserving
 * line breaks, headings heuristic, and page breaks.
 */
export async function pdfToWord(file: File): Promise<{
  blob: Blob;
  pageCount: number;
  paragraphCount: number;
}> {
  const { pages, totalChars } = await readPdfPositionedItems(file);
  checkNotScanned(totalChars, pages.length, file.name);

  const paragraphs: Paragraph[] = [];
  let paragraphCount = 0;

  pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      paragraphs.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const lines = groupItemsByLine(page.items, 4);
    for (const lineItems of lines) {
      // Join items within a line with sensible spacing
      let text = '';
      let maxHeight = 0;
      for (let i = 0; i < lineItems.length; i++) {
        const item = lineItems[i];
        maxHeight = Math.max(maxHeight, item.height);
        if (i > 0) {
          const prev = lineItems[i - 1];
          const gap = item.x - (prev.x + prev.width);
          text += gap > 20 ? '   ' : gap > 1.5 ? ' ' : '';
        }
        text += item.text;
      }

      const cleaned = text.trim();
      if (!cleaned) continue;

      const isHeading = maxHeight >= 15 && cleaned.length < 110;
      paragraphs.push(
        new Paragraph({
          spacing: { after: isHeading ? 160 : 100 },
          children: [
            new TextRun({
              text: cleaned,
              bold: isHeading,
              size: isHeading ? 28 : 22, // docx sizes are in half-points (22 = 11pt)
              font: 'Calibri',
            }),
          ],
        })
      );
      paragraphCount += 1;
    }
  });

  if (paragraphs.length === 0) {
    throw new PdfToolError(`No readable text content found in "${file.name}".`);
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: paragraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return {
    blob,
    pageCount: pages.length,
    paragraphCount,
  };
}

/**
 * Clusters column X-positions across a page so aligned PDF tables map into clean Excel columns.
 */
function buildColumnAnchors(rows: PositionedTextItem[][], xMergeTolerance = 22): number[] {
  const xs: number[] = [];
  for (const row of rows) {
    for (const item of row) {
      xs.push(item.x);
    }
  }
  xs.sort((a, b) => a - b);

  const anchors: number[] = [];
  for (const x of xs) {
    const last = anchors[anchors.length - 1];
    if (last === undefined || x - last > xMergeTolerance) {
      anchors.push(x);
    }
  }
  return anchors;
}

function findNearestColumn(x: number, anchors: number[]): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < anchors.length; i++) {
    const dist = Math.abs(x - anchors[i]);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export interface SpreadsheetSheet {
  name: string;
  rows: string[][];
}

function escapeXml(value: string): string {
  // Strip XML 1.0 illegal control characters while preserving tab, LF, CR.
  const sanitized = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return sanitized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function indexToColLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function colRefToIndex(ref: string): number {
  const match = /^([A-Za-z]+)/.exec(ref.trim());
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function sanitizeSheetName(raw: string, fallbackIndex: number, used: Set<string>): string {
  const cleaned = raw.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const base = (cleaned || `Sheet ${fallbackIndex}`).slice(0, 31);
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  for (let suffix = 2; suffix < 999; suffix++) {
    const tag = ` (${suffix})`;
    const candidate = `${base.slice(0, 31 - tag.length)}${tag}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return `Sheet ${fallbackIndex}`;
}

function buildWorksheetXml(rows: string[][]): string {
  const colWidths: number[] = [];
  for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      const len = (row[c] ?? '').length;
      if (len > (colWidths[c] ?? 0)) {
        colWidths[c] = len;
      }
    }
  }

  const colsXml =
    colWidths.length > 0
      ? `<cols>${colWidths
          .map((maxLen, idx) => {
            const width = Math.min(48, Math.max(10, maxLen + 2));
            return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
          })
          .join('')}</cols>`
      : '';

  const rowsXml = rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = row
        .map((val, cIdx) => {
          const text = val ?? '';
          if (text === '') return '';
          const ref = `${indexToColLetters(cIdx)}${rowNum}`;
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
            text
          )}</t></is></c>`;
        })
        .join('');
      return cellsXml ? `<row r="${rowNum}">${cellsXml}</row>` : `<row r="${rowNum}"/>`;
    })
    .join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `${colsXml}<sheetData>${rowsXml}</sheetData></worksheet>`
  );
}

/**
 * Generates a valid multi-sheet `.xlsx` OOXML archive purely in the browser using JSZip.
 */
export async function buildXlsxBlob(sheets: SpreadsheetSheet[]): Promise<Blob> {
  if (sheets.length === 0) {
    throw new PdfToolError('Cannot generate an Excel file without any worksheets.');
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();
  const normalizedSheets = sheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx + 1, usedNames),
    rows: s.rows,
  }));

  const sheetOverrides = normalizedSheets
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `${sheetOverrides}</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookSheetsXml = normalizedSheets
    .map(
      (s, idx) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
    )
    .join('');

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${workbookSheetsXml}</sheets></workbook>`;

  const stylesRelId = `rId${normalizedSheets.length + 1}`;
  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    normalizedSheets
      .map(
        (_, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
    `</styleSheet>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', workbookRelsXml);
  zip.file('xl/styles.xml', stylesXml);

  normalizedSheets.forEach((sheet, idx) => {
    zip.file(`xl/worksheets/sheet${idx + 1}.xml`, buildWorksheetXml(sheet.rows));
  });

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    compression: 'DEFLATE',
  });
}

function getElementsByLocalName(parent: XMLDocument | Element, localName: string): Element[] {
  const all = parent.getElementsByTagName('*');
  const matches: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName) {
      matches.push(el);
    }
  }
  return matches;
}

function getChildTextByLocalName(parent: Element, localName: string): string {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) {
      return child.textContent ?? '';
    }
  }
  return '';
}

function resolveZipTarget(baseDir: string, target: string): string {
  const normalizedTarget = target.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalizedTarget.startsWith('xl/')) return normalizedTarget;
  const combined = baseDir ? `${baseDir}/${normalizedTarget}` : normalizedTarget;
  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

function parseXmlDocument(xml: string, parser: DOMParser): XMLDocument {
  return parser.parseFromString(xml, 'application/xml');
}

/**
 * Reads worksheets from an `.xlsx` OOXML archive purely in the browser using JSZip + DOMParser.
 * Supports sharedStrings (`t="s"`), inline strings (`t="inlineStr"`), string results (`t="str"`),
 * booleans (`t="b"`), and numeric / cached formula values (`<v>`).
 */
export async function readXlsxSheets(buffer: ArrayBuffer): Promise<SpreadsheetSheet[]> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // 1. Parse sharedStrings.xml if present
  const sharedStrings: string[] = [];
  const sharedStringsEntry = zip.file('xl/sharedStrings.xml');
  if (sharedStringsEntry) {
    const ssXml = await sharedStringsEntry.async('string');
    const ssDoc = parseXmlDocument(ssXml, parser);
    const siNodes = getElementsByLocalName(ssDoc, 'si');
    for (const si of siNodes) {
      // Concatenate all <t> descendants (handles rich text runs <r><t>) while skipping phonetic <rPh>
      let text = '';
      const walk = (node: Element) => {
        if (node.localName === 'rPh') return;
        if (node.localName === 't') {
          text += node.textContent ?? '';
          return;
        }
        for (let i = 0; i < node.children.length; i++) {
          walk(node.children[i]);
        }
      };
      walk(si);
      sharedStrings.push(text);
    }
  }

  // 2. Parse workbook relationships to map rId -> worksheet XML path
  const relsEntry = zip.file('xl/_rels/workbook.xml.rels');
  const relTargets = new Map<string, string>();
  if (relsEntry) {
    const relsXml = await relsEntry.async('string');
    const relsDoc = parseXmlDocument(relsXml, parser);
    for (const rel of getElementsByLocalName(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relTargets.set(id, resolveZipTarget('xl', target));
      }
    }
  }

  // 3. Parse workbook.xml for ordered sheet list
  const workbookEntry = zip.file('xl/workbook.xml');
  if (!workbookEntry) {
    throw new PdfToolError('Invalid .xlsx archive: missing xl/workbook.xml.');
  }
  const wbXml = await workbookEntry.async('string');
  const wbDoc = parseXmlDocument(wbXml, parser);
  const sheetNodes = getElementsByLocalName(wbDoc, 'sheet');

  const sheets: SpreadsheetSheet[] = [];
  for (let i = 0; i < sheetNodes.length; i++) {
    const node = sheetNodes[i];
    const name = node.getAttribute('name') || `Sheet ${i + 1}`;
    const rId =
      node.getAttribute('r:id') ||
      node.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id'
      ) ||
      '';
    const sheetPath = relTargets.get(rId) || `xl/worksheets/sheet${i + 1}.xml`;
    const sheetEntry = zip.file(sheetPath);
    if (!sheetEntry) continue;

    const sheetXml = await sheetEntry.async('string');
    const sheetDoc = parseXmlDocument(sheetXml, parser);
    const rowNodes = getElementsByLocalName(sheetDoc, 'row');

    const rows: string[][] = [];
    for (const rowNode of rowNodes) {
      const rowValues: string[] = [];
      let fallbackCol = 0;
      let hasValue = false;

      for (let ci = 0; ci < rowNode.children.length; ci++) {
        const cell = rowNode.children[ci];
        if (cell.localName !== 'c') continue;

        const refAttr = cell.getAttribute('r');
        const colIdx = refAttr ? colRefToIndex(refAttr) : -1;
        const targetCol = colIdx >= 0 ? colIdx : fallbackCol;
        fallbackCol = targetCol + 1;

        const cellType = cell.getAttribute('t') || '';
        let value = '';

        if (cellType === 'inlineStr') {
          const isNodes = getElementsByLocalName(cell, 'is');
          if (isNodes[0]) {
            value = getElementsByLocalName(isNodes[0], 't')
              .map((t) => t.textContent ?? '')
              .join('');
          }
        } else {
          const rawV = getChildTextByLocalName(cell, 'v');
          if (cellType === 's') {
            const ssIdx = Number.parseInt(rawV, 10);
            value = Number.isFinite(ssIdx) ? (sharedStrings[ssIdx] ?? '') : '';
          } else if (cellType === 'b') {
            value = rawV === '1' ? 'TRUE' : rawV === '0' ? 'FALSE' : rawV;
          } else {
            // Covers t="str", t="e", and numeric / cached formula values
            value = rawV;
          }
        }

        const trimmed = value.trim();
        while (rowValues.length < targetCol) {
          rowValues.push('');
        }
        rowValues[targetCol] = trimmed;
        if (trimmed) hasValue = true;
      }

      if (hasValue) {
        rows.push(rowValues);
      }
    }

    sheets.push({ name, rows });
  }

  return sheets;
}

/**
 * Converts PDF text items into an Excel (.xlsx) workbook using (x, y) coordinate grouping.
 * Produces one worksheet per page.
 */
export async function pdfToExcel(file: File): Promise<{
  blob: Blob;
  rowCount: number;
  sheetCount: number;
}> {
  const { pages, totalChars } = await readPdfPositionedItems(file);
  checkNotScanned(totalChars, pages.length, file.name);

  const sheets: SpreadsheetSheet[] = [];
  let totalRows = 0;

  for (const page of pages) {
    const lineGroups = groupItemsByLine(page.items, 4);
    if (lineGroups.length === 0) continue;

    // Split items inside a line that have wide horizontal gaps into separate table cells
    const splitRowCells: PositionedTextItem[][] = lineGroups.map((row) => {
      const cells: PositionedTextItem[] = [];
      for (const item of row) {
        const prev = cells[cells.length - 1];
        if (prev && item.x - (prev.x + prev.width) < 12) {
          prev.text = `${prev.text} ${item.text}`.replace(/\s+/g, ' ').trim();
          prev.width = item.x + item.width - prev.x;
        } else {
          cells.push({ ...item });
        }
      }
      return cells;
    });

    const anchors = buildColumnAnchors(splitRowCells, 28);
    const colCount = Math.max(1, anchors.length);

    const aoa: string[][] = splitRowCells.map((row) => {
      const out = Array<string>(colCount).fill('');
      for (const cell of row) {
        const colIdx = findNearestColumn(cell.x, anchors);
        out[colIdx] = out[colIdx] ? `${out[colIdx]} ${cell.text}`.trim() : cell.text.trim();
      }
      return out;
    });

    // Drop trailing completely empty columns
    let maxUsedCol = 0;
    for (const row of aoa) {
      for (let c = row.length - 1; c >= 0; c--) {
        if (row[c]) {
          maxUsedCol = Math.max(maxUsedCol, c);
          break;
        }
      }
    }
    const trimmedAoa = aoa.map((row) => row.slice(0, maxUsedCol + 1));

    sheets.push({
      name: `Page ${page.pageNumber}`.slice(0, 31),
      rows: trimmedAoa,
    });
    totalRows += trimmedAoa.length;
  }

  if (sheets.length === 0) {
    throw new PdfToolError(`No extractable rows found in "${file.name}".`);
  }

  const blob = await buildXlsxBlob(sheets);
  return { blob, rowCount: totalRows, sheetCount: sheets.length };
}

interface PdfBlock {
  kind: 'heading' | 'paragraph' | 'list' | 'table';
  text: string;
  level?: number;
  rows?: string[][];
}

function parseDocxHtmlToBlocks(html: string): PdfBlock[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  // Strip any unexpected executable tags before reading text content
  parsed.querySelectorAll('script, style, iframe, object, embed').forEach((el) => el.remove());

  const blocks: PdfBlock[] = [];

  const visit = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ kind: 'heading', level: Number(tag[1]), text });
      return;
    }
    if (tag === 'p') {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ kind: 'paragraph', text });
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'));
      items.forEach((li, idx) => {
        const text = (li.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
          blocks.push({ kind: 'list', text: `${prefix}${text}` });
        }
      });
      return;
    }
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent || '').replace(/\s+/g, ' ').trim()
        )
      );
      if (rows.length > 0) {
        blocks.push({ kind: 'table', text: '', rows });
      }
      return;
    }

    Array.from(node.children).forEach(visit);
  };

  Array.from(parsed.body.children).forEach(visit);
  return blocks;
}

/**
 * Converts a .docx Word document into a clean multi-page A4 PDF using mammoth + jsPDF.
 */
export async function wordToPdf(file: File): Promise<{
  bytes: Uint8Array;
  pageCount: number;
}> {
  if (!file || file.size === 0) {
    throw new PdfToolError(`"${file?.name || 'Selected file'}" is empty. Choose a valid .docx file.`);
  }
  if (/\.doc$/i.test(file.name)) {
    throw new PdfToolError(
      'Legacy binary .doc files are not supported in the browser. Please re-save as .docx and try again.'
    );
  }

  let arrayBuffer: ArrayBuffer;
  try {
    arrayBuffer = await file.arrayBuffer();
  } catch {
    throw new PdfToolError(`Could not read "${file.name}" from your device.`);
  }

  let blocks: PdfBlock[] = [];
  try {
    const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
    blocks = parseDocxHtmlToBlocks(htmlResult.value || '');
    if (blocks.length === 0) {
      const rawResult = await mammoth.extractRawText({ arrayBuffer });
      blocks = (rawResult.value || '')
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text) => ({ kind: 'paragraph' as const, text }));
    }
  } catch {
    throw new PdfToolError(
      `Could not parse "${file.name}". Please ensure it is a valid, unencrypted .docx file.`
    );
  }

  if (blocks.length === 0) {
    throw new PdfToolError(`"${file.name}" appears to contain no readable text.`);
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  let y = margin + 4;

  const ensureRoom = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin + 4;
    }
  };

  for (const block of blocks) {
    if (block.kind === 'table' && block.rows && block.rows.length > 0) {
      ensureRoom(20);
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [block.rows[0]],
        body: block.rows.slice(1),
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2.5, textColor: [24, 28, 36] },
        headStyles: { fillColor: [20, 24, 33], textColor: [245, 245, 247], fontStyle: 'bold' },
      });
      const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY;
      y = (finalY ?? y + 16) + 6;
      continue;
    }

    if (block.kind === 'heading') {
      const level = block.level ?? 2;
      const fontSize = level === 1 ? 18 : level === 2 ? 14 : 12;
      const lineHeight = fontSize * 0.45;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fontSize);
      doc.setTextColor(15, 20, 30);
      const lines = doc.splitTextToSize(block.text, maxWidth) as string[];
      ensureRoom(lines.length * lineHeight + 6);
      y += level === 1 ? 2 : 3;
      doc.text(lines, margin, y);
      y += lines.length * lineHeight + 3.5;
      continue;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(35, 40, 52);
    const leftOffset = block.kind === 'list' ? 4 : 0;
    const lines = doc.splitTextToSize(block.text, maxWidth - leftOffset) as string[];
    const lineHeight = 5.0;
    for (const line of lines) {
      ensureRoom(lineHeight + 2);
      doc.text(line, margin + leftOffset, y);
      y += lineHeight;
    }
    y += block.kind === 'list' ? 1.5 : 3.2;
  }

  const outBuffer = doc.output('arraybuffer');
  return {
    bytes: new Uint8Array(outBuffer),
    pageCount: doc.getNumberOfPages(),
  };
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i += 1;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function assertSupportedSpreadsheet(file: File): 'xlsx' | 'csv' {
  if (!file || file.size === 0) {
    throw new PdfToolError(`"${file?.name || 'Selected file'}" is empty.`);
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xls')) {
    throw new PdfToolError(
      'Legacy binary .xls files are not supported in the browser. Please re-save as .xlsx or .csv and try again.'
    );
  }
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    return 'csv';
  }
  if (lower.endsWith('.xlsx')) {
    return 'xlsx';
  }
  throw new PdfToolError(
    `"${file.name}" is not a supported spreadsheet. Please upload an .xlsx or .csv file.`
  );
}

async function readSpreadsheetSheets(file: File): Promise<SpreadsheetSheet[]> {
  const kind = assertSupportedSpreadsheet(file);

  if (kind === 'csv') {
    const csvText = await file.text();
    const rows = parseCsvRows(csvText);
    const baseName = file.name.replace(/\.csv$/i, '').slice(0, 31) || 'Sheet 1';
    return [{ name: baseName, rows }];
  }

  try {
    const buffer = await file.arrayBuffer();
    return await readXlsxSheets(buffer);
  } catch (error) {
    if (error instanceof PdfToolError) throw error;
    throw new PdfToolError(
      `Could not read spreadsheet "${file.name}". Please ensure it is a valid, unencrypted .xlsx or .csv file.`
    );
  }
}

/**
 * Lists worksheet names from an .xlsx or .csv file (rejects legacy binary .xls).
 */
export async function getExcelSheetNames(file: File): Promise<string[]> {
  const sheets = await readSpreadsheetSheets(file);
  return sheets.map((s) => s.name);
}

/**
 * Converts an .xlsx or .csv file into a paginated PDF table using jspdf-autotable.
 * When `sheetIndex` is omitted or -1, exports every worksheet starting on a new page.
 */
export async function excelToPdf(
  file: File,
  options: { orientation?: 'portrait' | 'landscape'; sheetIndex?: number } = {}
): Promise<{
  bytes: Uint8Array;
  pageCount: number;
  sheetsExported: number;
}> {
  const sheets = await readSpreadsheetSheets(file);
  if (sheets.length === 0) {
    throw new PdfToolError(`"${file.name}" contains no worksheets.`);
  }

  const targetIndices =
    typeof options.sheetIndex === 'number' &&
    options.sheetIndex >= 0 &&
    options.sheetIndex < sheets.length
      ? [options.sheetIndex]
      : sheets.map((_, idx) => idx);

  const orientation = options.orientation ?? 'landscape';
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const margin = 12;
  let sheetsExported = 0;

  targetIndices.forEach((sIdx) => {
    const { name, rows } = sheets[sIdx];
    if (rows.length === 0) return;

    const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 1);
    const normalized = rows.map((r) => {
      const padded = [...r];
      while (padded.length < maxCols) padded.push('');
      return padded;
    });

    if (sheetsExported > 0) doc.addPage();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 20, 30);
    doc.text(`${file.name.replace(/\.[^.]+$/, '')} — ${name}`, margin, margin + 4);

    autoTable(doc, {
      startY: margin + 9,
      margin: { left: margin, right: margin, bottom: 14 },
      head: [normalized[0]],
      body: normalized.slice(1),
      theme: 'grid',
      styles: {
        fontSize: maxCols > 8 ? 7 : 8.5,
        cellPadding: 2.2,
        textColor: [24, 28, 36],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [11, 13, 18],
        textColor: [245, 245, 247],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [247, 249, 252],
      },
    });

    sheetsExported += 1;
  });

  if (sheetsExported === 0) {
    throw new PdfToolError(`The selected worksheet in "${file.name}" has no data rows.`);
  }

  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 128, 142);
    doc.text('Converted locally on your device · TheDocsy', margin, pageHeight - 6);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 6, {
      align: 'right',
    });
  }

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    pageCount,
    sheetsExported,
  };
}

/**
 * Generates an in-memory sample .docx file for testing Word to PDF.
 */
export async function createSampleDocxFile(): Promise<File> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new TextRun({ text: 'FolioGrid Quarterly Review', bold: true, size: 34 }),
            ],
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: 'This sample Word document (.docx) was generated directly in your browser memory to test local Word to PDF conversion with zero server uploads.',
                size: 22,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 120, after: 100 },
            children: [new TextRun({ text: 'Key Milestones', bold: true, size: 26 })],
          }),
          new Paragraph({
            children: [new TextRun({ text: '• Client-side PDF merge, split, rotate, and compress tools live.', size: 22 })],
          }),
          new Paragraph({
            children: [new TextRun({ text: '• Deterministic INR and GST invoicing engine verified with unit tests.', size: 22 })],
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [new TextRun({ text: '• Consented AI Workspace routed strictly through server-side adapters.', size: 22 })],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return new File([blob], 'FolioGrid-Sample-Brief.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/**
 * Generates an in-memory sample .xlsx workbook for testing Excel to PDF.
 */
export async function createSampleXlsxFile(): Promise<File> {
  const blob = await buildXlsxBlob([
    {
      name: 'Q4 Invoices',
      rows: [
        ['Invoice #', 'Client', 'Category', 'Taxable (INR)', 'GST 18%', 'Total (INR)'],
        ['INV-048', 'Northstar Retail', 'UI System', '22800', '4104', '26904'],
        ['INV-049', 'Kestrel Labs', 'Accessibility Audit', '18000', '3240', '21240'],
        ['INV-050', 'Brightline Studio', 'Design Tokens', '14500', '2610', '17110'],
        ['INV-051', 'Solstice Health', 'Web Perf Review', '21000', '3780', '24780'],
      ],
    },
    {
      name: 'Summary',
      rows: [
        ['Metric', 'Value'],
        ['Total Invoices', '4'],
        ['Taxable Sum (INR)', '76300'],
        ['GST Sum (INR)', '13734'],
        ['Grand Total (INR)', '90034'],
      ],
    },
  ]);

  return new File([blob], 'FolioGrid-Sample-Ledger.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * Generates a real tabular PDF sample for testing PDF to Word and PDF to Excel.
 */
export async function createSampleTablePdfFile(): Promise<File> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  const { height } = page.getSize();

  page.drawText('Q4 Revenue & Deliverables Report', {
    x: 48,
    y: height - 64,
    size: 18,
    font: bold,
    color: rgb(0.08, 0.1, 0.15),
  });
  page.drawText('Sample tabular PDF generated locally for PDF-to-Word and PDF-to-Excel testing.', {
    x: 48,
    y: height - 92,
    size: 11,
    font: regular,
    color: rgb(0.3, 0.34, 0.4),
  });

  const rows = [
    ['Invoice', 'Client', 'Status', 'Amount'],
    ['INV-101', 'Northstar Retail', 'Paid', 'INR 26,904'],
    ['INV-102', 'Kestrel Labs', 'Paid', 'INR 21,240'],
    ['INV-103', 'Brightline Studio', 'Pending', 'INR 17,110'],
    ['INV-104', 'Solstice Health', 'Paid', 'INR 24,780'],
  ];
  const colX = [48, 130, 310, 420];

  rows.forEach((row, rIdx) => {
    const y = height - 150 - rIdx * 28;
    const font = rIdx === 0 ? bold : regular;
    row.forEach((cell, cIdx) => {
      page.drawText(cell, {
        x: colX[cIdx],
        y,
        size: 11,
        font,
        color: rIdx === 0 ? rgb(0.05, 0.07, 0.12) : rgb(0.22, 0.25, 0.31),
      });
    });
  });

  const bytes = await doc.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  return new File([buffer], 'FolioGrid-Sample-Table.pdf', { type: 'application/pdf' });
}
