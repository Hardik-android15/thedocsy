import JSZip from 'jszip';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export class PdfToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfToolError';
  }
}

export const PAGE_RANGE_REGEX = /^(\d+(-\d+)?)(,\s*\d+(-\d+)?)*$/;

const PAGE_DIMENSIONS: Record<'A4' | 'Letter', [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
};

function isPasswordError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const name = error instanceof Error ? error.name.toLowerCase() : '';
  return (
    name.includes('encrypted') ||
    name.includes('password') ||
    message.includes('encrypted') ||
    message.includes('password')
  );
}

function toPdfError(error: unknown, fileName?: string): PdfToolError {
  if (error instanceof PdfToolError) return error;
  const label = fileName ? `"${fileName}"` : 'this PDF';
  if (isPasswordError(error)) {
    return new PdfToolError(
      `${label} is password-protected or encrypted. Remove the password and try again.`
    );
  }
  return new PdfToolError(
    `Could not read ${label}. The file may be corrupted or not a valid PDF.`
  );
}

async function readFileBytes(file: File): Promise<ArrayBuffer> {
  if (!file || file.size === 0) {
    throw new PdfToolError(`"${file?.name || 'Selected file'}" is empty. Choose a valid file.`);
  }
  try {
    return await file.arrayBuffer();
  } catch {
    throw new PdfToolError(`Could not read "${file.name}" from your device.`);
  }
}

export async function loadPdfDocument(file: File): Promise<PDFDocument> {
  const bytes = await readFileBytes(file);
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    if (doc.getPageCount() === 0) {
      throw new PdfToolError(`"${file.name}" contains no pages.`);
    }
    return doc;
  } catch (error) {
    throw toPdfError(error, file.name);
  }
}

export async function getPdfPageCount(file: File): Promise<number> {
  const doc = await loadPdfDocument(file);
  return doc.getPageCount();
}

export function validatePageRangeSyntax(pageRange: string): string | null {
  const trimmed = pageRange.trim();
  if (!trimmed) {
    return 'Enter at least one page number or range (e.g., 1-3, 5).';
  }
  if (!PAGE_RANGE_REGEX.test(trimmed)) {
    return 'Use valid range syntax like 1-3, 5, 8-10.';
  }
  return null;
}

/**
 * Parses a 1-indexed page range string (e.g., "1-3, 5") and returns sorted/ordered
 * 0-indexed page numbers after validating against totalPages.
 */
export function parsePageRange(pageRange: string, totalPages: number): number[] {
  const trimmed = pageRange.trim();
  const syntaxError = validatePageRangeSyntax(trimmed);
  if (syntaxError) {
    throw new PdfToolError(syntaxError);
  }

  const indices: number[] = [];
  const seen = new Set<number>();
  const parts = trimmed.split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Number.parseInt(startStr, 10);
      const end = Number.parseInt(endStr, 10);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < 1) {
        throw new PdfToolError(`Invalid page range "${part}". Page numbers start at 1.`);
      }
      if (start > end) {
        throw new PdfToolError(`Invalid page range "${part}". Start page cannot exceed end page.`);
      }
      if (end > totalPages) {
        throw new PdfToolError(
          `Page ${end} is out of bounds. This document only has ${totalPages} ${
            totalPages === 1 ? 'page' : 'pages'
          }.`
        );
      }
      for (let p = start; p <= end; p++) {
        const idx = p - 1;
        if (!seen.has(idx)) {
          seen.add(idx);
          indices.push(idx);
        }
      }
    } else {
      const pageNum = Number.parseInt(part, 10);
      if (!Number.isFinite(pageNum) || pageNum < 1) {
        throw new PdfToolError(`Invalid page number "${part}". Page numbers start at 1.`);
      }
      if (pageNum > totalPages) {
        throw new PdfToolError(
          `Page ${pageNum} is out of bounds. This document only has ${totalPages} ${
            totalPages === 1 ? 'page' : 'pages'
          }.`
        );
      }
      const idx = pageNum - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
    }
  }

  if (indices.length === 0) {
    throw new PdfToolError('No pages selected from the provided range.');
  }

  return indices;
}

/**
 * Merges multiple PDF files in the provided user order.
 */
