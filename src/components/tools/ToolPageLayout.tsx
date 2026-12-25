import type { ReactNode } from 'react';
import { AlertCircle, ChevronRight, Download, RotateCcw } from 'lucide-react';
import type { PrivacyLabel } from '../../data/tools';
import { PrivacyBadge } from './PrivacyBadge';
import { ProcessingStatus } from './ProcessingStatus';

interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface ToolPageLayoutProps {
  breadcrumbs: BreadcrumbItem[];
  title: string;
  description: string;
  privacyLabel: PrivacyLabel;
  onNavigate: (path: string) => void;
  bannerSlot?: ReactNode;
  stageSlot: ReactNode;
  settingsSlot?: ReactNode;
  primaryActionLabel?: string;
  primaryActionDisabled?: boolean;
  onPrimaryAction?: () => void;
  processingStatus?: 'idle' | 'processing' | 'done';
  processingProgress?: number;
  processingLabel?: string;
  processingButtonLabel?: string;
  processingDoneTitle?: string;
  processingDoneDescription?: string;
  processingDescription?: string;
  resultSlot?: ReactNode;
  resultActionsSlot?: ReactNode;
  resultTitle?: string;
  resultSubtitle?: string;
  downloadLabel?: string;
  errorMessage?: string | null;
  onDownload?: () => void;
  onReset?: () => void;
  sidebarNote?: string;
}

export function ToolPageLayout({
  breadcrumbs,
  title,
  description,
  privacyLabel,
  onNavigate,
  bannerSlot,
  stageSlot,
  settingsSlot,
  primaryActionLabel,
  primaryActionDisabled = false,
  onPrimaryAction,
  processingStatus = 'idle',
  processingProgress = 0,
  processingLabel,
  processingButtonLabel = 'Processing preview…',
  processingDoneTitle,
  processingDoneDescription,
  processingDescription,
  resultSlot,
  resultActionsSlot,
  resultTitle = 'Output Preview',
  resultSubtitle = 'Processed output ready for download.',
  downloadLabel = 'Download Output',
  errorMessage,
  onDownload,
  onReset,
  sidebarNote,
}: ToolPageLayoutProps) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Tier 1: Breadcrumb + Header + PrivacyBadge */}
      <nav aria-label="Breadcrumb" className="mb-5">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#9C92A6]">
          {breadcrumbs.map((crumb, idx) => (
            <li key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              {crumb.path ? (
                <button
                  type="button"
                  onClick={() => onNavigate(crumb.path!)}
                  className="hover:text-[#D4A5FF] transition-colors truncate max-w-[160px]"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className="text-[#ECE5F2] font-medium truncate max-w-[200px]">
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <div className="tool-header-sweep flex flex-col gap-4 border-b border-[rgba(212,165,255,0.10)] pb-6 pt-3 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl [text-wrap:balance]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9C92A6] sm:text-base">
            {description}
          </p>
        </div>
        <div className="shrink-0">
          <PrivacyBadge label={privacyLabel} />
        </div>
      </div>

      {bannerSlot && <div className="mt-6">{bannerSlot}</div>}

      {/* Tier 2: Action Stage + Optional Settings Panel */}
      <div
        className={`mt-6 grid grid-cols-1 gap-6 ${
          settingsSlot ? 'lg:grid-cols-12' : ''
        }`}
      >
        <div
          className={`relative min-w-0 overflow-hidden rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] p-4 sm:p-6 ${
            settingsSlot ? 'lg:col-span-8' : ''
          }`}
        >
          {processingStatus === 'processing' && (
            <div
              aria-hidden="true"
              className="stage-scan-beam pointer-events-none absolute inset-x-0 top-0 z-10 h-10"
              style={{
                background:
                  'linear-gradient(180deg, rgba(212,165,255,0) 0%, rgba(212,165,255,0.10) 65%, rgba(226,136,184,0.22) 100%)',
              }}
            />
          )}
          {stageSlot}
        </div>

        {settingsSlot && (
          <aside className="min-w-0 rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] p-4 sm:p-6 lg:col-span-4 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                Options &amp; Settings
              </h2>
              {settingsSlot}
            </div>

            <div className="space-y-3 pt-4 border-t border-[#261F2E]">
              {primaryActionLabel && onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  disabled={primaryActionDisabled || processingStatus === 'processing'}
                  className="btn-mauve-primary flex min-h-[44px] w-full items-center justify-center rounded-xl px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {processingStatus === 'processing' ? processingButtonLabel : primaryActionLabel}
                </button>
              )}
              {sidebarNote && (
                <p className="text-[11px] leading-relaxed text-[#9C92A6]">
                  {sidebarNote}
                </p>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <p className="leading-relaxed">{errorMessage}</p>
        </div>
      )}

      {/* Processing Progress */}
      {processingStatus !== 'idle' && (
        <div className="mt-6">
          <ProcessingStatus
            status={processingStatus}
            progress={processingProgress}
            label={processingLabel}
            doneTitle={processingDoneTitle}
            doneDescription={processingDoneDescription}
            processingDescription={processingDescription}
          />
        </div>
      )}

      {/* Tier 3: Result Preview & Download Drawer */}
      {processingStatus === 'done' && resultSlot && (
        <section
          aria-label="Result preview"
          className="animate-accordion-reveal mt-6 overflow-hidden rounded-2xl border border-[#D4A5FF]/30 bg-[#1B1622]"
        >
          <div className="flex flex-col gap-3 border-b border-[#261F2E] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                {resultTitle}
              </h2>
              <p className="text-xs text-[#9C92A6]">
                {resultSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onReset && (
                <button
                  type="button"
                  onClick={onReset}
                  className="btn-tactile inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3.5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Start Over
                </button>
              )}
              {resultActionsSlot}
              {onDownload && (
                <button
                  type="button"
                  onClick={onDownload}
                  className="btn-mauve-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {downloadLabel}
                </button>
              )}
            </div>
          </div>
          <div className="p-4 sm:p-6">{resultSlot}</div>
        </section>
      )}
    </div>
  );
}
