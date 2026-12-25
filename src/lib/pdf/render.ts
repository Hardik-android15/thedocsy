import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import { PdfToolError } from './engine';

// Configure pdfjs-dist worker using Vite-compatible static URL resolution (no external CDN).
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface OpenedPdf {
  pdf: pdfjsLib.PDFDocumentProxy;
  destroy: () => Promise<void>;
}

async function openPdfJsDocument(file: File): Promise<OpenedPdf> {
  if (!file || file.size === 0) {
    throw new PdfToolError(`"${file?.name || 'Selected file'}" is empty. Choose a valid PDF.`);
  }

  let data: ArrayBuffer;
  try {
    data = await file.arrayBuffer();
  } catch {
    throw new PdfToolError(`Could not read "${file.name}" from your device.`);
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(data),
  });

  try {
    const pdf = await loadingTask.promise;
    if (pdf.numPages === 0) {
      await loadingTask.destroy();
      throw new PdfToolError(`"${file.name}" contains no pages.`);
    }
    return {
      pdf,
      destroy: async () => {
        await pdf.cleanup();
        await loadingTask.destroy();
      },
    };
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    if (error instanceof PdfToolError) throw error;
    const name = error instanceof Error ? error.name : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
      throw new PdfToolError(
        `"${file.name}" is password-protected or encrypted. Remove the password and try again.`
      );
    }
    throw new PdfToolError(
      `Could not render "${file.name}". The file may be corrupted or not a valid PDF.`
    );
  }
}

async function renderPageToCanvas(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  scale: number
): Promise<HTMLCanvasElement> {
  if (pageNumber < 1 || pageNumber > pdf.numPages) {
    throw new PdfToolError(
      `Page ${pageNumber} is out of bounds. This PDF has ${pdf.numPages} ${
        pdf.numPages === 1 ? 'page' : 'pages'
      }.`
    );
  }

  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new PdfToolError('Your browser could not create a 2D canvas to render this page.');
    }

    // White background so transparent PDF pages look natural in JPEG and dark previews.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    return canvas;
  } finally {
    page.cleanup();
  }
}

/**
 * Renders a single PDF page thumbnail as a PNG data URL.
 */
export async function renderPageThumbnail(
  file: File,
  pageNumber: number,
  scale = 0.5
): Promise<string> {
  const { pdf, destroy } = await openPdfJsDocument(file);
  try {
    const canvas = await renderPageToCanvas(pdf, pageNumber, scale);
    return canvas.toDataURL('image/png');
  } finally {
    await destroy();
  }
}

/**
 * Renders thumbnails for all pages in a single PDF parse pass (fast for grids).
 */
export async function renderAllThumbnails(
  file: File,
  scale = 0.45,
  onProgress?: (completed: number, total: number) => void
): Promise<Array<{ pageNumber: number; dataUrl: string }>> {
  const { pdf, destroy } = await openPdfJsDocument(file);
  try {
    const results: Array<{ pageNumber: number; dataUrl: string }> = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const canvas = await renderPageToCanvas(pdf, pageNumber, scale);
      results.push({
        pageNumber,
        dataUrl: canvas.toDataURL('image/png'),
      });
      onProgress?.(pageNumber, pdf.numPages);
    }
    return results;
  } finally {
    await destroy();
  }
}

/**
 * Converts selected (or all) PDF pages to image blobs in JPEG or PNG format.
 */
export async function pdfToImages(
  file: File,
  format: 'image/jpeg' | 'image/png',
  quality = 0.9,
  selectedPages?: number[],
  scale = 2.0
): Promise<Array<{ name: string; blob: Blob }>> {
  const { pdf, destroy } = await openPdfJsDocument(file);
  const baseName = file.name.replace(/\.pdf$/i, '') || 'document';
  const ext = format === 'image/png' ? 'png' : 'jpg';
  const clampedQuality = Math.max(0.1, Math.min(1, quality));

  try {
    const pagesToRender =
      selectedPages && selectedPages.length > 0
        ? selectedPages
        : Array.from({ length: pdf.numPages }, (_, i) => i + 1);

    const padLength = String(pdf.numPages).length;
    const output: Array<{ name: string; blob: Blob }> = [];

    for (const pageNumber of pagesToRender) {
      const canvas = await renderPageToCanvas(pdf, pageNumber, scale);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) =>
            result
              ? resolve(result)
              : reject(new PdfToolError(`Failed to export page ${pageNumber} as an image.`)),
          format,
          format === 'image/jpeg' ? clampedQuality : undefined
        );
      });

      const padded = String(pageNumber).padStart(padLength, '0');
      output.push({
        name: `${baseName}-page-${padded}.${ext}`,
        blob,
      });
    }

    return output;
  } finally {
    await destroy();
  }
}

/**
 * Bundles multiple converted image blobs into a single downloadable ZIP file.
 */
export async function bundleImagesToZip(
  images: Array<{ name: string; blob: Blob }>
): Promise<Blob> {
  if (images.length === 0) {
    throw new PdfToolError('No rendered images available to bundle.');
  }
  const zip = new JSZip();
  for (const img of images) {
    zip.file(img.name, img.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}
