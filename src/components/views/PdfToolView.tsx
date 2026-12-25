import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  Download,
  Loader2,
  RotateCw,
  Square,
  Trash2,
} from 'lucide-react';
import type { ToolDefinition } from '../../data/tools';
import {
  PdfToolError,
  bytesToBlob,
  compressPDF,
  formatFileSize,
  getPdfPageCount,
  imagesToPDF,
  mergePDFs,
  parsePageRange,
  removeOrOrganizePDF,
  rotatePDF,
  splitPDF,
  splitPDFToZip,
  triggerDownload,
  validatePageRangeSyntax,
} from '../../lib/pdf/engine';
import {
  bundleImagesToZip,
  pdfToImages,
  renderAllThumbnails,
} from '../../lib/pdf/render';
import {
  excelToPdf,
  getExcelSheetNames,
  pdfToExcel,
  pdfToWord,
  wordToPdf,
} from '../../lib/pdf/office';
import { FileDropzone, type MockSelectedFile } from '../tools/FileDropzone';
import { ToolPageLayout } from '../tools/ToolPageLayout';

interface PdfToolViewProps {
  tool: ToolDefinition;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}

interface PageTile {
  pageNumber: number; // 1-indexed original page number
  thumbnailUrl: string;
  rotation: number; // 0 | 90 | 180 | 270
  removed: boolean;
  selected: boolean;
}

interface OutputResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  originalSize: number;
  outputSize: number;
  pagesProcessed: number;
  metricLabel?: string;
  metricValue?: string;
  imagePreviews?: Array<{ name: string; blob: Blob; url: string }>;
}

const MARGIN_POINTS: Record<'none' | 'small' | 'normal', number> = {
  none: 0,
  small: 24,
  normal: 48,
};

const DPI_SCALE: Record<'150' | '300', number> = {
  '150': 150 / 72,
  '300': 240 / 72, // Crisp high-res print scale without blowing up browser canvas memory
};

