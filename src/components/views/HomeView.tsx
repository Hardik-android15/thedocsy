import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CloudUpload,
  HardDrive,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  ALL_TOOLS,
  FAQ_ITEMS,
  getToolsByCategory,
} from '../../data/tools';
import type { FeatureFlagEntry } from '../../lib/account/store';
import { calculateFinancials, formatINR } from '../../lib/business/calc';
import { ToolIcon } from '../shared/ToolIcon';
import { PrivacyBadge } from '../tools/PrivacyBadge';

interface HomeViewProps {
  onNavigate: (path: string) => void;
  onOpenSearch: (initialQuery?: string) => void;
  featureFlags?: FeatureFlagEntry[];
}

type DirectoryFilter = 'all' | 'pdf' | 'ai' | 'office' | 'business';

const CAPSULE_TABS: Array<{ id: DirectoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'ai', label: 'AI' },
  { id: 'office', label: 'Office' },
  { id: 'business', label: 'Business' },
];

const OFFICE_IDS = new Set([
  'pdf-to-word',
  'pdf-to-excel',
  'word-to-pdf',
  'excel-to-pdf',
]);

const MINI_INVOICE_ITEMS = [
  { id: '1', description: 'UI Design System Audit', quantity: 1, unitPrice: 18500, taxRatePercentage: 18 },
  { id: '2', description: 'Responsive Component Spec', quantity: 2, unitPrice: 6000, taxRatePercentage: 18 },
];

function handleCardGlowMove(e: React.MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
}

