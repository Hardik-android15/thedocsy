import { useState } from 'react';
import { Check } from 'lucide-react';
import { PLAN_DEFINITIONS, type PlanId } from '../../lib/account/plans';
import { formatINRCompact } from '../../lib/business/calc';

interface PricingViewProps {
  onSelectPlan: (planId: PlanId, cycle: 'monthly' | 'annual', label: string) => void;
}

const COMPARISON_ROWS = [
  { label: 'Local PDF & Office Tools (14 utilities)', free: 'Included', starter: 'Included', pro: 'Included', business: 'Included' },
  { label: 'Business Tools & GST Math (5)', free: 'Included', starter: 'Included', pro: 'Included', business: 'Included' },
  { label: 'Creative Lab Utilities (7)', free: 'Included', starter: 'Included', pro: 'Included', business: 'Included' },
  { label: 'AI Allowance', free: '5 actions / day', starter: '100 credits / mo', pro: '500 credits / mo', business: '2,000 credits / mo' },
  { label: 'Recommended Local File Size', free: 'Up to 25 MB', starter: 'Up to 50 MB', pro: 'Up to 100 MB', business: 'Up to 150 MB' },
  { label: 'Saved Account Templates', free: 'Local only', starter: '10 templates', pro: '50 templates', business: 'Shared team library' },
  { label: 'Support Channel', free: 'Docs & FAQ', starter: 'Standard email', pro: 'Priority email', business: 'Dedicated team queue' },
];

export function PricingView({ onSelectPlan }: PricingViewProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const visiblePlans =
    billingCycle === 'annual'
      ? PLAN_DEFINITIONS.filter((tier) => Boolean(tier.annualPriceInr))
      : PLAN_DEFINITIONS;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#ECE5F2] sm:text-4xl [text-wrap:balance]">
          Straightforward pricing in INR
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#9C92A6] sm:text-base">
          Local PDF, Business, and Creative tools stay free to use. Paid tiers add predictable monthly AI credits without vague “unlimited” promises.
        </p>

        {/* Monthly / Annual Sliding Toggle */}
        <div
          className="relative mx-auto mt-7 inline-grid grid-cols-2 rounded-full border border-[rgba(212,165,255,0.14)] bg-[#16121B] p-1"
          role="group"
          aria-label="Billing cycle"
        >
          <span
            aria-hidden="true"
            className="pill-active-glow pointer-events-none absolute bottom-1 top-1 rounded-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: 'calc((100% - 8px) / 2)',
              left: '4px',
              transform: billingCycle === 'annual' ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)',
            }}
          />
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`relative z-10 h-9 rounded-full px-5 text-xs font-semibold transition-colors whitespace-nowrap ${
              billingCycle === 'monthly' ? 'text-[#ECE5F2]' : 'text-[#9C92A6] hover:text-[#ECE5F2]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`relative z-10 h-9 rounded-full px-5 text-xs font-semibold transition-colors whitespace-nowrap ${
              billingCycle === 'annual' ? 'text-[#ECE5F2]' : 'text-[#9C92A6] hover:text-[#ECE5F2]'
            }`}
          >
            Annual (Pro ₹799/yr)
          </button>
        </div>
      </div>

      {/* Pricing Cards — Annual shows ONLY the ₹799 annual plan centered cleanly */}
      <div
        key={billingCycle}
        className={`mt-10 grid gap-5 ${
          billingCycle === 'annual'
            ? 'mx-auto max-w-md grid-cols-1'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {visiblePlans.map((tier, idx) => {
          const isAnnualPro = billingCycle === 'annual' && tier.id === 'PRO' && tier.annualPriceInr;
          const displayPrice = isAnnualPro
            ? formatINRCompact(tier.annualPriceInr!)
            : formatINRCompact(tier.monthlyPriceInr);
          const cadenceLabel =
            tier.monthlyPriceInr === 0
              ? 'forever'
              : isAnnualPro
                ? '/ year'
                : '/ month';

          return (
            <div
              key={tier.id}
              style={{ '--stagger-i': idx } as React.CSSProperties}
              className={`animate-card-stagger flex flex-col justify-between rounded-2xl border p-6 transition-transform duration-200 hover:-translate-y-0.5 ${
                tier.highlighted
                  ? 'border-[#D4A5FF]/45 bg-[#1B1622] ambient-glow-featured shadow-[0_18px_48px_-20px_rgba(212,165,255,0.35)]'
                  : 'border-[rgba(212,165,255,0.10)] bg-[#16121B]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#ECE5F2]">
                    {tier.name}
                  </h2>
                  {tier.highlighted && (
                    <span className="rounded-full border border-[#D4A5FF]/35 bg-[#D4A5FF]/14 px-2.5 py-0.5 text-[10px] font-semibold text-[#D4A5FF]">
                      Most Popular
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#9C92A6]">{tier.audience}</p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-extrabold text-[#ECE5F2] font-mono tabular-nums">
                    {displayPrice}
                  </span>
                  <span className="text-xs text-[#9C92A6]">{cadenceLabel}</span>
                </div>
                {tier.id === 'PRO' && billingCycle === 'monthly' && (
                  <p className="mt-1 text-[11px] text-[#F0A5D6]">
                    Or ₹799 / year billed annually (save 33%)
                  </p>
                )}

                <div className="mt-4 border-t border-[#261F2E] pt-4">
                  <p className="font-mono text-xs text-[#D4A5FF] tabular-nums">
                    {tier.aiQuotaLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9C92A6]">
                    {tier.fileLimitLabel}
                  </p>
                </div>

                <ul className="mt-5 space-y-2.5 text-xs text-[#9C92A6]">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          tier.highlighted ? 'text-[#D4A5FF]' : 'text-[#E288B8]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed text-[#ECE5F2]/90">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() =>
                  onSelectPlan(tier.id, billingCycle, `${tier.name} (${displayPrice} ${cadenceLabel})`)
                }
                className={`mt-7 flex h-11 w-full items-center justify-center rounded-xl text-xs font-semibold ${
                  tier.highlighted
                    ? 'btn-mauve-primary'
                    : 'btn-tactile border border-[rgba(212,165,255,0.16)] bg-[#0B0A0F] text-[#ECE5F2] hover:border-[#D4A5FF]/45'
                }`}
              >
                {tier.ctaLabel}
              </button>
            </div>
          );
        })}
      </div>

      {/* Concrete Comparison Matrix */}
      <section className="mt-14">
        <h2 className="font-display text-xl font-bold text-[#ECE5F2]">
          Plan limits comparison
        </h2>
        <p className="mt-1 text-sm text-[#9C92A6]">
          Exact allowances for every tier. Remaining AI credits roll over and stack whenever you upgrade or renew.
        </p>

        <div className="mt-5 overflow-x-auto rounded-2xl border border-[rgba(212,165,255,0.10)] bg-[#16121B]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#261F2E] bg-[#1B1622]/85 text-[#ECE5F2]">
                <th className="px-4 py-3 font-semibold">Capability</th>
                <th className="px-4 py-3 font-semibold">Free (₹0)</th>
                <th className="px-4 py-3 font-semibold">Starter (₹49)</th>
                <th className="px-4 py-3 font-semibold text-[#D4A5FF]">Pro (₹99/mo)</th>
                <th className="px-4 py-3 font-semibold">Business (₹299)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#261F2E]">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="hover:bg-[#1B1622]/55 transition-colors">
                  <td className="px-4 py-3 font-medium text-[#ECE5F2]">{row.label}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#9C92A6]">{row.free}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#9C92A6]">{row.starter}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#ECE5F2]">{row.pro}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#9C92A6]">{row.business}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
