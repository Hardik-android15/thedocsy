interface FooterProps {
  onNavigate: (path: string) => void;
  onOpenSignIn: () => void;
}

export function Footer({ onNavigate, onOpenSignIn }: FooterProps) {
  return (
    <footer className="border-t border-[rgba(212,165,255,0.10)] bg-[#0B0A0F]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-5">
          {/* Brand Column */}
          <div className="lg:col-span-2 max-w-sm">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 text-left"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-md bg-[#16121B] border border-[rgba(212,165,255,0.22)]"
                aria-hidden="true"
              >
                <svg width="15" height="15" viewBox="0 0 18 18" fill="none">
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
              <span className="font-display text-base font-bold text-[#ECE5F2]">
                TheDocsy
              </span>
            </button>
            <p className="mt-3 text-sm leading-relaxed text-[#9C92A6]">
              One workspace for every document task — create it, convert it, understand it, and get more done with clear privacy labels on every tool.
            </p>
            <p className="mt-4 text-xs text-[#9C92A6]">
              Local tools run in your browser · AI actions require explicit consent
            </p>
          </div>

          {/* Suites */}
          <div>
            <h3 className="font-display text-xs font-semibold tracking-wide text-[#ECE5F2]">
              Suites
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[#9C92A6]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/pdf-tools')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  PDF Tools
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/ai')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  AI Workspace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/business')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Business Tools
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/creative-lab')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Creative Lab
                </button>
              </li>
            </ul>
          </div>

          {/* Product */}
          <div>
            <h3 className="font-display text-xs font-semibold tracking-wide text-[#ECE5F2]">
              Workspace
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[#9C92A6]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/pricing')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/#faq')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Help/FAQ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenSignIn}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Sign In
                </button>
              </li>
            </ul>
          </div>

          {/* Company & Legal */}
          <div>
            <h3 className="font-display text-xs font-semibold tracking-wide text-[#ECE5F2]">
              Information
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[#9C92A6]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  About
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Contact
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/terms')}
                  className="hover:text-[#D4A5FF] transition-colors"
                >
                  Terms of Use
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[#261F2E] pt-6 text-xs text-[#9C92A6] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} TheDocsy. A product by EarthInfo System.</p>
          <p>Local tools run on your device · AI actions require consent</p>
        </div>
      </div>
    </footer>
  );
}