export function HomeView({ onNavigate, onOpenSearch, featureFlags = [] }: HomeViewProps) {
  const [heroSearch, setHeroSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<DirectoryFilter>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const flagByToolId = useMemo(
    () => new Map(featureFlags.map((f) => [f.toolId, f])),
    [featureFlags]
  );

  const pdfTools = getToolsByCategory('pdf-tools');
  const aiTools = getToolsByCategory('ai');
  const businessTools = getToolsByCategory('business');
  const creativeTools = getToolsByCategory('creative-lab');
  const invoiceSample = calculateFinancials(MINI_INVOICE_ITEMS, false, true);

  const activeTabIndex = Math.max(
    0,
    CAPSULE_TABS.findIndex((t) => t.id === activeFilter)
  );

  const filteredDirectoryTools = useMemo(() => {
    switch (activeFilter) {
      case 'pdf':
        return pdfTools.filter((t) => !OFFICE_IDS.has(t.id));
      case 'office':
        return pdfTools.filter((t) => OFFICE_IDS.has(t.id));
      case 'ai':
        return aiTools;
      case 'business':
        return businessTools;
      case 'all':
      default:
        return ALL_TOOLS.slice(0, 14);
    }
  }, [activeFilter, pdfTools, aiTools, businessTools]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenSearch(heroSearch.trim());
  };

  return (
    <div>
      {/* 1. Hero Section — Left-Aligned with Layered Floating PDF & Document Visual */}
      <section className="relative overflow-hidden border-b border-[rgba(212,165,255,0.10)]">
        {/* Background Atmospheric Grid */}
        <div
          className="workspace-grid-bg pointer-events-none absolute inset-0"
          aria-hidden="true"
        />

        {/* Soft Breathing Ambient Mauve/Amethyst Radial Glow behind document visual */}
        <div
          className="ambient-glow-hero-right pointer-events-none absolute inset-0"
          aria-hidden="true"
        />

        {/* Right / Background Abstract Glassmorphic PDF & Document Stack Visual */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex w-full items-center justify-end overflow-hidden lg:w-[60%] xl:w-[56%]"
        >
          <div className="relative mr-[-80px] h-[440px] w-[560px] opacity-35 sm:mr-[-30px] sm:opacity-55 lg:mr-8 lg:opacity-95 xl:mr-14">
            {/* Dashed Merge / Convert Connector Curves */}
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 560 440"
              fill="none"
            >
              <path
                d="M118 286 C168 286, 172 222, 212 222"
                stroke="url(#heroConnectorA)"
                strokeWidth="1.5"
                className="svg-dash-flow"
              />
              <path
                d="M356 176 C400 176, 404 128, 434 128"
                stroke="url(#heroConnectorB)"
                strokeWidth="1.5"
                className="svg-dash-flow"
              />
              <circle cx="212" cy="222" r="3.5" fill="#D4A5FF" />
              <circle cx="356" cy="176" r="3.5" fill="#E288B8" />
              <defs>
                <linearGradient id="heroConnectorA" x1="118" y1="286" x2="212" y2="222" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#D4A5FF" stopOpacity="0.15" />
                  <stop offset="1" stopColor="#D4A5FF" stopOpacity="0.7" />
                </linearGradient>
                <linearGradient id="heroConnectorB" x1="356" y1="176" x2="434" y2="128" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#E288B8" stopOpacity="0.7" />
                  <stop offset="1" stopColor="#F0A5D6" stopOpacity="0.2" />
                </linearGradient>
              </defs>
            </svg>

            {/* Back Left Sheet (DOCX / Draft Input) */}
            <div className="animate-doc-float-back absolute left-10 top-52 w-44 rounded-2xl border border-[rgba(212,165,255,0.16)] bg-[#16121B]/80 p-4 backdrop-blur-md shadow-[0_24px_60px_-24px_rgba(11,10,15,0.9)]">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#E288B8]/30 bg-[#E288B8]/12 px-2 py-0.5 font-mono text-[9px] font-semibold text-[#F0A5D6]">
                  DOCX
                </span>
                <span className="h-1.5 w-8 rounded-full bg-[#261F2E]" />
              </div>
              <div className="mt-4 space-y-2">
                <span className="block h-1.5 w-24 rounded-full bg-[#ECE5F2]/22" />
                <span className="block h-1.5 w-32 rounded-full bg-[#9C92A6]/22" />
                <span className="block h-1.5 w-28 rounded-full bg-[#9C92A6]/18" />
                <span className="block h-1.5 w-20 rounded-full bg-[#9C92A6]/14" />
              </div>
            </div>

            {/* Secondary Back Right Sheet (Convert / Summary Card) */}
            <div className="animate-doc-float-right absolute right-6 top-14 w-48 rounded-2xl border border-[rgba(212,165,255,0.18)] bg-[#1B1622]/85 p-4 backdrop-blur-md shadow-[0_24px_64px_-24px_rgba(212,165,255,0.22)]">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#D4A5FF]/35 bg-[#D4A5FF]/12 px-2 py-0.5 font-mono text-[9px] font-semibold text-[#D4A5FF]">
                  AI SUMMARY
                </span>
                <span className="h-2 w-2 rounded-full bg-[#D4A5FF] shadow-[0_0_10px_#D4A5FF]" />
              </div>
              <div className="mt-3.5 space-y-2">
                <span className="block h-1.5 w-28 rounded-full bg-[#D4A5FF]/32" />
                <span className="block h-1.5 w-36 rounded-full bg-[#ECE5F2]/22" />
                <span className="block h-1.5 w-24 rounded-full bg-[#E288B8]/28" />
              </div>
              <div className="mt-4 flex items-center gap-1.5 border-t border-[#261F2E] pt-2.5">
                <span className="h-1.5 w-10 rounded-full bg-[#D4A5FF]/40" />
                <span className="h-1.5 w-6 rounded-full bg-[#9C92A6]/25" />
                <span className="ml-auto font-mono text-[9px] text-[#D4A5FF]">[p.8]</span>
              </div>
            </div>

            {/* Primary Center Glassmorphic PDF Sheet with Vertical Scan Beam */}
            <div className="animate-doc-float-main absolute left-[184px] top-[72px] w-[228px] overflow-hidden rounded-2xl border border-[rgba(212,165,255,0.28)] bg-[#16121B]/88 p-5 backdrop-blur-xl shadow-[0_32px_90px_-28px_rgba(212,165,255,0.34)]">
              {/* Subtle top specular highlight */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-px"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, transparent, rgba(212,165,255,0.65), rgba(226,136,184,0.65), transparent)',
                }}
              />

              {/* Moving Scan Beam */}
              <div
                className="hero-scan-beam pointer-events-none absolute inset-x-0 top-0 h-3"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(212,165,255,0) 0%, rgba(212,165,255,0.32) 60%, rgba(240,165,214,0.65) 100%)',
                }}
              />

              <div className="flex items-center justify-between border-b border-[#261F2E] pb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A5FF]/35 bg-[#D4A5FF]/12 px-2.5 py-0.5 font-mono text-[9px] font-semibold text-[#D4A5FF]">
                  PDF · 14 pp
                </span>
                <span className="font-mono text-[9px] text-[#9C92A6]">LOCAL</span>
              </div>

              {/* Clean Abstract Document Typography Lines */}
              <div className="mt-4 space-y-2.5">
                <span className="block h-2.5 w-32 rounded-full bg-[#ECE5F2]/35" />
                <span className="block h-1.5 w-full rounded-full bg-[#9C92A6]/22" />
                <span className="block h-1.5 w-5/6 rounded-full bg-[#9C92A6]/20" />
                <span className="block h-1.5 w-4/5 rounded-full bg-[#9C92A6]/18" />
              </div>

              {/* Mini Chart / Table Skeleton Block */}
              <div className="mt-4 rounded-xl border border-[#261F2E] bg-[#0B0A0F]/65 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="h-1.5 w-16 rounded-full bg-[#D4A5FF]/38" />
                  <span className="h-1.5 w-10 rounded-full bg-[#E288B8]/40" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="h-1.5 w-20 rounded-full bg-[#ECE5F2]/18" />
                  <span className="h-1.5 w-8 rounded-full bg-[#ECE5F2]/24" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="h-1.5 w-14 rounded-full bg-[#ECE5F2]/16" />
                  <span className="h-1.5 w-12 rounded-full bg-[#D4A5FF]/45" />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#261F2E] pt-3">
                <span className="h-1.5 w-16 rounded-full bg-[#9C92A6]/25" />
                <span
                  className="rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold text-[#0B0A0F]"
                  style={{ backgroundImage: 'linear-gradient(135deg, #D4A5FF, #E288B8)' }}
                >
                  READY
                </span>
              </div>
            </div>

            {/* Subtle Lower Right Sheet (GST / XLSX Output) */}
            <div className="animate-doc-float-back absolute bottom-8 right-12 w-44 rounded-2xl border border-[rgba(212,165,255,0.14)] bg-[#16121B]/78 p-3.5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#D4A5FF]/25 bg-[#D4A5FF]/10 px-2 py-0.5 font-mono text-[9px] font-medium text-[#D4A5FF]">
                  XLSX
                </span>
                <span className="font-mono text-[9px] text-[#9C92A6]">₹39,884</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <span className="h-2 rounded bg-[#ECE5F2]/12" />
                <span className="h-2 rounded bg-[#D4A5FF]/20" />
                <span className="h-2 rounded bg-[#E288B8]/20" />
                <span className="h-2 rounded bg-[#9C92A6]/12" />
                <span className="h-2 rounded bg-[#9C92A6]/12" />
                <span className="h-2 rounded bg-[#ECE5F2]/16" />
              </div>
            </div>
          </div>
        </div>

        {/* Seamless Directional Gradient Mask (left + bottom fade into #0B0A0F) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0A0F] via-[#0B0A0F]/86 to-transparent lg:via-[#0B0A0F]/72"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0A0F] to-transparent"
        />

        {/* Foreground Left-Aligned Content */}
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-14 text-left sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-[rgba(212,165,255,0.20)] bg-[#16121B]/85 px-3.5 py-1 text-xs font-medium tracking-wide text-[#D4A5FF] backdrop-blur-sm">
              PDF utilities · AI comprehension · Business invoicing · Creative lab
            </p>

            <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.10] tracking-tight text-[#ECE5F2] sm:text-5xl lg:text-[54px] [text-wrap:balance]">
              One workspace for every{' '}
              <span
                className="bg-clip-text text-transparent"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #ECE5F2 0%, #D4A5FF 55%, #E288B8 100%)',
                }}
              >
                document task
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9C92A6] sm:text-base lg:text-[17px]">
              Create, convert, understand, and organize documents with transparent privacy labels on every single tool. Local operations stay inside your browser; AI features ask before sending text.
            </p>

            {/* Hero Search Input with Lavender-Mauve Focus Glow */}
            <form
              onSubmit={handleHeroSearchSubmit}
              className="mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row sm:items-center sm:rounded-full sm:border sm:border-[rgba(212,165,255,0.18)] sm:bg-[#16121B]/92 sm:p-1.5 sm:backdrop-blur-md sm:focus-within:border-[rgba(212,165,255,0.55)] sm:focus-within:shadow-[0_0_0_3px_rgba(212,165,255,0.12),0_0_36px_-8px_rgba(212,165,255,0.45)] transition-all duration-200"
            >
              <div className="flex min-h-[48px] flex-1 items-center gap-3 rounded-full border border-[rgba(212,165,255,0.16)] bg-[#16121B] px-4 focus-within:border-[rgba(212,165,255,0.55)] focus-within:shadow-[0_0_0_3px_rgba(212,165,255,0.12)] sm:min-h-[44px] sm:rounded-none sm:border-0 sm:bg-transparent sm:focus-within:shadow-none">
                <Search className="h-4 w-4 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="What would you like to do today?"
                  aria-label="Search all document tools"
                  className="w-full min-w-0 bg-transparent text-sm text-[#ECE5F2] placeholder:text-[#9C92A6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onOpenSearch(heroSearch)}
                  className="hidden sm:inline-flex items-center rounded-full border border-[#261F2E] bg-[#1B1622] px-2 py-0.5 font-mono text-[10px] text-[#9C92A6] hover:text-[#ECE5F2] shrink-0"
                  title="Open command palette"
                >
                  Ctrl+K
                </button>
              </div>
              <button
                type="submit"
                className="btn-mauve-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shrink-0"
              >
                Find Tool
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            {/* Popular Quick-Link Chips */}
            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-[#9C92A6]">
              <span className="mr-1 font-medium text-[#9C92A6]">Popular:</span>
              {[
                { label: 'Merge PDF', path: '/pdf-tools/merge-pdf' },
                { label: 'Chat with PDF', path: '/ai/chat-with-pdf' },
                { label: 'GST Invoice', path: '/business/gst-invoice' },
                { label: 'Signature Creator', path: '/creative-lab/signature-creator' },
                { label: 'QR Generator', path: '/creative-lab/qr-generator' },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className="rounded-full border border-[rgba(212,165,255,0.14)] bg-[#16121B]/80 px-3 py-1.5 text-[#ECE5F2]/85 transition-all duration-150 hover:-translate-y-[1px] hover:border-[#D4A5FF]/40 hover:bg-[#1B1622] hover:text-[#D4A5FF] active:scale-[0.98] whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Tool Directory with Capsule Filter Tabs & Sliding Active Pill */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
              Quick Tools Directory
            </h2>
            <p className="mt-1.5 text-sm text-[#9C92A6]">
              Explore browser-side PDF, Office, Business, and consented AI utilities.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <PrivacyBadge label="Processed on your device" />
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  activeFilter === 'ai'
                    ? '/ai'
                    : activeFilter === 'business'
                      ? '/business'
                      : '/pdf-tools'
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4A5FF] hover:text-[#F0A5D6] transition-colors whitespace-nowrap"
            >
              View full suite
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Capsule Filter Bar with Sliding Active Pill Indicator */}
        <div className="mt-7 overflow-x-auto pb-1">
          <div
            role="tablist"
            aria-label="Filter tools by suite"
            className="relative inline-grid min-w-[300px] grid-cols-5 rounded-full border border-[rgba(212,165,255,0.12)] bg-[#16121B] p-1"
          >
            <span
              aria-hidden="true"
              className="pill-active-glow pointer-events-none absolute bottom-1 top-1 rounded-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `calc((100% - 8px) / ${CAPSULE_TABS.length})`,
                left: '4px',
                transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`,
              }}
            />
            {CAPSULE_TABS.map((tab) => {
              const isSelected = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`relative z-10 h-9 min-w-[68px] rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'text-[#ECE5F2]'
                      : 'text-[#9C92A6] hover:text-[#ECE5F2]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          key={activeFilter}
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          {filteredDirectoryTools.map((tool, idx) => {
            const flag = flagByToolId.get(tool.id);
            const isPaid = flag?.accessLevel === 'PAID';
            const isPaused = flag?.enabled === false;
            return (
              <button
                key={tool.id}
                type="button"
                onMouseMove={handleCardGlowMove}
                onClick={() => onNavigate(tool.route)}
                style={{ '--stagger-i': idx } as React.CSSProperties}
                className="card-chromatic animate-card-stagger group flex min-w-0 flex-col items-start rounded-2xl p-4 text-left"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(212,165,255,0.14)] bg-[#0B0A0F] group-hover:border-[#D4A5FF]/40 transition-colors ${
                      tool.category === 'ai' ? 'text-[#E288B8]' : 'text-[#D4A5FF]'
                    }`}
                  >
                    <ToolIcon name={tool.iconName} className="h-4 w-4" />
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
                    {tool.creditCost ? (
                      <span className="rounded-full border border-[#E288B8]/28 bg-[#E288B8]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#F0A5D6] tabular-nums">
                        {tool.creditCost} cr
                      </span>
                    ) : null}
                  </div>
                </div>
                <h3 className="mt-3.5 font-display text-sm font-semibold text-[#ECE5F2]">
                  {tool.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9C92A6]">
                  {tool.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. AI Workspace Spotlight */}
      <section className="relative overflow-hidden border-y border-[rgba(212,165,255,0.10)] bg-[#120F16]/65">
        <div
          className="ambient-glow-ai pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left List */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
                    AI Workspace
                  </h2>
                  <PrivacyBadge label="Sent to AI provider for processing" />
                </div>
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#9C92A6]">
                  Understand long PDFs faster with page-linked citations, structured field extraction, translation, and resume or contract audits. Nothing is sent without your explicit opt-in.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {aiTools.map((tool, idx) => {
                    const isPaid = flagByToolId.get(tool.id)?.accessLevel === 'PAID';
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onMouseMove={handleCardGlowMove}
                        onClick={() => onNavigate(tool.route)}
                        style={{ '--stagger-i': idx } as React.CSSProperties}
                        className="card-chromatic animate-card-stagger group flex items-start gap-3 rounded-2xl p-4 text-left"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E288B8]/25 bg-[#0B0A0F] text-[#E288B8]">
                          <ToolIcon name={tool.iconName} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate font-display text-sm font-semibold text-[#ECE5F2]">
                              {tool.title}
                            </h3>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isPaid && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E288B8]/40 bg-[#E288B8]/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#F0A5D6]">
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  PRO
                                </span>
                              )}
                              <span className="font-mono text-[11px] text-[#F0A5D6] tabular-nums">
                                {tool.creditCost} cr
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9C92A6]">
                            {tool.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate('/ai/chat-with-pdf')}
                  className="btn-mauve-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold"
                >
                  Explore Chat with PDF
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Right Interactive Preview Card */}
            <div className="glass-mauve flex flex-col justify-between rounded-2xl p-5 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between border-b border-[#261F2E] pb-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#ECE5F2]">
                      Service-Agreement-2026.pdf
                    </p>
                    <p className="text-xs text-[#9C92A6]">
                      Chat preview · 14 pages indexed
                    </p>
                  </div>
                  <span className="rounded-full border border-[#D4A5FF]/25 bg-[#D4A5FF]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#D4A5FF] shrink-0">
                    Preview
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="ml-auto max-w-[85%] rounded-xl bg-[#1B1622] border border-[#261F2E] px-3.5 py-2.5 text-xs text-[#ECE5F2]">
                    What is the notice period to cancel auto-renewal?
                  </div>
                  <div className="max-w-[92%] rounded-xl border border-[#D4A5FF]/25 bg-[#D4A5FF]/10 px-3.5 py-3 text-xs leading-relaxed text-[#ECE5F2]">
                    Either party must submit written cancellation at least{' '}
                    <strong className="font-semibold text-[#F0A5D6]">30 calendar days</strong>{' '}
                    prior to the renewal date{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('/ai/chat-with-pdf')}
                      className="font-mono text-[#D4A5FF] underline underline-offset-2"
                    >
                      [Page 8]
                    </button>
                    . Unpaid invoices remain due net 15 days after termination{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('/ai/chat-with-pdf')}
                      className="font-mono text-[#D4A5FF] underline underline-offset-2"
                    >
                      [Page 9]
                    </button>
                    .
                  </div>
                </div>
              </div>

              <div className="mt-6 border-t border-[#261F2E] pt-3.5 flex items-center justify-between text-xs text-[#9C92A6]">
                <span>Informational review · Explicit consent first</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/ai/contract-analyzer')}
                  className="font-medium text-[#D4A5FF] hover:text-[#F0A5D6] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  Open Analyzer
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Business Tools Shortcuts */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Mini Live INR Invoice Preview */}
          <div className="order-2 flex flex-col justify-between rounded-2xl border border-[rgba(212,165,255,0.12)] bg-[#16121B] p-5 lg:order-1 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between border-b border-[#261F2E] pb-3">
                <div>
                  <p className="font-display text-sm font-bold text-[#ECE5F2]">
                    GST Tax Invoice
                  </p>
                  <p className="font-mono text-[11px] text-[#9C92A6]">
                    INV-2026-042 · INR
                  </p>
                </div>
                <span className="rounded-full border border-[#D4A5FF]/25 bg-[#D4A5FF]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#D4A5FF]">
                  Live Math
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[260px] text-xs">
                  <thead>
                    <tr className="border-b border-[#261F2E] text-left text-[#9C92A6]">
                      <th className="pb-2 font-medium">Item</th>
                      <th className="pb-2 text-right font-medium">Qty</th>
                      <th className="pb-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#261F2E]/70 text-[#ECE5F2]">
                    {MINI_INVOICE_ITEMS.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-2">{item.description}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-[#9C92A6]">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatINR(item.quantity * item.unitPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-[#261F2E] pt-3.5 text-xs">
              <div className="flex justify-between text-[#9C92A6]">
                <span>CGST (9%) + SGST (9%)</span>
                <span className="font-mono tabular-nums text-[#ECE5F2]">
                  {formatINR(invoiceSample.totalTax)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 text-sm font-semibold text-[#ECE5F2]">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums text-[#D4A5FF]">
                  {formatINR(invoiceSample.grandTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Shortcuts */}
          <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
                  Business Tools
                </h2>
                <PrivacyBadge label="Processed on your device" />
              </div>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#9C92A6]">
                Built for freelancers and Indian small businesses. Exact two-decimal rounding for CGST, SGST, IGST, discounts, and net INR payables — calculated accurately every time.
              </p>

              <div className="mt-6 divide-y divide-[#261F2E] rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] overflow-hidden">
                {businessTools.map((tool) => {
                  const isPaid = flagByToolId.get(tool.id)?.accessLevel === 'PAID';
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onNavigate(tool.route)}
                      className="group flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-[#1B1622] transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[rgba(212,165,255,0.14)] bg-[#0B0A0F] text-[#D4A5FF]">
                          <ToolIcon name={tool.iconName} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate font-display text-sm font-semibold text-[#ECE5F2]">
                              {tool.title}
                            </h3>
                            {isPaid && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E288B8]/40 bg-[#E288B8]/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#F0A5D6] shrink-0">
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                PRO
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#9C92A6]">
                            {tool.description}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#9C92A6] group-hover:text-[#D4A5FF] motion-safe:transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Creative Lab Preview (Strictly No Games) */}
      <section className="border-t border-[rgba(212,165,255,0.10)] bg-[#120F16]/45">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
                Creative Lab
              </h2>
              <p className="mt-1.5 text-sm text-[#9C92A6]">
                Lightweight visual utilities for everyday craft — signatures, contrast checks, QR codes, typography, and daily prompts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/creative-lab')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4A5FF] hover:text-[#F0A5D6] transition-colors whitespace-nowrap"
            >
              Open Creative Lab
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {creativeTools.map((tool, index) => {
              const isPaid = flagByToolId.get(tool.id)?.accessLevel === 'PAID';
              return (
                <button
                  key={tool.id}
                  type="button"
                  onMouseMove={handleCardGlowMove}
                  onClick={() => onNavigate(tool.route)}
                  style={{ '--stagger-i': index } as React.CSSProperties}
                  className={`card-chromatic animate-card-stagger group flex min-w-0 flex-col items-start rounded-2xl p-4 text-left ${
                    index === 6 ? 'sm:col-span-2 lg:col-span-2' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(212,165,255,0.14)] bg-[#0B0A0F] text-[#E288B8]">
                      <ToolIcon name={tool.iconName} className="h-4 w-4" />
                    </span>
                    {isPaid && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E288B8]/40 bg-[#E288B8]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F0A5D6]">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        PRO
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3.5 font-display text-sm font-semibold text-[#ECE5F2]">
                    {tool.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9C92A6]">
                    {tool.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. 3-Step How It Works */}
      <section className="mx-auto max-w-7xl border-t border-[rgba(212,165,255,0.10)] px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
            How it works
          </h2>
          <p className="mt-2 text-sm text-[#9C92A6]">
            A consistent workflow across every tool so you always know where your data goes.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              step: '01.',
              title: 'Choose a tool or press Ctrl+K',
              body: 'Search by task — merge, GST invoice, summarize, or QR code — and jump directly into a dedicated workspace view.',
            },
            {
              step: '02.',
              title: 'Check the privacy label & drop files',
              body: 'Confirm whether processing stays on your device or uses an external AI route with an explicit consent checkbox.',
            },
            {
              step: '03.',
              title: 'Adjust options, preview & export',
              body: 'Fine-tune settings, inspect the live preview drawer, and download clean files without clutter or hidden steps.',
            },
          ].map((item, idx) => (
            <div
              key={item.step}
              style={{ '--stagger-i': idx } as React.CSSProperties}
              className="animate-card-stagger rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] p-6"
            >
              <span className="font-mono text-sm font-semibold text-[#D4A5FF]">
                {item.step}
              </span>
              <h3 className="mt-3 font-display text-base font-semibold text-[#ECE5F2]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#9C92A6]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Privacy Highlight */}
      <section className="border-y border-[rgba(212,165,255,0.10)] bg-[#120F16]/60">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
              Auditable privacy on every page
            </h2>
            <p className="mt-2 text-sm text-[#9C92A6]">
              Every tool displays exactly one runtime label so you never have to guess where your document is processed.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#0B0A0F] p-5">
              <ShieldCheck className="h-5 w-5 text-[#D4A5FF]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-sm font-semibold text-[#ECE5F2]">
                Processed on your device
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9C92A6]">
                PDF Tools, Business Tools, and Creative Lab run directly on your device. Files are never uploaded to remote servers.
              </p>
            </div>

            <div className="rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#0B0A0F] p-5">
              <CloudUpload className="h-5 w-5 text-[#E288B8]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-sm font-semibold text-[#ECE5F2]">
                Sent to AI provider for processing
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9C92A6]">
                AI Workspace tools require checking an explicit consent banner and show credit costs before transmitting extracted text.
              </p>
            </div>

            <div className="rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#0B0A0F] p-5">
              <HardDrive className="h-5 w-5 text-[#ECE5F2]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-sm font-semibold text-[#ECE5F2]">
                Saved to your account
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9C92A6]">
                Optional account screens store saved templates, invoice profiles, and credit history only when you choose to sign in.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ Accordion (smooth GPU grid-rows transition) */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
            Frequently asked questions
          </h2>
          <p className="mt-2 text-sm text-[#9C92A6]">
            Clear answers about local execution, AI consent, invoicing accuracy, and credits.
          </p>
        </div>

        <div className="mt-8 divide-y divide-[#261F2E] rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B] overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#ECE5F2] hover:bg-[#1B1622] transition-colors"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#9C92A6] motion-safe:transition-transform motion-safe:duration-200 ${
                      isOpen ? 'rotate-180 text-[#D4A5FF]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <div className="accordion-content" data-open={isOpen}>
                  <div>
                    <p className="px-5 pb-5 text-sm leading-relaxed text-[#9C92A6]">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
