import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FileText, GripVertical, Image as ImageIcon, Trash2, UploadCloud } from 'lucide-react';

export interface MockSelectedFile {
  id: string;
  name: string;
  sizeBytes: number;
  pageCount: number;
  rawFile?: File;
}

interface FileDropzoneProps {
  files: MockSelectedFile[];
  onFilesChange: (files: MockSelectedFile[]) => void;
  accept?: string;
  multiple?: boolean;
  allowReorder?: boolean;
  onRawFilesSelected?: (rawFiles: File[]) => void;
  helperText?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileDropzone({
  files,
  onFilesChange,
  accept = 'application/pdf',
  multiple = true,
  allowReorder = false,
  onRawFilesSelected,
  helperText = 'Drop your PDF here or click to browse. Files stay on your device.',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const convertBrowserFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const rawArray = Array.from(fileList);
    if (onRawFilesSelected) {
      onRawFilesSelected(multiple ? rawArray : [rawArray[0]]);
      return;
    }
    const mapped: MockSelectedFile[] = rawArray.map((f, index) => ({
      id: `${Date.now()}-${index}-${f.name}`,
      name: f.name,
      sizeBytes: f.size,
      pageCount: f.type.startsWith('image/')
        ? 1
        : Math.max(1, Math.min(24, Math.round((f.size || 300_000) / 140_000))),
      rawFile: f,
    }));
    onFilesChange(multiple ? [...files, ...mapped] : [mapped[0]]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    convertBrowserFiles(e.dataTransfer.files);
  };

  const handleRemove = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const moveFile = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= files.length) return;
    const clone = [...files];
    const [item] = clone.splice(index, 1);
    clone.splice(nextIdx, 0, item);
    onFilesChange(clone);
  };

  const handleItemDrop = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const clone = [...files];
    const [item] = clone.splice(dragIndex, 1);
    clone.splice(targetIdx, 0, item);
    onFilesChange(clone);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload files by clicking or dragging and dropping"
        className={`group flex min-h-[210px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-10 text-center transition-all motion-safe:duration-200 ${
          isDragging
            ? 'dropzone-drag-active bg-[#D4A5FF]/10'
            : 'border-[rgba(212,165,255,0.22)] bg-[#0B0A0F]/65 hover:border-[#D4A5FF]/50 hover:bg-[#1B1622]/65'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            convertBrowserFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
          tabIndex={-1}
        />

        <span
          className={`flex h-12 w-12 items-center justify-center rounded-xl border transition-all duration-200 ${
            isDragging
              ? 'border-[#D4A5FF]/60 bg-[#D4A5FF]/18 text-[#D4A5FF] scale-105'
              : 'border-[rgba(212,165,255,0.16)] bg-[#16121B] text-[#D4A5FF] group-hover:border-[#D4A5FF]/45 group-hover:-translate-y-0.5'
          }`}
        >
          <UploadCloud className="h-6 w-6" aria-hidden="true" />
        </span>

        <p className="mt-4 font-display text-base font-semibold text-[#ECE5F2]">
          {isDragging ? 'Release to add files' : 'Drop your files here, or click to select'}
        </p>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9C92A6]">
          {helperText}
        </p>

        <div className="mt-5 flex items-center justify-center">
          <span className="btn-tactile inline-flex h-10 items-center justify-center rounded-xl bg-[#1B1622] border border-[rgba(212,165,255,0.18)] px-5 text-xs font-semibold text-[#ECE5F2] group-hover:border-[#D4A5FF]/45 group-hover:bg-[#D4A5FF]/10">
            Browse Files
          </span>
        </div>
      </div>

      {/* Selected File Queue */}
      {files.length > 0 && (
        <div className="animate-accordion-reveal rounded-xl border border-[rgba(212,165,255,0.12)] bg-[#0B0A0F]/65 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#261F2E] px-4 py-2.5 text-xs">
            <span className="font-medium text-[#ECE5F2] tabular-nums">
              {files.length} {files.length === 1 ? 'file selected' : 'files selected'}
            </span>
            <button
              type="button"
              onClick={() => onFilesChange([])}
              className="text-[#9C92A6] hover:text-rose-400 transition-colors"
            >
              Clear all
            </button>
          </div>
          <ul className="divide-y divide-[#261F2E]">
            {files.map((file, idx) => {
              const isImage =
                /\.(jpe?g|png|webp)$/i.test(file.name) ||
                Boolean(file.rawFile?.type?.startsWith('image/'));
              return (
                <li
                  key={file.id}
                  draggable={allowReorder && files.length > 1}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    if (!allowReorder || dragIndex === null) return;
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    if (!allowReorder) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleItemDrop(idx);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors ${
                    allowReorder && files.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${
                    dragOverIndex === idx && dragIndex !== idx
                      ? 'bg-[#D4A5FF]/12'
                      : dragIndex === idx
                      ? 'opacity-50'
                      : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {allowReorder && files.length > 1 && (
                      <GripVertical
                        className="h-4 w-4 shrink-0 text-[#9C92A6]/70"
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#261F2E] bg-[#16121B] text-[#D4A5FF]">
                      {isImage ? (
                        <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#ECE5F2]">{file.name}</p>
                      <p className="font-mono text-[11px] text-[#9C92A6] tabular-nums">
                        {formatBytes(file.sizeBytes)}
                        {!isImage &&
                          ` · ${file.pageCount} ${file.pageCount === 1 ? 'page' : 'pages'}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {allowReorder && files.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveFile(idx, -1)}
                          disabled={idx === 0}
                          className="btn-tactile flex h-8 w-8 items-center justify-center rounded-md border border-[#261F2E] text-[#9C92A6] hover:text-[#ECE5F2] hover:border-[#D4A5FF]/35 disabled:opacity-35"
                          aria-label={`Move ${file.name} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveFile(idx, 1)}
                          disabled={idx === files.length - 1}
                          className="btn-tactile flex h-8 w-8 items-center justify-center rounded-md border border-[#261F2E] text-[#9C92A6] hover:text-[#ECE5F2] hover:border-[#D4A5FF]/35 disabled:opacity-35"
                          aria-label={`Move ${file.name} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemove(file.id)}
                      className="btn-tactile flex h-8 w-8 items-center justify-center rounded-md text-[#9C92A6] hover:bg-rose-500/10 hover:text-rose-400"
                      aria-label={`Remove ${file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
