import { useState } from 'react';
import { Menu, Search, Shield, User, X } from 'lucide-react';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onOpenSignIn: () => void;
  userEmail: string | null;
  creditsRemaining?: number;
  isAdmin?: boolean;
}

const NAV_LINKS = [
  { label: 'Home', path: '/' },
  { label: 'PDF Tools', path: '/pdf-tools' },
  { label: 'AI Workspace', path: '/ai' },
  { label: 'Business Tools', path: '/business' },
  { label: 'Creative Lab', path: '/creative-lab' },
  { label: 'Pricing', path: '/pricing' },
  { label: 'Help/FAQ', path: '/#faq' },
];

export function Header({
  currentPath,
  onNavigate,
  onOpenSearch,
  onOpenSignIn,
  userEmail,
  creditsRemaining,
  isAdmin = false,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLinkActive = (path: string) => {
    if (path === '/') return currentPath === '/';
    if (path === '/#faq') return false;
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const handleLinkClick = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[rgba(212,165,255,0.10)] bg-[#0E0B12]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-6 lg:px-8">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLinkClick('/')}
          title="TheDocsy by EarthInfo System"
          className="btn-tactile flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A5FF] rounded-lg"
          aria-label="TheDocsy Home — by EarthInfoSystem"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#16121B] border border-[rgba(212,165,255,0.24)] shadow-[0_0_20px_-8px_rgba(212,165,255,0.55)] shrink-0"
            aria-hidden="true"
          >
            {/* Clean TheDocsy Document-Fold Monogram */}
            <svg
              width="17"
              height="17"
              viewBox="0 0 18 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4.2 2.5H10.5L14 6V14.2C14 14.9 13.4 15.5 12.7 15.5H4.2C3.5 15.5 2.9 14.9 2.9 14.2V3.8C2.9 3.1 3.5 2.5 4.2 2.5Z"
                fill="#1B1622"
                stroke="#D4A5FF"
                strokeWidth="1.4"
              />
              <path d="M10.3 2.7V6.2H13.8" stroke="#E288B8" strokeWidth="1.3" strokeLinejoin="round" />
              <rect x="5.4" y="8.4" width="5.8" height="1.35" rx="0.675" fill="#D4A5FF" />
              <rect x="5.4" y="11" width="4" height="1.35" rx="0.675" fill="#E288B8" />
            </svg>
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-[15px] font-bold tracking-tight text-[#ECE5F2] whitespace-nowrap">
              TheDocsy
            </span>
            <span className="mt-0.5 text-[9px] font-medium tracking-wide text-[#9C92A6] whitespace-nowrap">
              by EarthInfoSystem
            </span>
          </span>
        </button>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 rounded-full border border-[rgba(212,165,255,0.10)] bg-[#16121B]/75 p-1 min-w-0"
        >
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link.path);
            return (
              <button
                key={link.path}
                type="button"
                onClick={() => handleLinkClick(link.path)}
                className={`btn-tactile relative rounded-full px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-all duration-200 ${
                  active
                    ? 'pill-active-glow text-[#ECE5F2]'
                    : 'text-[#9C92A6] hover:text-[#ECE5F2] hover:bg-[#1B1622]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="btn-tactile flex h-9 items-center gap-2 rounded-full border border-[rgba(212,165,255,0.12)] bg-[#16121B] px-2.5 sm:px-3.5 text-xs font-medium text-[#9C92A6] hover:border-[#D4A5FF]/40 hover:text-[#ECE5F2] whitespace-nowrap shrink-0"
            aria-label="Search tools (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
            <span className="hidden xl:inline">Search</span>
            <kbd className="hidden sm:inline-block rounded-full bg-[#1B1622] px-1.5 py-0.5 font-mono text-[10px] text-[#9C92A6] border border-[#261F2E]">
              ⌘K
            </kbd>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleLinkClick('/admin')}
              className={`btn-tactile hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap shrink-0 ${
                currentPath.startsWith('/admin')
                  ? 'pill-active-glow text-[#ECE5F2]'
                  : 'border-[rgba(212,165,255,0.16)] bg-[#16121B] text-[#D4A5FF] hover:border-[#D4A5FF]/45'
              }`}
              aria-label="Open Admin Console"
            >
              <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}

          {userEmail ? (
            <button
              type="button"
              onClick={() => handleLinkClick('/account/profile')}
              className="btn-tactile hidden sm:flex h-9 items-center gap-2 rounded-full border border-[rgba(212,165,255,0.14)] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/40 whitespace-nowrap shrink-0"
            >
              <User className="h-3.5 w-3.5 text-[#D4A5FF] shrink-0" aria-hidden="true" />
              <span className="max-w-[96px] truncate">{userEmail.split('@')[0]}</span>
              {typeof creditsRemaining === 'number' && (
                <span className="rounded-full bg-[#D4A5FF]/14 border border-[#D4A5FF]/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D4A5FF] tabular-nums">
                  {creditsRemaining} cr
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="btn-mauve-primary hidden sm:inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(212,165,255,0.14)] bg-[#16121B] text-[#ECE5F2] hover:border-[#D4A5FF]/40 lg:hidden shrink-0"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="animate-accordion-reveal border-t border-[rgba(212,165,255,0.10)] bg-[#0E0B12]/98 lg:hidden">
          <nav
            aria-label="Mobile navigation"
            className="mx-auto max-w-7xl px-4 py-4 flex flex-col gap-1"
          >
            {NAV_LINKS.map((link) => {
              const active = isLinkActive(link.path);
              return (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => handleLinkClick(link.path)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'pill-active-glow text-[#ECE5F2]'
                      : 'text-[#ECE5F2]/85 hover:bg-[#16121B]'
                  }`}
                >
                  <span>{link.label}</span>
                </button>
              );
            })}
            <div className="mt-3 pt-3 border-t border-[#261F2E] flex flex-col gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleLinkClick('/admin')}
                  className="btn-tactile flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4A5FF]/30 bg-[#D4A5FF]/12 px-4 text-sm font-medium text-[#ECE5F2]"
                >
                  <Shield className="h-4 w-4 text-[#D4A5FF]" aria-hidden="true" />
                  Admin Console
                </button>
              )}
              {userEmail ? (
                <button
                  type="button"
                  onClick={() => handleLinkClick('/account/profile')}
                  className="btn-tactile flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#261F2E] bg-[#16121B] px-4 text-sm font-medium text-[#ECE5F2]"
                >
                  <User className="h-4 w-4 text-[#D4A5FF]" aria-hidden="true" />
                  Account ({userEmail.split('@')[0]})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSignIn();
                  }}
                  className="btn-mauve-primary flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-sm font-semibold"
                >
                  Sign In
                </button>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
