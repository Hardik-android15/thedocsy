import { CheckCircle2, Info, ShieldAlert } from 'lucide-react';

interface ConsentBannerProps {
  accepted: boolean;
  onToggleAccepted: (next: boolean) => void;
  creditCost: number;
  showLegalDisclaimer?: boolean;
}

export function ConsentBanner({
  accepted,
  onToggleAccepted,
  creditCost,
  showLegalDisclaimer = false,
}: ConsentBannerProps) {
  return (
    <div className="space-y-3">
      <div
        className={`rounded-xl border p-4 transition-colors ${
          accepted
            ? 'border-[#D4A5FF]/35 bg-[#16121B]'
            : 'border-[#E288B8]/35 bg-[#16121B] ambient-glow-ai'
        }`}
        role="region"
        aria-label="External AI processing consent"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {accepted ? (
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-[#D4A5FF]"
                aria-hidden="true"
              />
            ) : (
              <Info
                className="mt-0.5 h-5 w-5 shrink-0 text-[#E288B8]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm font-semibold text-[#ECE5F2]">
                {accepted
                  ? 'Ready to analyze securely'
                  : 'Permission required before AI analysis'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#9C92A6]">
                Your file stays on-device. Only extracted text is processed securely when you run this tool (estimated cost:{' '}
                <span className="font-mono text-[#D4A5FF] tabular-nums">
                  {creditCost} {creditCost === 1 ? 'credit' : 'credits'}
                </span>
                ). Please avoid uploading passwords or sensitive banking credentials.
              </p>
            </div>
          </div>

          <div className="shrink-0 pl-8 sm:pl-0">
            {accepted ? (
              <button
                type="button"
                onClick={() => onToggleAccepted(false)}
                className="btn-tactile inline-flex h-10 items-center justify-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-xs font-medium text-[#9C92A6] hover:border-[#D4A5FF]/40 hover:text-[#ECE5F2]"
              >
                Pause Access
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleAccepted(true)}
                className="btn-mauve-primary inline-flex h-10 items-center justify-center rounded-lg px-4 text-xs font-semibold"
              >
                Allow &amp; Continue
              </button>
            )}
          </div>
        </div>
      </div>

      {showLegalDisclaimer && (
        <div
          className="flex items-start gap-3 rounded-xl border border-[#F0A5D6]/30 bg-[#E288B8]/10 p-4 text-xs text-[#F0A5D6]"
          role="note"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E288B8]" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#ECE5F2]">
              Informational output only. Not legal advice.
            </strong>{' '}
            Contract Analyzer highlights clauses, renewal windows, and obligations for review
            assistance. Always consult a qualified attorney before signing or disputing an
            agreement.
          </p>
        </div>
      )}
    </div>
  );
}