export async function mergePDFs(files: File[]): Promise<Uint8Array> {
  if (!files || files.length < 2) {
    throw new PdfToolError('Add at least two PDF files to merge.');
  }

  const mergedPdf = await PDFDocument.create();

  for (const file of files) {
    const sourcePdf = await loadPdfDocument(file);
    try {
      const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
      for (const page of copiedPages) {
        mergedPdf.addPage(page);
      }
    } catch (error) {
      throw toPdfError(error, file.name);
    }
  }

  return mergedPdf.save({ useObjectStreams: true });
}

/**
 * Extracts pages matching `pageRange` (1-indexed, e.g. "1-3, 5") into a new PDF.
 */
export async function splitPDF(file: File, pageRange: string): Promise<Uint8Array | Blob> {
  const sourcePdf = await loadPdfDocument(file);
  const totalPages = sourcePdf.getPageCount();
  const targetIndices = parsePageRange(pageRange, totalPages);

  try {
    const outputPdf = await PDFDocument.create();
    const copiedPages = await outputPdf.copyPages(sourcePdf, targetIndices);
    for (const page of copiedPages) {
      outputPdf.addPage(page);
    }
    return await outputPdf.save({ useObjectStreams: true });
  } catch (error) {
    throw toPdfError(error, file.name);
  }
}

/**
 * Splits every page of a PDF into individual PDF files bundled inside a ZIP archive.
 */
export async function splitPDFToZip(file: File): Promise<Blob> {
  const sourcePdf = await loadPdfDocument(file);
  const totalPages = sourcePdf.getPageCount();
  const baseName = file.name.replace(/\.pdf$/i, '') || 'document';
  const zip = new JSZip();

  try {
    for (let i = 0; i < totalPages; i++) {
      const singlePdf = await PDFDocument.create();
      const [copiedPage] = await singlePdf.copyPages(sourcePdf, [i]);
      singlePdf.addPage(copiedPage);
      const bytes = await singlePdf.save({ useObjectStreams: true });
      const padded = String(i + 1).padStart(String(totalPages).length, '0');
      zip.file(`${baseName}-page-${padded}.pdf`, bytes);
    }
    return await zip.generateAsync({ type: 'blob' });
  } catch (error) {
    throw toPdfError(error, file.name);
  }
}

/**
 * Rotates selected pages by 90°, 180°, or 270° (additive to each page's existing rotation).
 * Keys in `rotations` are 1-indexed page numbers (matching the UI page tiles).
 */
export async function rotatePDF(
  file: File,
  rotations: Record<number, number>
): Promise<Uint8Array> {
  const pdfDoc = await loadPdfDocument(file);
  const pages = pdfDoc.getPages();

  for (let idx = 0; idx < pages.length; idx++) {
    const pageNumber = idx + 1;
    const rawDelta = rotations[pageNumber] ?? 0;
    const normalizedDelta = ((rawDelta % 360) + 360) % 360;
    if (normalizedDelta !== 0) {
      const page = pages[idx];
      const currentAngle = page.getRotation().angle;
      const nextAngle = ((currentAngle + normalizedDelta) % 360 + 360) % 360;
      page.setRotation(degrees(nextAngle));
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Outputs a new PDF containing pages in the order of `orderedIndices` (0-indexed),
 * omitting any removed indices.
 */
export async function removeOrOrganizePDF(
  file: File,
  orderedIndices: number[]
): Promise<Uint8Array> {
  if (!orderedIndices || orderedIndices.length === 0) {
    throw new PdfToolError('Keep at least one page before exporting.');
  }

  const sourcePdf = await loadPdfDocument(file);
  const totalPages = sourcePdf.getPageCount();

  for (const idx of orderedIndices) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= totalPages) {
      throw new PdfToolError(
        `Page index ${idx + 1} is out of bounds for a ${totalPages}-page document.`
      );
    }
  }

  try {
    const outputPdf = await PDFDocument.create();
    const copiedPages = await outputPdf.copyPages(sourcePdf, orderedIndices);
    for (const page of copiedPages) {
      outputPdf.addPage(page);
    }
    return await outputPdf.save({ useObjectStreams: true });
  } catch (error) {
    throw toPdfError(error, file.name);
  }
}

/**
 * Client-side structural optimization: strips metadata and unused objects,
 * then re-saves with object streams enabled.
 */
export async function compressPDF(
  file: File
): Promise<{ bytes: Uint8Array; originalSize: number; compressedSize: number }> {
  const originalSize = file.size;
  const sourcePdf = await loadPdfDocument(file);

  try {
    // Rebuild document into a fresh container to drop orphaned/unused objects.
    const cleanPdf = await PDFDocument.create();
    const copiedPages = await cleanPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
    for (const page of copiedPages) {
      cleanPdf.addPage(page);
    }

    // Strip document metadata fields for honest structural reduction.
    cleanPdf.setTitle('');
    cleanPdf.setAuthor('');
    cleanPdf.setSubject('');
    cleanPdf.setKeywords([]);
    cleanPdf.setProducer('');
    cleanPdf.setCreator('');

    const bytes = await cleanPdf.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 50,
    });

    return {
      bytes,
      originalSize,
      compressedSize: bytes.byteLength,
    };
  } catch (error) {
    throw toPdfError(error, file.name);
  }
}

