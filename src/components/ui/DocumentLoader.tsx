interface DocumentScanLoaderProps {
  label?: string;
  showSkeletonGrid?: boolean;
}

/**
 * TheDocsy-branded PDF page-stack + scanning line loader.
 * Animates only GPU-friendly transform/opacity and respects prefers-reduced-motion.
 */
export function DocumentScanLoader({
  label = 'Preparing workspace…',
  showSkeletonGrid = false,
}: DocumentScanLoaderProps) {
  return (
    <div
      className="mx-auto flex min-h-[46vh] max-w-7xl flex-col items-center justify-center px-4 py-14 sm:px-6 lg:px-8"
      role="status"
      aria-live="polite"
    >
      <div className="glass-mauve flex flex-col items-center rounded-2xl px-8 py-7 shadow-2xl">
        {/* Stacked PDF Page Outline with Moving Horizontal Scan Line */}
        <div className="relative h-16 w-14" aria-hidden="true">
          <div className="absolute -left-1.5 top-1.5 h-14 w-12 -rotate-6 rounded-lg border border-[rgba(212,165,255,0.14)] bg-[#120F16]" />
          <div className="absolute left-0 top-0 h-14 w-12 overflow-hidden rounded-lg border border-[#D4A5FF]/35 bg-[#1B1622] p-2 shadow-[0_8px_24px_-12px_rgba(212,165,255,0.5)]">
            <div className="space-y-1.5 pt-1">
              <span className="block h-1 w-6 rounded-full bg-[#D4A5FF]/45" />
              <span className="block h-1 w-8 rounded-full bg-[#ECE5F2]/20" />
              <span className="block h-1 w-7 rounded-full bg-[#ECE5F2]/16" />
              <span className="block h-1 w-5 rounded-full bg-[#E288B8]/30" />
            </div>
            {/* Animated horizontal scan beam */}
            <span
              className="mini-doc-scan pointer-events-none absolute inset-x-0 top-1 h-[2px] shadow-[0_0_12px_rgba(212,165,255,0.85)]"
              style={{
                backgroundImage: 'linear-gradient(90deg, transparent, #D4A5FF 30%, #E288B8 70%, transparent)',
              }}
            />
          </div>
        </div>

        <p className="mt-4 text-xs font-medium tracking-wide text-[#9C92A6]">
          {label}
        </p>
      </div>

      {showSkeletonGrid && (
        <div
          className="mt-8 grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3"
          aria-hidden="true"
        >
          <div className="skeleton-mauve h-28 rounded-2xl p-4 sm:col-span-2">
            <div className="h-3 w-32 rounded-full bg-[#ECE5F2]/10" />
            <div className="mt-3 h-2.5 w-3/4 rounded-full bg-[#9C92A6]/12" />
            <div className="mt-2 h-2.5 w-1/2 rounded-full bg-[#9C92A6]/10" />
          </div>
          <div className="skeleton-mauve h-28 rounded-2xl p-4">
            <div className="h-3 w-20 rounded-full bg-[#D4A5FF]/15" />
            <div className="mt-4 h-8 w-full rounded-xl bg-[#ECE5F2]/8" />
          </div>
        </div>
      )}
    </div>
  );
}
