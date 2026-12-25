import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CornerDownLeft, Lock, Search, X } from 'lucide-react';
import { ALL_TOOLS, type ToolCategory, type ToolDefinition } from '../../data/tools';
import type { FeatureFlagEntry } from '../../lib/account/store';
import { ToolIcon } from '../shared/ToolIcon';

interface CommandPaletteProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelectRoute: (route: string) => void;
  featureFlags?: FeatureFlagEntry[];
}

const STATIC_ROUTES: Array<{
  title: string;
  description: string;
  route: string;
  categoryLabel: string;
  keywords: string[];
}> = [
  {
    title: 'Home',
    description: 'Return to the workspace landing overview.',
    route: '/',
    categoryLabel: 'Page',
    keywords: ['home', 'start', 'landing'],
  },
  {
    title: 'Pricing',
    description: 'Compare Free, Starter (₹49), Pro (₹99/mo), and Business (₹299).',
    route: '/pricing',
    categoryLabel: 'Page',
    keywords: ['plans', 'cost', 'inr', 'billing', 'upgrade'],
  },
  {
    title: 'Account Profile',
    description: 'Manage your workspace profile and saved preferences.',
    route: '/account/profile',
    categoryLabel: 'Account',
    keywords: ['profile', 'settings', 'account', 'user'],
  },
  {
    title: 'Saved Documents',
    description: 'View saved document records stored in your account.',
    route: '/account/saved-documents',
    categoryLabel: 'Account',
    keywords: ['saved', 'files', 'library', 'documents'],
  },
  {
    title: 'Help & FAQ',
    description: 'Read answers on browser privacy, AI consent, and GST math.',
    route: '/#faq',
    categoryLabel: 'Help',
    keywords: ['faq', 'help', 'support', 'privacy', 'questions'],
  },
];

const FILTER_OPTIONS: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pdf-tools', label: 'PDF Tools' },
  { id: 'ai', label: 'AI Workspace' },
  { id: 'business', label: 'Business' },
  { id: 'creative-lab', label: 'Creative Lab' },
];

export function CommandPalette({
  open,
  initialQuery = '',
  onClose,
  onSelectRoute,
  featureFlags = [],
}: CommandPaletteProps) {
  const flagMap = useMemo(
    () => new Map(featureFlags.map((f) => [f.toolId, f])),
    [featureFlags]
  );
  const [query, setQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ToolCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setActiveIndex(0);
      setCategoryFilter('all');
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open, initialQuery]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchingTools: Array<{
      id: string;
      title: string;
      description: string;
      route: string;
      categoryLabel: string;
      privacyLabel?: string;
      iconName?: string;
      tool?: ToolDefinition;
    }> = ALL_TOOLS.filter((tool) => {
      if (categoryFilter !== 'all' && tool.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        tool.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    }).map((tool) => ({
      id: tool.id,
      title: tool.title,
      description: tool.description,
      route: tool.route,
      categoryLabel: tool.categoryLabel,
      privacyLabel: tool.privacyLabel,
      iconName: tool.iconName,
      tool,
    }));

    const matchingPages: Array<{
      id: string;
      title: string;
      description: string;
      route: string;
      categoryLabel: string;
      privacyLabel?: string;
      iconName?: string;
      tool?: ToolDefinition;
    }> =
      categoryFilter === 'all' && q.length > 0
        ? STATIC_ROUTES.filter(
            (page) =>
              page.title.toLowerCase().includes(q) ||
              page.description.toLowerCase().includes(q) ||
              page.keywords.some((kw) => kw.toLowerCase().includes(q))
          ).map((page) => ({
            id: `page-${page.route}`,
            title: page.title,
            description: page.description,
            route: page.route,
            categoryLabel: page.categoryLabel,
          }))
        : [];

    return [...matchingTools, ...matchingPages];
  }, [query, categoryFilter]);

  useEffect(() => {
    if (activeIndex >= results.length) {
      setActiveIndex(0);
    }
  }, [results.length, activeIndex]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        onSelectRoute(results[activeIndex].route);
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, results, activeIndex, onClose, onSelectRoute]);

  if (!open) return null;

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-start justify-center bg-[#0B0A0F]/82 px-3 pt-16 sm:pt-24 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Universal command search"
      onClick={onClose}
    >
      <div
        className="animate-modal-panel glass-mauve w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-[#261F2E] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="What would you like to do today?"
            className="w-full min-w-0 bg-transparent text-sm sm:text-base text-[#ECE5F2] placeholder:text-[#9C92A6] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-md px-2 py-1 text-xs text-[#9C92A6] hover:bg-[#1B1622] hover:text-[#ECE5F2] shrink-0"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9C92A6] hover:bg-[#1B1622] hover:text-[#ECE5F2] shrink-0"
            aria-label="Close search"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#261F2E] bg-[#120F16]/60 px-4 py-2.5">
          {FILTER_OPTIONS.map((option) => {
            const active = categoryFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(option.id);
                  setActiveIndex(0);
                }}
                className={`btn-tactile rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active
                    ? 'pill-active-glow text-[#ECE5F2]'
                    : 'text-[#9C92A6] hover:text-[#ECE5F2] border border-transparent'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium text-[#ECE5F2]">
                No tools matched “{query}”
              </p>
              <p className="mt-1 text-xs text-[#9C92A6]">
                Try searching for merge, GST invoice, summarize, QR code, or signature.
              </p>
            </div>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                const flag = item.tool ? flagMap.get(item.tool.id) : undefined;
                const isPaid = flag?.accessLevel === 'PAID';
                const isPaused = flag?.enabled === false;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onSelectRoute(item.route);
                        onClose();
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#1B1622] text-[#ECE5F2] border border-[#D4A5FF]/35'
                          : 'border border-transparent text-[#ECE5F2] hover:bg-[#16121B]/80'
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#261F2E] ${
                          isSelected
                            ? 'bg-[#D4A5FF]/12 text-[#D4A5FF]'
                            : 'bg-[#0B0A0F] text-[#9C92A6]'
                        }`}
                      >
                        {item.iconName ? (
                          <ToolIcon name={item.iconName} className="h-4 w-4" />
                        ) : (
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#ECE5F2]">
                            {item.title}
                          </span>
                          {isPaused ? (
                            <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300 shrink-0">
                              Paused
                            </span>
                          ) : isPaid ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E288B8]/40 bg-[#E288B8]/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#F0A5D6] shrink-0">
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              PRO
                            </span>
                          ) : null}
                          <span className="text-xs text-[#9C92A6] shrink-0">
                            · {item.categoryLabel}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#9C92A6] mt-0.5">
                          {item.description}
                        </p>
                      </div>
                      {isSelected && (
                        <CornerDownLeft
                          className="h-3.5 w-3.5 shrink-0 text-[#D4A5FF] hidden sm:block"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Hint */}
        <div className="flex items-center justify-between border-t border-[#261F2E] bg-[#120F16] px-4 py-2.5 text-[11px] text-[#9C92A6]">
          <span>
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </span>
          <div className="hidden sm:flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>Enter Open</span>
            <span>Esc Close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