async function convertImageToPngBytes(file: File): Promise<Uint8Array> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new PdfToolError('Your browser could not initialize a canvas to convert this image.');
    }
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Canvas encode failed'))),
        'image/png'
      );
    });
    return new Uint8Array(await blob.arrayBuffer());
  } catch (error) {
    if (error instanceof PdfToolError) throw error;
    throw new PdfToolError(
      `Could not decode image "${file.name}". Please ensure it is a valid JPG, PNG, or WebP file.`
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Converts JPG, PNG, or WebP images into a single PDF preserving each image's aspect ratio.
 */
export async function imagesToPDF(
  files: File[],
  options: {
    pageSize: 'A4' | 'Letter';
    orientation: 'portrait' | 'landscape';
    margin: number;
  }
): Promise<Uint8Array> {
  if (!files || files.length === 0) {
    throw new PdfToolError('Add at least one image file to create a PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  const [baseW, baseH] = PAGE_DIMENSIONS[options.pageSize] ?? PAGE_DIMENSIONS.A4;
  const pageWidth = options.orientation === 'landscape' ? baseH : baseW;
  const pageHeight = options.orientation === 'landscape' ? baseW : baseH;
  const margin = Math.max(0, Math.min(options.margin, Math.min(pageWidth, pageHeight) / 3));

  const availW = pageWidth - margin * 2;
  const availH = pageHeight - margin * 2;

  for (const file of files) {
    const rawBytes = new Uint8Array(await readFileBytes(file));
    const mime = (file.type || '').toLowerCase();
    const ext = file.name.toLowerCase();

    let embeddedImage;
    try {
      if (mime === 'image/jpeg' || mime === 'image/jpg' || /\.jpe?g$/i.test(ext)) {
        embeddedImage = await pdfDoc.embedJpg(rawBytes);
      } else if (mime === 'image/png' || /\.png$/i.test(ext)) {
        embeddedImage = await pdfDoc.embedPng(rawBytes);
      } else if (mime === 'image/webp' || /\.webp$/i.test(ext)) {
        const pngBytes = await convertImageToPngBytes(file);
        embeddedImage = await pdfDoc.embedPng(pngBytes);
      } else {
        throw new PdfToolError(
          `Unsupported image format for "${file.name}". Use JPG, PNG, or WebP.`
        );
      }
    } catch (error) {
      if (error instanceof PdfToolError) throw error;
      // Fallback via canvas in case a file has a misleading extension (e.g., PNG saved as .jpg)
      const pngBytes = await convertImageToPngBytes(file);
      embeddedImage = await pdfDoc.embedPng(pngBytes);
    }

    const scale = Math.min(availW / embeddedImage.width, availH / embeddedImage.height);
    const drawW = embeddedImage.width * scale;
    const drawH = embeddedImage.height * scale;
    const x = (pageWidth - drawW) / 2;
    const y = (pageHeight - drawH) / 2;

    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawImage(embeddedImage, {
      x,
      y,
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Generates a real multi-page sample PDF file in browser memory so users can test
 * all PDF tools immediately without uploading personal documents.
 */
export async function createSamplePdfFile(
  filename = 'FolioGrid-Sample-Report.pdf',
  pageLabels: string[] = [
    'Cover & Title',
    'Executive Summary',
    'Key Metrics',
    'Timeline Table',
    'Budget Breakdown',
    'Appendix Notes',
  ]
): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle('FolioGrid Sample Document');
  doc.setAuthor('FolioGrid Local Workspace');
  doc.setSubject('Client-side PDF processing demo document');
  doc.setKeywords(['sample', 'pdf', 'local', 'foliogrid']);

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const total = pageLabels.length;
  pageLabels.forEach((label, idx) => {
    const page = doc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();

    // Dark header band
    page.drawRectangle({
      x: 0,
      y: height - 110,
      width,
      height: 110,
      color: rgb(0.078, 0.094, 0.129),
    });

    // Cyan accent rule
    page.drawRectangle({
      x: 0,
      y: height - 114,
      width,
      height: 4,
      color: rgb(0.153, 0.843, 0.91),
    });

    page.drawText('FOLIOGRID WORKSPACE · SAMPLE PDF', {
      x: 48,
      y: height - 48,
      size: 10,
      font: fontBold,
      color: rgb(0.153, 0.843, 0.91),
    });

    page.drawText(`Page ${idx + 1}: ${label}`, {
      x: 48,
      y: height - 80,
      size: 22,
      font: fontBold,
      color: rgb(0.96, 0.96, 0.97),
    });

    page.drawText(
      `This real PDF file was generated entirely in your browser memory for testing.`,
      {
        x: 48,
        y: height - 160,
        size: 12,
        font: fontRegular,
        color: rgb(0.25, 0.28, 0.34),
      }
    );

    // Subtle visual block mimicking document content
    page.drawRectangle({
      x: 48,
      y: height - 380,
      width: width - 96,
      height: 180,
      color: rgb(0.95, 0.96, 0.98),
      borderColor: rgb(0.84, 0.86, 0.9),
      borderWidth: 1,
    });

    page.drawText(`Section ${idx + 1} Overview`, {
      x: 72,
      y: height - 240,
      size: 15,
      font: fontBold,
      color: rgb(0.09, 0.11, 0.15),
    });

    const lines = [
      `Document: ${filename}`,
      `Page Index: ${idx + 1} of ${total}`,
      `Section Heading: ${label}`,
      `Runtime: 100% client-side (zero server uploads)`,
    ];

    lines.forEach((line, lineIdx) => {
      page.drawText(line, {
        x: 72,
        y: height - 275 - lineIdx * 24,
        size: 11,
        font: fontRegular,
        color: rgb(0.28, 0.31, 0.37),
      });
    });

    // Decorative chart bars for visual thumbnail differentiation
    const barCount = 5;
    for (let b = 0; b < barCount; b++) {
      const barH = 40 + ((idx * 27 + b * 31) % 130);
      page.drawRectangle({
        x: 68 + b * 95,
        y: 150,
        width: 56,
        height: barH,
        color: b % 2 === 0 ? rgb(0.153, 0.843, 0.91) : rgb(0.459, 0.361, 1.0),
      });
    }

    page.drawText(`Generated locally · Page ${idx + 1} of ${total}`, {
      x: 48,
      y: 44,
      size: 10,
      font: fontRegular,
      color: rgb(0.48, 0.51, 0.58),
    });
  });

  const bytes = await doc.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  return new File([buffer], filename, { type: 'application/pdf' });
}

/**
 * Generates a real PNG or JPG sample image File in browser memory.
 */
export async function createSampleImageFile(
  filename: string,
  mimeType: 'image/png' | 'image/jpeg',
  title: string,
  accentHex: string
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new PdfToolError('Could not initialize canvas for sample image.');
  }

  ctx.fillStyle = '#0B0D12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#141821';
  ctx.fillRect(48, 48, canvas.width - 96, canvas.height - 96);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('FOLIOGRID SAMPLE IMAGE', 96, 130);

  ctx.fillStyle = '#F5F5F7';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(title, 96, 220);

  ctx.fillStyle = '#9298A5';
  ctx.font = '24px monospace';
  ctx.fillText(`${filename} · ${canvas.width}x${canvas.height}px`, 96, 280);

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? accentHex : '#293142';
    ctx.fillRect(96 + i * 195, 360, 155, 160);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('Failed to encode sample image'))),
      mimeType,
      0.92
    );
  });

  return new File([blob], filename, { type: mimeType });
}

export function bytesToBlob(data: Uint8Array | Blob, mimeType = 'application/pdf'): Blob {
  if (data instanceof Blob) return data;
  const copy = new Uint8Array(data);
  return new Blob([copy], { type: mimeType });
}

export function triggerDownload(
  data: Uint8Array | Blob,
  filename: string,
  mimeType = 'application/pdf'
): void {
  const blob = bytesToBlob(data, mimeType);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
