import { CheckCircle2 } from 'lucide-react';

interface ProcessingStatusProps {
  status: 'idle' | 'processing' | 'done';
  progress: number;
  label?: string;
  doneTitle?: string;
  doneDescription?: string;
  processingDescription?: string;
}

export function ProcessingStatus({
  status,
  progress,
  label = 'Preparing document preview',
  doneTitle = 'Preview ready for review',
  doneDescription = 'Document ready for download.',
  processingDescription = 'Processing locally inside your browser.',
}: ProcessingStatusProps) {
  if (status === 'idle') return null;

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className="animate-accordion-reveal relative overflow-hidden rounded-2xl border border-[rgba(212,165,255,0.16)] bg-[#16121B] p-4 sm:p-5"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {status === 'done' ? (
            <CheckCircle2
              className="h-5 w-5 shrink-0 text-[#D4A5FF]"
              aria-hidden="true"
            />
          ) : (
            /* Branded Mini Scanning PDF Indicator */
            <span
              aria-hidden="true"
              className="relative flex h-6 w-5 shrink-0 overflow-hidden rounded border border-[#D4A5FF]/40 bg-[#1B1622]"
            >
              <span className="m-1 block h-0.5 w-3 rounded-full bg-[#ECE5F2]/25" />
              <span
                className="hero-scan-beam pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, transparent, #D4A5FF, #E288B8, transparent)',
                }}
              />
            </span>
          )}
          <span className="truncate text-sm font-medium text-[#ECE5F2]">
            {status === 'done' ? doneTitle : label}
          </span>
        </div>
        <span className="font-mono text-xs font-medium text-[#D4A5FF] tabular-nums shrink-0">
          {clamped}%
        </span>
      </div>

      <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-[#0B0A0F] border border-[#261F2E]">
        <div
          className="relative h-full overflow-hidden rounded-full motion-safe:transition-[width] motion-safe:duration-300"
          style={{
            width: `${clamped}%`,
            backgroundImage: 'linear-gradient(90deg, #D4A5FF 0%, #E288B8 100%)',
          }}
        >
          {status === 'processing' && (
            <span
              aria-hidden="true"
              className="skeleton-mauve absolute inset-0 border-0 opacity-60"
              style={{ backgroundColor: 'transparent' }}
            />
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-[#9C92A6]">
        {status === 'done' ? doneDescription : processingDescription}
      </p>
    </div>
  );
}