function sanitizeOutputFilename(raw: string, fallback: string, ext: string): string {
  const trimmed = raw.trim().replace(/[<>:"/\\|?*]/g, '');
  if (!trimmed) return fallback;
  return trimmed.toLowerCase().endsWith(ext) ? trimmed : `${trimmed}${ext}`;
}

function getFriendlyError(error: unknown, fallback: string): string {
  if (error instanceof PdfToolError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function PdfToolView({ tool, onNavigate, onNotify }: PdfToolViewProps) {
  const [files, setFiles] = useState<MockSelectedFile[]>([]);
  const [pages, setPages] = useState<PageTile[]>([]);
  const [loadingThumbnails, setLoadingThumbnails] = useState(false);
  const [thumbProgress, setThumbProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  // Tool options
  const [mergeOutputName, setMergeOutputName] = useState('merged-document.pdf');
  const [pageRange, setPageRange] = useState('1-3, 5');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [splitMode, setSplitMode] = useState<'extract' | 'zip'>('extract');
  const [imageDpi, setImageDpi] = useState<'150' | '300'>('150');
  const [jpgQuality, setJpgQuality] = useState(90);
  const [pageFormat, setPageFormat] = useState<'A4' | 'Letter'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [margins, setMargins] = useState<'none' | 'small' | 'normal'>('small');
  const [excelSheets, setExcelSheets] = useState<string[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState<number>(-1); // -1 = all sheets
  const [excelOrientation, setExcelOrientation] = useState<'portrait' | 'landscape'>('landscape');

  // Drag state for Organize PDF thumbnail grid
  const [dragTileIdx, setDragTileIdx] = useState<number | null>(null);
  const [dragOverTileIdx, setDragOverTileIdx] = useState<number | null>(null);

  // Execution state
  const [status, setStatus] = useState<'idle' | 'processing' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<OutputResult | null>(null);

  // Track latest active file ID for thumbnail cancellation
  const renderRequestRef = useRef(0);
  const resultRef = useRef<OutputResult | null>(null);

  const revokeResultPreviews = (target: OutputResult | null) => {
    target?.imagePreviews?.forEach((item) => URL.revokeObjectURL(item.url));
  };

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    return () => {
      revokeResultPreviews(resultRef.current);
    };
  }, []);

  // Reset transient state when switching between PDF tools
  useEffect(() => {
    renderRequestRef.current += 1;
    revokeResultPreviews(resultRef.current);
    setFiles([]);
    setPages([]);
    setLoadingThumbnails(false);
    setThumbProgress({ done: 0, total: 0 });
    setStatus('idle');
    setProgress(0);
    setRangeError(null);
    setErrorMessage(null);
    setResult(null);
    setMergeOutputName('merged-document.pdf');
    setPageRange('1-3, 5');
    setSplitMode('extract');
    setDragTileIdx(null);
    setDragOverTileIdx(null);
    setExcelSheets([]);
    setSelectedSheetIndex(-1);
    setExcelOrientation('landscape');
  }, [tool.id]);

  const isMultiFileTool =
    tool.id === 'merge-pdf' || tool.id === 'jpg-to-pdf' || tool.id === 'png-to-pdf';
  const isPageGridTool =
    tool.id === 'rotate-pdf' || tool.id === 'remove-pages' || tool.id === 'organize-pdf';
  const isImageExportTool = tool.id === 'pdf-to-jpg' || tool.id === 'pdf-to-png';
  const isImageToPdfTool = tool.id === 'jpg-to-pdf' || tool.id === 'png-to-pdf';
  const isOfficeTool =
    tool.id === 'pdf-to-word' ||
    tool.id === 'pdf-to-excel' ||
    tool.id === 'word-to-pdf' ||
    tool.id === 'excel-to-pdf';
  const needsThumbnails = isPageGridTool || isImageExportTool;

  const activePages = pages.filter((p) => !p.removed);
  const selectedExportPages = pages.filter((p) => p.selected);
  const primaryFile = files[0]?.rawFile;
  const primaryPageCount = files[0]?.pageCount ?? 0;

  const validateSplitRange = (value: string, maxPages: number): string | null => {
    const syntaxErr = validatePageRangeSyntax(value);
    if (syntaxErr) return syntaxErr;
    if (maxPages > 0) {
      try {
        parsePageRange(value, maxPages);
      } catch (err) {
        return getFriendlyError(err, 'Invalid page range.');
      }
    }
    return null;
  };

  // Re-validate range when primary PDF page count changes
  useEffect(() => {
    if (tool.id === 'split-pdf' && splitMode === 'extract' && primaryPageCount > 0) {
      setRangeError(validateSplitRange(pageRange, primaryPageCount));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryPageCount, splitMode, tool.id]);

  // Clear stale result/error when file list changes
  const resetOutput = () => {
    revokeResultPreviews(resultRef.current);
    setResult(null);
    setStatus('idle');
    setProgress(0);
    setErrorMessage(null);
  };

  // Load real thumbnails whenever a single-file tool needing previews receives a new PDF
  const loadThumbnailsForFile = async (file: File) => {
    const requestId = ++renderRequestRef.current;
    setLoadingThumbnails(true);
    setThumbProgress({ done: 0, total: 0 });
    setPages([]);
    setErrorMessage(null);

    try {
      const thumbs = await renderAllThumbnails(file, 0.42, (done, total) => {
        if (renderRequestRef.current === requestId) {
          setThumbProgress({ done, total });
        }
      });

      if (renderRequestRef.current !== requestId) return;

      setPages(
        thumbs.map((t) => ({
          pageNumber: t.pageNumber,
          thumbnailUrl: t.dataUrl,
          rotation: 0,
          removed: false,
          selected: true,
        }))
      );

      // Ensure file entry reflects exact rendered page count
      setFiles((prev) =>
        prev.map((item, idx) =>
          idx === 0 ? { ...item, pageCount: thumbs.length } : item
        )
      );
    } catch (error) {
      if (renderRequestRef.current !== requestId) return;
      setPages([]);
      setErrorMessage(
        getFriendlyError(error, 'Could not generate page previews for this PDF.')
      );
    } finally {
      if (renderRequestRef.current === requestId) {
        setLoadingThumbnails(false);
      }
    }
  };

  const ingestRawFiles = async (incoming: File[]) => {
    resetOutput();
    const mapped: MockSelectedFile[] = [];

    for (let i = 0; i < incoming.length; i++) {
      const raw = incoming[i];
      if (raw.size === 0) {
        setErrorMessage(`"${raw.name}" is empty. Choose a valid file.`);
        continue;
      }

      if (isImageToPdfTool) {
        const isAllowedImage =
          /^image\/(jpeg|jpg|png|webp)$/i.test(raw.type) ||
          /\.(jpe?g|png|webp)$/i.test(raw.name);
        if (!isAllowedImage) {
          setErrorMessage(
            `"${raw.name}" is not a supported image. Please use JPG, PNG, or WebP.`
          );
          continue;
        }
        mapped.push({
          id: `${Date.now()}-${i}-${raw.name}`,
          name: raw.name,
          sizeBytes: raw.size,
          pageCount: 1,
          rawFile: raw,
        });
      } else if (tool.id === 'word-to-pdf') {
        if (/\.doc$/i.test(raw.name)) {
          setErrorMessage('Legacy .doc files are not supported in the browser. Please re-save as .docx.');
          continue;
        }
        if (!/\.docx$/i.test(raw.name)) {
          setErrorMessage(`"${raw.name}" is not a .docx Word document.`);
          continue;
        }
        mapped.push({
          id: `${Date.now()}-${i}-${raw.name}`,
          name: raw.name,
          sizeBytes: raw.size,
          pageCount: 1,
          rawFile: raw,
        });
      } else if (tool.id === 'excel-to-pdf') {
        if (/\.xls$/i.test(raw.name)) {
          setErrorMessage('Legacy binary .xls files are not supported in the browser. Please re-save as .xlsx or .csv.');
          continue;
        }
        if (!/\.(xlsx|csv)$/i.test(raw.name)) {
          setErrorMessage(`"${raw.name}" is not a supported spreadsheet (.xlsx or .csv).`);
          continue;
        }
        try {
          const sheets = await getExcelSheetNames(raw);
          setExcelSheets(sheets);
          setSelectedSheetIndex(-1);
          mapped.push({
            id: `${Date.now()}-${i}-${raw.name}`,
            name: raw.name,
            sizeBytes: raw.size,
            pageCount: Math.max(1, sheets.length),
            rawFile: raw,
          });
        } catch (error) {
          setErrorMessage(getFriendlyError(error, `Could not read "${raw.name}".`));
        }
      } else {
        try {
          const count = await getPdfPageCount(raw);
          mapped.push({
            id: `${Date.now()}-${i}-${raw.name}`,
            name: raw.name,
            sizeBytes: raw.size,
            pageCount: count,
            rawFile: raw,
          });
        } catch (error) {
          setErrorMessage(
            getFriendlyError(error, `Could not read "${raw.name}".`)
          );
        }
      }
    }

    if (mapped.length === 0) return;

    const nextFiles = isMultiFileTool ? [...files, ...mapped] : [mapped[0]];
    setFiles(nextFiles);

    if (tool.id === 'split-pdf' && nextFiles[0]) {
      const count = nextFiles[0].pageCount;
      const defaultRange = count >= 3 ? `1-${Math.min(3, count)}` : `1`;
      setPageRange(defaultRange);
      setRangeError(null);
    }

    if (needsThumbnails && nextFiles[0]?.rawFile) {
      await loadThumbnailsForFile(nextFiles[0].rawFile);
    }
  };

  const handleFilesChange = (next: MockSelectedFile[]) => {
    setFiles(next);
    resetOutput();
    if (next.length === 0) {
      renderRequestRef.current += 1;
      setPages([]);
      setLoadingThumbnails(false);
      setRangeError(null);
    }
  };

  const setPageRotation = (pageNumber: number, angle: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber ? { ...p, rotation: ((angle % 360) + 360) % 360 } : p
      )
    );
    if (status === 'done') setStatus('idle');
  };

  const rotatePageBy = (pageNumber: number, delta: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber
          ? { ...p, rotation: ((p.rotation + delta) % 360 + 360) % 360 }
          : p
      )
    );
    if (status === 'done') setStatus('idle');
  };

  const rotateAll = (delta: number) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        rotation: ((p.rotation + delta) % 360 + 360) % 360,
      }))
    );
    if (status === 'done') setStatus('idle');
  };

  const resetAllRotations = () => {
    setPages((prev) => prev.map((p) => ({ ...p, rotation: 0 })));
    if (status === 'done') setStatus('idle');
  };

  const toggleRemovePage = (pageNumber: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber ? { ...p, removed: !p.removed } : p
      )
    );
    if (status === 'done') setStatus('idle');
  };

  const toggleSelectPage = (pageNumber: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber ? { ...p, selected: !p.selected } : p
      )
    );
    if (status === 'done') setStatus('idle');
  };

  const setAllSelected = (selected: boolean) => {
    setPages((prev) => prev.map((p) => ({ ...p, selected })));
    if (status === 'done') setStatus('idle');
  };

  const moveTile = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    if (status === 'done') setStatus('idle');
  };

  const handleTileDrop = (targetIdx: number) => {
    if (dragTileIdx === null || dragTileIdx === targetIdx) {
      setDragTileIdx(null);
      setDragOverTileIdx(null);
      return;
    }
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(dragTileIdx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
    setDragTileIdx(null);
    setDragOverTileIdx(null);
    if (status === 'done') setStatus('idle');
  };

  const handleRangeChange = (value: string) => {
    setPageRange(value);
    setRangeError(validateSplitRange(value, primaryPageCount));
    if (status === 'done') setStatus('idle');
  };

  const runProcessing = async () => {
    resetOutput();

    const rawFiles = files.map((f) => f.rawFile).filter((f): f is File => Boolean(f));
    if (rawFiles.length === 0) {
      setErrorMessage('Please select or load a file first.');
      return;
    }

    if (tool.id === 'merge-pdf' && rawFiles.length < 2) {
      setErrorMessage('Add at least two PDF files to merge.');
      return;
    }

    if (tool.id === 'split-pdf' && splitMode === 'extract') {
      const err = validateSplitRange(pageRange, primaryPageCount);
      if (err) {
        setRangeError(err);
        setErrorMessage(err);
        return;
      }
    }

    if ((tool.id === 'remove-pages' || tool.id === 'organize-pdf') && activePages.length === 0) {
      setErrorMessage('Keep at least one page before exporting.');
      return;
    }

    if (isImageExportTool && selectedExportPages.length === 0) {
      setErrorMessage('Select at least one page to convert.');
      return;
    }

    setStatus('processing');
    setProgress(20);

    try {
      const totalInputBytes = rawFiles.reduce((acc, f) => acc + f.size, 0);

      if (tool.id === 'merge-pdf') {
        setProgress(45);
        const bytes = await mergePDFs(rawFiles);
        const blob = bytesToBlob(bytes, 'application/pdf');
        const totalPages = files.reduce((sum, f) => sum + f.pageCount, 0);
        setResult({
          blob,
          filename: sanitizeOutputFilename(mergeOutputName, 'merged-document.pdf', '.pdf'),
          mimeType: 'application/pdf',
          originalSize: totalInputBytes,
          outputSize: blob.size,
          pagesProcessed: totalPages,
        });
      } else if (tool.id === 'split-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        setProgress(45);
        if (splitMode === 'zip') {
          const zipBlob = await splitPDFToZip(source);
          setResult({
            blob: zipBlob,
            filename: `${baseName}-split-pages.zip`,
            mimeType: 'application/zip',
            originalSize: source.size,
            outputSize: zipBlob.size,
            pagesProcessed: primaryPageCount,
          });
        } else {
          const indices = parsePageRange(pageRange, primaryPageCount);
          const output = await splitPDF(source, pageRange);
          const blob = bytesToBlob(output, 'application/pdf');
          setResult({
            blob,
            filename: `${baseName}-extracted.pdf`,
            mimeType: 'application/pdf',
            originalSize: source.size,
            outputSize: blob.size,
            pagesProcessed: indices.length,
          });
        }
      } else if (tool.id === 'rotate-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        const rotations: Record<number, number> = {};
        pages.forEach((p) => {
          if (p.rotation !== 0) rotations[p.pageNumber] = p.rotation;
        });
        setProgress(50);
        const bytes = await rotatePDF(source, rotations);
        const blob = bytesToBlob(bytes, 'application/pdf');
        setResult({
          blob,
          filename: `${baseName}-rotated.pdf`,
          mimeType: 'application/pdf',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: pages.length,
        });
      } else if (tool.id === 'remove-pages' || tool.id === 'organize-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        const orderedIndices = activePages.map((p) => p.pageNumber - 1);
        setProgress(50);
        const bytes = await removeOrOrganizePDF(source, orderedIndices);
        const blob = bytesToBlob(bytes, 'application/pdf');
        const suffix = tool.id === 'remove-pages' ? 'cleaned' : 'organized';
        setResult({
          blob,
          filename: `${baseName}-${suffix}.pdf`,
          mimeType: 'application/pdf',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: orderedIndices.length,
        });
      } else if (tool.id === 'compress-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        setProgress(50);
        const { bytes, originalSize, compressedSize } = await compressPDF(source);
        const blob = bytesToBlob(bytes, 'application/pdf');
        setResult({
          blob,
          filename: `${baseName}-optimized.pdf`,
          mimeType: 'application/pdf',
          originalSize,
          outputSize: compressedSize,
          pagesProcessed: primaryPageCount,
        });
      } else if (isImageExportTool) {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        const format: 'image/jpeg' | 'image/png' =
          tool.id === 'pdf-to-png' ? 'image/png' : 'image/jpeg';
        const selectedNumbers = selectedExportPages.map((p) => p.pageNumber);
        setProgress(35);
        const images = await pdfToImages(
          source,
          format,
          jpgQuality / 100,
          selectedNumbers,
          DPI_SCALE[imageDpi]
        );
        setProgress(80);
        const previews = images.map((img) => ({
          name: img.name,
          blob: img.blob,
          url: URL.createObjectURL(img.blob),
        }));

        if (images.length === 1) {
          setResult({
            blob: images[0].blob,
            filename: images[0].name,
            mimeType: format,
            originalSize: source.size,
            outputSize: images[0].blob.size,
            pagesProcessed: 1,
            imagePreviews: previews,
          });
        } else {
          const zipBlob = await bundleImagesToZip(images);
          setResult({
            blob: zipBlob,
            filename: `${baseName}-${tool.id === 'pdf-to-png' ? 'png' : 'jpg'}-images.zip`,
            mimeType: 'application/zip',
            originalSize: source.size,
            outputSize: zipBlob.size,
            pagesProcessed: images.length,
            imagePreviews: previews,
          });
        }
      } else if (isImageToPdfTool) {
        setProgress(50);
        const bytes = await imagesToPDF(rawFiles, {
          pageSize: pageFormat,
          orientation,
          margin: MARGIN_POINTS[margins],
        });
        const blob = bytesToBlob(bytes, 'application/pdf');
        setResult({
          blob,
          filename: `images-to-pdf-${pageFormat.toLowerCase()}.pdf`,
          mimeType: 'application/pdf',
          originalSize: totalInputBytes,
          outputSize: blob.size,
          pagesProcessed: rawFiles.length,
        });
      } else if (tool.id === 'pdf-to-word') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        setProgress(45);
        const { blob, pageCount, paragraphCount } = await pdfToWord(source);
        setResult({
          blob,
          filename: `${baseName}.docx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: pageCount,
          metricLabel: 'Converted Content',
          metricValue: `${paragraphCount} paragraphs · ${formatFileSize(blob.size)}`,
        });
      } else if (tool.id === 'pdf-to-excel') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.pdf$/i, '') || 'document';
        setProgress(45);
        const { blob, rowCount, sheetCount } = await pdfToExcel(source);
        setResult({
          blob,
          filename: `${baseName}.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: sheetCount,
          metricLabel: 'Extracted Data',
          metricValue: `${rowCount} rows · ${sheetCount} ${sheetCount === 1 ? 'sheet' : 'sheets'}`,
        });
      } else if (tool.id === 'word-to-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.docx$/i, '') || 'document';
        setProgress(45);
        const { bytes, pageCount } = await wordToPdf(source);
        const blob = bytesToBlob(bytes, 'application/pdf');
        setResult({
          blob,
          filename: `${baseName}.pdf`,
          mimeType: 'application/pdf',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: pageCount,
        });
      } else if (tool.id === 'excel-to-pdf') {
        const source = rawFiles[0];
        const baseName = source.name.replace(/\.(xlsx|csv)$/i, '') || 'spreadsheet';
        setProgress(45);
        const { bytes, pageCount, sheetsExported } = await excelToPdf(source, {
          orientation: excelOrientation,
          sheetIndex: selectedSheetIndex,
        });
        const blob = bytesToBlob(bytes, 'application/pdf');
        setResult({
          blob,
          filename: `${baseName}.pdf`,
          mimeType: 'application/pdf',
          originalSize: source.size,
          outputSize: blob.size,
          pagesProcessed: pageCount,
          metricLabel: 'Sheets Exported',
          metricValue: `${sheetsExported} ${sheetsExported === 1 ? 'sheet' : 'sheets'} · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
        });
      }

      setProgress(100);
      setStatus('done');
    } catch (error) {
      setStatus('idle');
      setProgress(0);
      setErrorMessage(
        getFriendlyError(error, `Could not complete ${tool.title.toLowerCase()}.`)
      );
    }
  };

  const handleDownloadResult = () => {
    if (!result) return;
    triggerDownload(result.blob, result.filename, result.mimeType);
    onNotify(`Downloaded ${result.filename}`);
  };

  const isActionDisabled =
    loadingThumbnails ||
    files.length === 0 ||
    (tool.id === 'merge-pdf' && files.length < 2) ||
    (tool.id === 'split-pdf' && splitMode === 'extract' && Boolean(rangeError)) ||
    ((tool.id === 'remove-pages' || tool.id === 'organize-pdf') && activePages.length === 0) ||
    (isImageExportTool && selectedExportPages.length === 0);

  const stageSlot = (
    <div className="space-y-6">
      <FileDropzone
        files={files}
        onFilesChange={handleFilesChange}
        onRawFilesSelected={(rawFiles) => {
          void ingestRawFiles(rawFiles);
        }}
        accept={
          isImageToPdfTool
            ? 'image/jpeg,image/jpg,image/png,image/webp'
            : tool.acceptedTypes
        }
        multiple={isMultiFileTool}
        allowReorder={isMultiFileTool}
        helperText={
          isImageToPdfTool
            ? 'Add JPG, PNG, or WebP images and reorder them by dragging or using arrow buttons. Processed locally on your device.'
            : tool.id === 'word-to-pdf'
              ? 'Supported format: .docx Word document (up to 50 MB recommended). Processed locally in your browser.'
              : tool.id === 'excel-to-pdf'
                ? 'Supported formats: .xlsx or .csv spreadsheet (up to 50 MB recommended). Processed locally in your browser.'
                : 'Supported format: .pdf (up to 100 MB recommended). Processed locally in your browser with zero uploads.'
        }
      />

      {/* Thumbnail Loading Indicator */}
      {needsThumbnails && loadingThumbnails && (
        <div className="flex items-center gap-3 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-4 text-xs text-[#9C92A6]">
          <Loader2 className="h-4 w-4 shrink-0 text-[#D4A5FF] motion-safe:animate-spin" aria-hidden="true" />
          <span className="tabular-nums">
            Rendering page previews locally
            {thumbProgress.total > 0
              ? ` (${thumbProgress.done}/${thumbProgress.total})`
              : '…'}
          </span>
        </div>
      )}

      {/* Real Thumbnail Grid for Rotate / Remove / Organize / PDF-to-Image */}
      {needsThumbnails && !loadingThumbnails && pages.length > 0 && (
        <div className="space-y-3 border-t border-[#261F2E] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#ECE5F2]">
                {isImageExportTool ? 'Select Pages to Convert' : 'Interactive Page Preview'}
              </h3>
              <p className="text-xs text-[#9C92A6] tabular-nums">
                {isImageExportTool
                  ? `${selectedExportPages.length} of ${pages.length} pages selected`
                  : `${activePages.length} of ${pages.length} pages kept in export order`}
              </p>
            </div>

            {tool.id === 'rotate-pdf' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[90, 180, 270].map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => rotateAll(angle)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#261F2E] bg-[#1B1622] px-2.5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                  >
                    <RotateCw className="h-3 w-3 text-[#D4A5FF]" aria-hidden="true" />
                    All +{angle}°
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllRotations}
                  className="inline-flex h-8 items-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-xs text-[#9C92A6] hover:text-[#ECE5F2]"
                >
                  Reset
                </button>
              </div>
            )}

            {isImageExportTool && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAllSelected(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#261F2E] bg-[#1B1622] px-2.5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setAllSelected(false)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-xs text-[#9C92A6] hover:text-[#ECE5F2]"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pages.map((tile, idx) => (
              <div
                key={tile.pageNumber}
                draggable={tool.id === 'organize-pdf'}
                onDragStart={() => setDragTileIdx(idx)}
                onDragOver={(e) => {
                  if (tool.id !== 'organize-pdf' || dragTileIdx === null) return;
                  e.preventDefault();
                  setDragOverTileIdx(idx);
                }}
                onDragLeave={() => {
                  if (dragOverTileIdx === idx) setDragOverTileIdx(null);
                }}
                onDrop={(e) => {
                  if (tool.id !== 'organize-pdf') return;
                  e.preventDefault();
                  handleTileDrop(idx);
                }}
                onDragEnd={() => {
                  setDragTileIdx(null);
                  setDragOverTileIdx(null);
                }}
                className={`rounded-lg border p-2.5 transition-colors ${
                  tool.id === 'organize-pdf' ? 'cursor-grab active:cursor-grabbing' : ''
                } ${
                  dragOverTileIdx === idx && dragTileIdx !== idx
                    ? 'border-[#D4A5FF] bg-[#D4A5FF]/10'
                    : tile.removed || (isImageExportTool && !tile.selected)
                    ? 'border-rose-500/35 bg-rose-500/5 opacity-60'
                    : 'border-[#261F2E] bg-[#0B0A0F]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isImageExportTool) toggleSelectPage(tile.pageNumber);
                    else if (tool.id === 'remove-pages') toggleRemovePage(tile.pageNumber);
                    else if (tool.id === 'rotate-pdf') rotatePageBy(tile.pageNumber, 90);
                  }}
                  className={`relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded border border-[#261F2E] bg-white p-1 ${
                    tool.id === 'organize-pdf' ? 'cursor-grab' : 'cursor-pointer'
                  }`}
                  aria-label={`Page ${tile.pageNumber}`}
                >
                  <img
                    src={tile.thumbnailUrl}
                    alt={`Preview of page ${tile.pageNumber}`}
                    className="max-h-full max-w-full object-contain motion-safe:transition-transform motion-safe:duration-200"
                    style={{ transform: `rotate(${tile.rotation}deg)` }}
                    draggable={false}
                  />
                  <span className="absolute left-1.5 top-1.5 rounded bg-[#0B0A0F]/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#ECE5F2] tabular-nums">
                    {tile.pageNumber}
                  </span>
                </button>

                <div className="mt-2 flex flex-col gap-1.5">
                  {tool.id === 'rotate-pdf' && (
                    <>
                      <div className="flex items-center justify-between gap-1">
                        {[90, 180, 270].map((angle) => (
                          <button
                            key={angle}
                            type="button"
                            onClick={() =>
                              setPageRotation(
                                tile.pageNumber,
                                tile.rotation === angle ? 0 : angle
                              )
                            }
                            className={`flex h-7 flex-1 items-center justify-center rounded border text-[10px] font-mono tabular-nums ${
                              tile.rotation === angle
                                ? 'border-[#D4A5FF] bg-[#D4A5FF]/15 text-[#D4A5FF]'
                                : 'border-[#261F2E] bg-[#16121B] text-[#9C92A6] hover:text-[#ECE5F2]'
                            }`}
                          >
                            {angle}°
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {tool.id === 'remove-pages' && (
                    <button
                      type="button"
                      onClick={() => toggleRemovePage(tile.pageNumber)}
                      className={`flex h-8 w-full items-center justify-center gap-1 rounded border text-[11px] font-medium ${
                        tile.removed
                          ? 'border-[#D4A5FF]/50 bg-[#D4A5FF]/10 text-[#D4A5FF]'
                          : 'border-[#261F2E] bg-[#16121B] text-[#9C92A6] hover:text-rose-400'
                      }`}
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      {tile.removed ? 'Restore' : 'Remove'}
                    </button>
                  )}

                  {tool.id === 'organize-pdf' && (
                    <div className="flex w-full items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveTile(idx, -1)}
                        disabled={idx === 0}
                        className="flex h-8 flex-1 items-center justify-center rounded border border-[#261F2E] bg-[#16121B] text-[#ECE5F2] disabled:opacity-35"
                        aria-label={`Move page ${tile.pageNumber} earlier`}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="px-1 font-mono text-[10px] text-[#9C92A6] tabular-nums">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => moveTile(idx, 1)}
                        disabled={idx === pages.length - 1}
                        className="flex h-8 flex-1 items-center justify-center rounded border border-[#261F2E] bg-[#16121B] text-[#ECE5F2] disabled:opacity-35"
                        aria-label={`Move page ${tile.pageNumber} later`}
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {isImageExportTool && (
                    <button
                      type="button"
                      onClick={() => toggleSelectPage(tile.pageNumber)}
                      className={`flex h-8 w-full items-center justify-center gap-1.5 rounded border text-[11px] font-medium ${
                        tile.selected
                          ? 'border-[#D4A5FF]/50 bg-[#D4A5FF]/10 text-[#D4A5FF]'
                          : 'border-[#261F2E] bg-[#16121B] text-[#9C92A6]'
                      }`}
                    >
                      {tile.selected ? (
                        <CheckSquare className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Square className="h-3 w-3" aria-hidden="true" />
                      )}
                      {tile.selected ? 'Included' : 'Skipped'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Honest Client-Side Compression Notice */}
      {tool.id === 'compress-pdf' && (
        <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3.5 text-xs leading-relaxed text-[#9C92A6]">
          Client-side optimization cleans up document metadata and streamlines internal PDF structure to lower file size privately on your device — without uploading anything or reducing image quality.
        </div>
      )}

      {/* Honest Layout-Fidelity Notice for Office Conversions */}
      {isOfficeTool && (
        <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3.5 text-xs leading-relaxed text-[#9C92A6]">
          {tool.id === 'pdf-to-word' &&
            'Extracts selectable text lines, basic headings, and page breaks into an editable .docx file locally. Complex multi-column layouts, embedded graphics, or scanned PDFs (OCR required) will need manual touch-up.'}
          {tool.id === 'pdf-to-excel' &&
            'Groups PDF text items into rows and columns using (x, y) coordinates with one Excel worksheet per page. Heavily stylized or scanned PDFs (OCR required) may need column adjustments.'}
          {tool.id === 'word-to-pdf' &&
            'Parses .docx headings, paragraphs, lists, and tables directly in the browser to generate a clean paginated A4 PDF. Custom desktop fonts, floating shapes, and complex headers may reflow.'}
          {tool.id === 'excel-to-pdf' &&
            'Renders spreadsheet values as paginated vector tables directly in the browser. Formulas are exported as their cached values; charts and macros are not rendered.'}
        </div>
      )}
    </div>
  );

  const settingsSlot = (
    <div className="space-y-4">
      {tool.id === 'merge-pdf' && (
        <div className="space-y-3 text-xs text-[#9C92A6]">
          <p className="leading-relaxed">
            Drag rows or use the up/down arrows on your selected file list to reorder documents before merging.
          </p>
          <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3">
            <label htmlFor="merge-output-name" className="block font-medium text-[#ECE5F2]">
              Output filename
            </label>
            <input
              id="merge-output-name"
              type="text"
              value={mergeOutputName}
              onChange={(e) => setMergeOutputName(e.target.value)}
              className="mt-2 h-9 w-full rounded-md border border-[#261F2E] bg-[#16121B] px-2.5 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            />
          </div>
        </div>
      )}

      {tool.id === 'split-pdf' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0B0A0F] p-1 border border-[#261F2E]">
            <button
              type="button"
              onClick={() => {
                setSplitMode('extract');
                setRangeError(validateSplitRange(pageRange, primaryPageCount));
              }}
              className={`h-9 rounded-md text-xs font-medium ${
                splitMode === 'extract'
                  ? 'bg-[#1B1622] text-[#D4A5FF]'
                  : 'text-[#9C92A6]'
              }`}
            >
              Custom Range
            </button>
            <button
              type="button"
              onClick={() => {
                setSplitMode('zip');
                setRangeError(null);
              }}
              className={`h-9 rounded-md text-xs font-medium ${
                splitMode === 'zip' ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
              }`}
            >
              Every Page ZIP
            </button>
          </div>
          {splitMode === 'extract' ? (
            <div>
              <label
                htmlFor="pdf-split-range"
                className="block text-xs font-medium text-[#ECE5F2]"
              >
                Pages to extract
              </label>
              <input
                id="pdf-split-range"
                type="text"
                value={pageRange}
                onChange={(e) => handleRangeChange(e.target.value)}
                placeholder="1-3, 5, 8-10"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
              {primaryPageCount > 0 && !rangeError && (
                <p className="mt-1.5 text-[11px] text-[#9C92A6] tabular-nums">
                  Valid bounds: 1 to {primaryPageCount}
                </p>
              )}
              {rangeError && (
                <p className="mt-1.5 text-[11px] text-rose-400" role="alert">
                  {rangeError}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#9C92A6]">
              Exports each page of the PDF as its own standalone document bundled inside a single ZIP download.
            </p>
          )}
        </div>
      )}

      {tool.id === 'compress-pdf' && (
        <div className="space-y-3 text-xs text-[#9C92A6]">
          <div className="rounded-lg border border-[#D4A5FF]/35 bg-[#D4A5FF]/5 p-3">
            <p className="font-semibold text-[#ECE5F2]">Structural Optimization</p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed">
              <li>• Rebuilds container to drop orphaned objects</li>
              <li>• Strips title, author, subject &amp; creator metadata</li>
              <li>• Enables PDF object stream compression</li>
            </ul>
          </div>
          {primaryFile && (
            <div className="flex items-center justify-between border-t border-[#261F2E] pt-3">
              <span>Original size</span>
              <span className="font-mono text-[#ECE5F2] tabular-nums">
                {formatFileSize(primaryFile.size)}
              </span>
            </div>
          )}
        </div>
      )}

      {isImageExportTool && (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#ECE5F2]">Render resolution</p>
            <div className="grid grid-cols-2 gap-2">
              {(['150', '300'] as const).map((dpi) => (
                <button
                  key={dpi}
                  type="button"
                  onClick={() => setImageDpi(dpi)}
                  className={`h-10 rounded-lg border font-mono text-xs font-medium tabular-nums ${
                    imageDpi === dpi
                      ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                      : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                  }`}
                >
                  {dpi === '150' ? '150 DPI' : 'High (240 DPI)'}
                </button>
              ))}
            </div>
          </div>

          {tool.id === 'pdf-to-jpg' && (
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="jpg-quality-slider" className="font-medium text-[#ECE5F2]">
                  JPEG Quality
                </label>
                <span className="font-mono text-[#D4A5FF] tabular-nums">{jpgQuality}%</span>
              </div>
              <input
                id="jpg-quality-slider"
                type="range"
                min={50}
                max={100}
                step={5}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(Number(e.target.value))}
                className="mt-2 w-full accent-[#D4A5FF]"
              />
            </div>
          )}

          <p className="text-[11px] text-[#9C92A6] leading-relaxed">
            {selectedExportPages.length <= 1
              ? `Exports a single .${tool.id === 'pdf-to-png' ? 'png' : 'jpg'} image file.`
              : `Bundles ${selectedExportPages.length} rendered pages into a single ZIP archive.`}
          </p>
        </div>
      )}

      {isImageToPdfTool && (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#ECE5F2]">Page format</p>
            <div className="grid grid-cols-2 gap-2">
              {(['A4', 'Letter'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setPageFormat(fmt)}
                  className={`h-9 rounded-lg border text-xs font-medium ${
                    pageFormat === fmt
                      ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                      : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#ECE5F2]">Orientation</p>
            <div className="grid grid-cols-2 gap-2">
              {(['portrait', 'landscape'] as const).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => setOrientation(ori)}
                  className={`h-9 rounded-lg border text-xs font-medium capitalize ${
                    orientation === ori
                      ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                      : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                  }`}
                >
                  {ori}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#ECE5F2]">Margins</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['none', 'small', 'normal'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMargins(m)}
                  className={`h-9 rounded-lg border text-xs font-medium capitalize ${
                    margins === m
                      ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                      : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tool.id === 'excel-to-pdf' && (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#ECE5F2]">Page orientation</p>
            <div className="grid grid-cols-2 gap-2">
              {(['landscape', 'portrait'] as const).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => setExcelOrientation(ori)}
                  className={`h-9 rounded-lg border text-xs font-medium capitalize ${
                    excelOrientation === ori
                      ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                      : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                  }`}
                >
                  {ori}
                </button>
              ))}
            </div>
          </div>

          {excelSheets.length > 0 && (
            <div>
              <label htmlFor="excel-sheet-select" className="block mb-1.5 text-xs font-medium text-[#ECE5F2]">
                Worksheet to export
              </label>
              <select
                id="excel-sheet-select"
                value={selectedSheetIndex}
                onChange={(e) => setSelectedSheetIndex(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              >
                <option value={-1}>All sheets ({excelSheets.length})</option>
                {excelSheets.map((name, idx) => (
                  <option key={`${name}-${idx}`} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {(tool.id === 'pdf-to-word' || tool.id === 'pdf-to-excel' || tool.id === 'word-to-pdf') && (
        <div className="space-y-3 text-xs text-[#9C92A6]">
          <div className="rounded-lg border border-[#D4A5FF]/35 bg-[#D4A5FF]/5 p-3">
            <p className="font-semibold text-[#ECE5F2]">Local Conversion Engine</p>
            <p className="mt-1.5 text-[11px] leading-relaxed">
              {tool.id === 'pdf-to-word'
                ? 'Outputs an editable .docx document built with the browser-side docx generator.'
                : tool.id === 'pdf-to-excel'
                  ? 'Exports a multi-sheet .xlsx workbook using coordinate-based row and column grouping.'
                  : 'Converts .docx structure via mammoth into a clean multi-page A4 PDF.'}
            </p>
          </div>
          {primaryFile && (
            <div className="flex items-center justify-between border-t border-[#261F2E] pt-3">
              <span>Input size</span>
              <span className="font-mono text-[#ECE5F2] tabular-nums">
                {formatFileSize(primaryFile.size)}
              </span>
            </div>
          )}
        </div>
      )}

      {isPageGridTool && (
        <div className="space-y-3 text-xs text-[#9C92A6]">
          <div className="flex items-center justify-between border-b border-[#261F2E] pb-2">
            <span>Pages included</span>
            <span className="font-mono text-[#ECE5F2] tabular-nums">
              {activePages.length}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-[#261F2E] pb-2">
            <span className="shrink-0">Export sequence</span>
            <span className="font-mono text-[#D4A5FF] tabular-nums text-right truncate">
              {activePages.length > 0
                ? activePages.map((p) => p.pageNumber).join(', ')
                : 'None'}
            </span>
          </div>
          {tool.id === 'rotate-pdf' && (
            <div className="flex items-center justify-between border-b border-[#261F2E] pb-2">
              <span>Rotated pages</span>
              <span className="font-mono text-[#ECE5F2] tabular-nums">
                {pages.filter((p) => p.rotation !== 0).length}
              </span>
            </div>
          )}
          <p className="leading-relaxed">
            {tool.id === 'organize-pdf'
              ? 'Drag page cards or use the arrow buttons to set your exact output order.'
              : 'Changes apply locally when you rebuild the PDF binary below.'}
          </p>
        </div>
      )}
    </div>
  );

  const compressionDelta =
    result && result.originalSize > 0
      ? ((result.originalSize - result.outputSize) / result.originalSize) * 100
      : 0;

  return (
    <ToolPageLayout
      breadcrumbs={[
        { label: 'Home', path: '/' },
        { label: 'PDF Tools', path: '/pdf-tools' },
        { label: tool.title },
      ]}
      title={tool.title}
      description={tool.description}
      privacyLabel={tool.privacyLabel}
      onNavigate={onNavigate}
      stageSlot={stageSlot}
      settingsSlot={settingsSlot}
      primaryActionLabel={tool.title}
      processingButtonLabel={`Running ${tool.title}…`}
      primaryActionDisabled={isActionDisabled}
      onPrimaryAction={() => {
        void runProcessing();
      }}
      processingStatus={status}
      processingProgress={progress}
      processingLabel={`Processing ${tool.title.toLowerCase()} on your device`}
      processingDescription="Running 100% inside your browser memory with zero uploads."
      processingDoneTitle={`${tool.title} ready to download`}
      processingDoneDescription="Your file was generated locally in your browser. Click download to save it."
      errorMessage={errorMessage}
      sidebarNote="Private & fast: your files stay on your device and are never uploaded."
      resultTitle="File Ready"
      resultSubtitle={
        result
          ? `${result.filename} · Processed on your device`
          : 'Ready to download.'
      }
      downloadLabel={
        result?.mimeType === 'application/zip' ? 'Download ZIP' : 'Download File'
      }
      onReset={resetOutput}
      onDownload={handleDownloadResult}
      resultSlot={
        result && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4">
                <p className="text-xs text-[#9C92A6]">Output File</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#ECE5F2] truncate">
                  {result.filename}
                </p>
              </div>
              <div className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4">
                <p className="text-xs text-[#9C92A6]">
                  {result.metricLabel
                    ? result.metricLabel
                    : tool.id === 'compress-pdf'
                      ? 'Before → After'
                      : 'Pages Processed'}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#D4A5FF] tabular-nums">
                  {result.metricValue
                    ? result.metricValue
                    : tool.id === 'compress-pdf'
                      ? `${formatFileSize(result.originalSize)} → ${formatFileSize(result.outputSize)} (${
                          compressionDelta >= 0
                            ? `-${compressionDelta.toFixed(1)}%`
                            : `+${Math.abs(compressionDelta).toFixed(1)}%`
                        })`
                      : `${result.pagesProcessed} ${result.pagesProcessed === 1 ? 'page' : 'pages'} · ${formatFileSize(
                          result.outputSize
                        )}`}
                </p>
              </div>
              <div className="rounded-lg border border-[#261F2E] bg-[#16121B] p-4">
                <p className="text-xs text-[#9C92A6]">Execution Domain</p>
                <p className="mt-1 text-sm font-semibold text-[#ECE5F2]">
                  Processed on your device
                </p>
              </div>
            </div>

            {/* Individual Image Previews for PDF-to-JPG / PDF-to-PNG */}
            {result.imagePreviews && result.imagePreviews.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2">
                {result.imagePreviews.map((img) => (
                  <div
                    key={img.name}
                    className="rounded-lg border border-[#261F2E] bg-[#16121B] p-2"
                  >
                    <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded bg-white">
                      <img
                        src={img.url}
                        alt={img.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerDownload(img.blob, img.name, result.mimeType);
                        onNotify(`Downloaded ${img.name}`);
                      }}
                      className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1 rounded border border-[#261F2E] bg-[#0B0A0F] px-2 text-[11px] font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                    >
                      <Download className="h-3 w-3 text-[#D4A5FF]" aria-hidden="true" />
                      <span className="truncate">{img.name}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      }
    />
  );
}
