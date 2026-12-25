import { useState } from 'react';
import { ArrowRight, Lock, Search } from 'lucide-react';
import {
  CATEGORY_META,
  getToolsByCategory,
  type ToolCategory,
} from '../../data/tools';
import type { FeatureFlagEntry } from '../../lib/account/store';
import { ToolIcon } from '../shared/ToolIcon';
import { PrivacyBadge } from '../tools/PrivacyBadge';

interface CategoryDirectoryViewProps {
  category: ToolCategory;
  onNavigate: (path: string) => void;
  featureFlags?: FeatureFlagEntry[];
}

function handleCardGlowMove(e: React.MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
}

export function CategoryDirectoryView({
  category,
  onNavigate,
  featureFlags = [],
}: CategoryDirectoryViewProps) {
  const flagMap = new Map(featureFlags.map((f) => [f.toolId, f]));
  const [filter, setFilter] = useState('');
  const meta = CATEGORY_META[category];
  const tools = getToolsByCategory(category);

  const visibleTools = tools.filter((tool) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      tool.title.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q) ||
      tool.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[rgba(212,165,255,0.10)] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#9C92A6]">
            Home / {meta.title}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#ECE5F2]">
            {meta.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9C92A6] sm:text-base">
            {meta.description}
          </p>
        </div>
        <PrivacyBadge label={meta.privacyLabel} />
      </div>

      {/* Directory Search Filter */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex h-11 w-full max-w-sm items-center gap-2.5 rounded-full border border-[rgba(212,165,255,0.12)] bg-[#16121B] px-4 focus-within:border-[#D4A5FF]/50 focus-within:shadow-[0_0_20px_-8px_rgba(212,165,255,0.45)] transition-all">
          <Search className="h-4 w-4 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`Filter ${meta.title.toLowerCase()}…`}
            className="w-full min-w-0 bg-transparent text-sm text-[#ECE5F2] placeholder:text-[#9C92A6] focus:outline-none"
          />
        </div>
        <p className="text-xs text-[#9C92A6] tabular-nums">
          Showing {visibleTools.length} of {tools.length} tools
        </p>
      </div>

      {visibleTools.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] p-10 text-center">
          <p className="text-sm font-medium text-[#ECE5F2]">
            No tools matched “{filter}”
          </p>
          <button
            type="button"
            onClick={() => setFilter('')}
            className="mt-3 text-xs font-semibold text-[#D4A5FF] hover:underline"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTools.map((tool, idx) => {
            const flag = flagMap.get(tool.id);
            const isPaid = flag?.accessLevel === 'PAID';
            const isPaused = flag?.enabled === false;
            return (
              <button
                key={tool.id}
                type="button"
                onMouseMove={handleCardGlowMove}
                onClick={() => onNavigate(tool.route)}
                style={{ '--stagger-i': idx } as React.CSSProperties}
                className="card-chromatic animate-card-stagger group flex flex-col justify-between rounded-2xl p-5 text-left"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(212,165,255,0.14)] bg-[#0B0A0F] ${
                        meta.accent === 'purple' ? 'text-[#E288B8]' : 'text-[#D4A5FF]'
                      }`}
                    >
                      <ToolIcon name={tool.iconName} className="h-4.5 w-4.5" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isPaused ? (
                        <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                          Paused
                        </span>
                      ) : isPaid ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#E288B8]/40 bg-[#E288B8]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F0A5D6]">
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          PRO
                        </span>
                      ) : null}
                      <span className="font-mono text-[11px] text-[#9C92A6] tabular-nums">
                        {tool.creditCost ? `${tool.creditCost} credits` : tool.runtimeLabel}
                      </span>
                    </div>
                  </div>
                  <h2 className="mt-4 font-display text-base font-semibold text-[#ECE5F2]">
                    {tool.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9C92A6]">
                    {tool.description}
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-[#D4A5FF] group-hover:text-[#F0A5D6] transition-colors">
                  <span>{isPaid ? 'View PRO tool' : 'Open tool'}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 motion-safe:transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
