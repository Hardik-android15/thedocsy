import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileText,
  LogOut,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  AI_TOOL_CREDIT_COSTS,
  AI_TOOL_LABELS,
  PLANS_BY_ID,
  PLAN_DEFINITIONS,
  type AiToolId,
  type PlanId,
} from '../../lib/account/plans';
import {
  exportAccountDataJson,
  type AccountStoreState,
  type SavedDocumentEntry,
} from '../../lib/account/store';
import { formatINRCompact } from '../../lib/business/calc';
import { PrivacyBadge } from '../tools/PrivacyBadge';

interface AccountViewProps {
  path: string;
  account: AccountStoreState;
  onNavigate: (path: string) => void;
  onOpenSignIn: () => void;
  onUpdateProfile: (name: string, email: string) => void;
  onSelectPlan: (plan: PlanId, cycle: 'monthly' | 'annual') => void;
  onDeleteDocument: (docId: string) => void;
  onClearHistory: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onNotify: (msg: string) => void;
}

const ACCOUNT_TABS = [
  { label: 'Profile', route: '/account/profile', icon: User },
  { label: 'Usage', route: '/account/usage', icon: BarChart3 },
  { label: 'Saved Documents', route: '/account/saved-documents', icon: FileText },
  { label: 'History', route: '/account/history', icon: Clock },
  { label: 'Billing', route: '/account/billing', icon: CreditCard },
];

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadJson(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AccountView({
  path,
  account,
  onNavigate,
  onOpenSignIn,
  onUpdateProfile,
  onSelectPlan,
  onDeleteDocument,
  onClearHistory,
  onSignOut,
  onDeleteAccount,
  onNotify,
}: AccountViewProps) {
  const user = account.user;
  const [nameDraft, setNameDraft] = useState(user?.name ?? '');
  const [emailDraft, setEmailDraft] = useState(user?.email ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [viewingDoc, setViewingDoc] = useState<SavedDocumentEntry | null>(null);

  useEffect(() => {
    setNameDraft(user?.name ?? '');
    setEmailDraft(user?.email ?? '');
  }, [user?.name, user?.email]);

  useEffect(() => {
    setConfirmDelete(false);
    setViewingDoc(null);
  }, [path]);

  // Protected route gate when signed out
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#ECE5F2] sm:text-3xl">
              Account Workspace
            </h1>
            <p className="mt-1.5 text-sm text-[#9C92A6]">
              Sign in to manage your profile, AI credits, saved documents, and billing plan.
            </p>
          </div>
          <PrivacyBadge label="Saved to your account" />
        </div>

        <div className="mt-8 rounded-xl border border-[#261F2E] bg-[#16121B] p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#261F2E] bg-[#1B1622] text-[#D4A5FF]">
            <User className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-[#ECE5F2]">
            Sign in required for account views
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#9C92A6]">
            All private PDF tools, Business Tools, and Creative Lab utilities work freely without an account. Sign in to view Usage, Saved Documents, History, and Billing.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex h-11 items-center justify-center rounded-lg btn-mauve-primary px-5 text-xs font-semibold transition-colors"
            >
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/pricing')}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60 transition-colors"
            >
              View Plans &amp; Pricing
            </button>
          </div>
        </div>
      </div>
    );
  }

  const planDef = PLANS_BY_ID[user.plan] ?? PLANS_BY_ID.FREE;
  const maxCredits = planDef.creditsAllowance;
  const creditsPct = Math.max(0, Math.min(100, Math.round((user.creditsRemaining / maxCredits) * 100)));

  const renderSection = () => {
    switch (path) {
      case '/account/usage':
        return (
          <div className="space-y-6">
            {/* Credits Remaining Progress */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#9C92A6]">
                    {planDef.name} Plan Allowance ({planDef.resetCadence === 'daily' ? 'Daily' : 'Monthly'})
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#ECE5F2] tabular-nums">
                    {user.creditsRemaining}{' '}
                    <span className="text-sm font-normal text-[#9C92A6]">
                      / {maxCredits} credits remaining
                    </span>
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs">
                  <p className="text-[#9C92A6]">Next reset</p>
                  <p className="mt-0.5 font-mono font-medium text-[#D4A5FF]">
                    {formatDate(user.creditsResetAt)}
                  </p>
                </div>
              </div>

              <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full border border-[#261F2E] bg-[#0B0A0F]">
                <div
                  className="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300"
                  style={{
                    width: `${creditsPct}%`,
                    backgroundImage: 'linear-gradient(90deg, #D4A5FF 0%, #E288B8 100%)',
                  }}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9C92A6]">
                <span>Local PDF, Business, and Creative Lab tools consume 0 credits.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/account/billing')}
                  className="font-semibold text-[#D4A5FF] hover:underline"
                >
                  Change plan →
                </button>
              </div>
            </div>

            {/* Credit Cost Table */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                Transparent AI Tool Credit Costs
              </h2>
              <p className="mt-1 text-xs text-[#9C92A6]">
                Exact cost displayed on every AI tool action button before submission. No “unlimited AI” claims.
              </p>

              <div className="mt-4 overflow-x-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                <table className="w-full min-w-[400px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                      <th className="px-4 py-2.5 font-medium">AI Tool</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 text-right font-medium">Cost per Run</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#261F2E]">
                    {(Object.keys(AI_TOOL_CREDIT_COSTS) as AiToolId[]).map((toolId) => (
                      <tr key={toolId}>
                        <td className="px-4 py-2.5 font-medium text-[#ECE5F2]">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/ai/${toolId}`)}
                            className="hover:text-[#D4A5FF] transition-colors"
                          >
                            {AI_TOOL_LABELS[toolId]}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-[#9C92A6]">
                          {toolId === 'resume-analyzer' || toolId === 'contract-analyzer'
                            ? 'Review & Audit'
                            : toolId === 'chat-with-pdf'
                              ? 'Document Q&A'
                              : toolId === 'pdf-summary'
                                ? 'Summarization'
                                : toolId === 'document-extractor'
                                  ? 'Field Extraction'
                                  : 'Translation'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#D4A5FF] tabular-nums">
                          {AI_TOOL_CREDIT_COSTS[toolId]}{' '}
                          {AI_TOOL_CREDIT_COSTS[toolId] === 1 ? 'credit' : 'credits'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent UsageRecord Log */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                Recent Usage Ledger
              </h2>
              <p className="mt-1 text-xs text-[#9C92A6]">
                Logs only tool ID, provider, model, credits used, and timestamp — never document text or sensitive filenames.
              </p>

              {account.usageRecords.length === 0 ? (
                <p className="mt-5 rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F] p-6 text-center text-xs text-[#9C92A6]">
                  No AI usage recorded yet in this session. Run any tool in AI Workspace to see ledger entries appear here.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                        <th className="px-4 py-2.5 font-medium">Tool</th>
                        <th className="px-4 py-2.5 font-medium">Provider</th>
                        <th className="px-4 py-2.5 font-medium">Model</th>
                        <th className="px-4 py-2.5 text-right font-medium">Credits</th>
                        <th className="px-4 py-2.5 text-right font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#261F2E]">
                      {account.usageRecords.map((rec) => (
                        <tr key={rec.id}>
                          <td className="px-4 py-2.5 font-medium text-[#ECE5F2]">{rec.tool}</td>
                          <td className="px-4 py-2.5 font-mono uppercase text-[#9C92A6]">
                            {rec.provider}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#9C92A6]">
                            {rec.model}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#D4A5FF] tabular-nums">
                            −{rec.creditsUsed}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[11px] text-[#9C92A6] tabular-nums">
                            {formatTimestamp(rec.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );

      case '/account/saved-documents':
        return (
          <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                  Saved Documents
                </h2>
                <p className="mt-1 text-xs text-[#9C92A6]">
                  Opted-in invoices, quotations, and summaries stored in your account (metadata only).
                </p>
              </div>
              <span className="font-mono text-xs text-[#9C92A6] tabular-nums">
                {account.savedDocuments.length}{' '}
                {account.savedDocuments.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {account.savedDocuments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F] p-8 text-center text-xs text-[#9C92A6]">
                <p>No saved documents yet.</p>
                <p className="mt-1">
                  Use <strong className="text-[#ECE5F2]">Save to Account</strong> inside Business Tools or PDF Summary to archive metadata here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#261F2E] overflow-hidden rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                {account.savedDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#ECE5F2]">{doc.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#9C92A6]">
                        {doc.toolType} · Updated {formatDate(doc.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingDoc(doc)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#16121B] px-2.5 text-xs text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#D4A5FF]" aria-hidden="true" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#16121B] px-2.5 text-xs text-[#9C92A6] hover:border-rose-500/50 hover:text-rose-400"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {viewingDoc && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="View saved document"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0A0F]/80 px-4 backdrop-blur-sm"
                onClick={() => setViewingDoc(null)}
              >
                <div
                  className="w-full max-w-lg rounded-xl border border-[#261F2E] bg-[#1B1622] p-5 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-[#ECE5F2]">
                        {viewingDoc.title}
                      </h3>
                      <p className="font-mono text-[11px] text-[#9C92A6]">
                        {viewingDoc.toolType} · {formatTimestamp(viewingDoc.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingDoc(null)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9C92A6] hover:text-[#ECE5F2]"
                      aria-label="Close document preview"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <pre className="mt-4 max-h-72 overflow-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 font-mono text-[11px] text-[#ECE5F2]">
                    {JSON.stringify(viewingDoc.metadataJson, null, 2)}
                  </pre>
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadJson(
                          JSON.stringify(viewingDoc, null, 2),
                          `${viewingDoc.id}.json`
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs text-[#ECE5F2]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingDoc(null)}
                      className="btn-mauve-primary inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case '/account/history':
        return (
          <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                  Recently Used Tools
                </h2>
                <p className="mt-1 text-xs text-[#9C92A6]">
                  Local navigation timeline so you can jump back into any tool quickly.
                </p>
              </div>
              {account.history.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-xs text-[#9C92A6] hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Clear History
                </button>
              )}
            </div>

            {account.history.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F] p-8 text-center text-xs text-[#9C92A6]">
                No tool visits logged yet. Open any PDF, AI, Business, or Creative Lab tool to build your timeline.
              </p>
            ) : (
              <div className="divide-y divide-[#261F2E] overflow-hidden rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                {account.history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#ECE5F2]">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#9C92A6]">
                        {item.categoryLabel} · {formatTimestamp(item.visitedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.route)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#16121B] px-3 font-medium text-[#D4A5FF] hover:border-[#D4A5FF]/60"
                    >
                      Re-open
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case '/account/billing':
        return (
          <div className="space-y-6">
            {/* Mandatory Payment Gateway Notice */}
            <div
              role="note"
              className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Connect payment gateway before live launch</p>
                <p className="leading-relaxed text-amber-100/85">
                  Payment history saves automatically to your account. Live UPI and card billing activates once payment checkout is enabled for your workspace.
                </p>
              </div>
            </div>

            {/* Current Plan Summary */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#9C92A6]">Current Plan</p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#ECE5F2]">
                    {planDef.name}{' '}
                    <span className="font-mono text-sm font-normal text-[#D4A5FF]">
                      ({formatINRCompact(planDef.monthlyPriceInr)}
                      {planDef.monthlyPriceInr === 0 ? '' : '/mo'})
                    </span>
                  </h2>
                  <p className="mt-1 text-xs text-[#9C92A6]">
                    {planDef.aiQuotaLabel} · Resets {formatDate(user.creditsResetAt)}
                  </p>
                </div>

                <div
                  className="inline-flex items-center gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1"
                  role="group"
                  aria-label="Billing cycle"
                >
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`h-8 rounded px-3 text-xs font-medium ${
                      billingCycle === 'monthly'
                        ? 'bg-[#1B1622] text-[#ECE5F2]'
                        : 'text-[#9C92A6]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`h-8 rounded px-3 text-xs font-medium ${
                      billingCycle === 'annual'
                        ? 'bg-[#1B1622] text-[#D4A5FF]'
                        : 'text-[#9C92A6]'
                    }`}
                  >
                    Annual (Pro ₹799/yr)
                  </button>
                </div>
              </div>
            </div>

            {/* Plan Upgrade/Downgrade Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PLAN_DEFINITIONS.map((tier) => {
                const isCurrent = user.plan === tier.id;
                const isAnnualPro =
                  billingCycle === 'annual' && tier.id === 'PRO' && tier.annualPriceInr;
                const displayPrice = isAnnualPro
                  ? formatINRCompact(tier.annualPriceInr!)
                  : formatINRCompact(tier.monthlyPriceInr);
                const cadence =
                  tier.monthlyPriceInr === 0 ? 'forever' : isAnnualPro ? '/ yr' : '/ mo';

                return (
                  <div
                    key={tier.id}
                    className={`flex flex-col justify-between rounded-xl border p-5 ${
                      isCurrent
                        ? 'border-[#D4A5FF] bg-[#1B1622]'
                        : tier.highlighted
                          ? 'border-[#E288B8]/70 bg-[#16121B]'
                          : 'border-[#261F2E] bg-[#16121B]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#ECE5F2]">
                          {tier.name}
                        </h3>
                        {isCurrent && (
                          <span className="rounded bg-[#D4A5FF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#D4A5FF]">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex items-baseline gap-1">
                        <span className="font-display text-2xl font-bold text-[#ECE5F2] tabular-nums">
                          {displayPrice}
                        </span>
                        <span className="text-xs text-[#9C92A6]">{cadence}</span>
                      </div>
                      <p className="mt-2 font-mono text-[11px] text-[#D4A5FF]">
                        {tier.aiQuotaLabel}
                      </p>
                      <ul className="mt-4 space-y-2 text-[11px] text-[#9C92A6]">
                        {tier.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => onSelectPlan(tier.id, billingCycle)}
                      className={`mt-5 flex h-10 w-full items-center justify-center rounded-lg text-xs font-semibold transition-colors disabled:opacity-45 ${
                        isCurrent
                          ? 'border border-[#D4A5FF]/40 bg-[#0B0A0F] text-[#D4A5FF]'
                          : 'btn-mauve-primary'
                      }`}
                    >
                      {isCurrent ? 'Active Plan' : `Upgrade to ${tier.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case '/account/profile':
      default:
        return (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#261F2E] pb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                    Profile Details
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9C92A6]">
                    Member since {formatDate(user.createdAt)} · Authenticated account
                  </p>
                </div>
                <span className="inline-flex items-center rounded-lg border border-[#D4A5FF]/40 bg-[#D4A5FF]/10 px-3 py-1 font-mono text-xs font-semibold text-[#D4A5FF]">
                  {planDef.id} PLAN
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanEmail = emailDraft.trim();
                  if (!cleanEmail || !cleanEmail.includes('@')) {
                    onNotify('Enter a valid email address.');
                    return;
                  }
                  onUpdateProfile(nameDraft.trim() || 'Workspace Member', cleanEmail);
                }}
                className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
              >
                <div>
                  <label htmlFor="profile-name" className="block text-xs font-medium text-[#ECE5F2]">
                    Display Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-email" className="block text-xs font-medium text-[#ECE5F2]">
                    Email Address
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2 pt-2">
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center justify-center rounded-lg btn-mauve-primary px-5 text-xs font-semibold transition-colors"
                  >
                    Save Profile
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-4 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              </form>
            </div>

            {/* Data Export & Account Deletion */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5">
                <h3 className="font-display text-sm font-semibold text-[#ECE5F2]">
                  Export Account Data
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9C92A6]">
                  Download your profile, activity log, saved documents, and tool history as a single file.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    downloadJson(exportAccountDataJson(account), 'thedocsy-account-export.json');
                    onNotify('Account data JSON downloaded.');
                  }}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                >
                  <Download className="h-3.5 w-3.5 text-[#D4A5FF]" aria-hidden="true" />
                  Export JSON
                </button>
              </div>

              <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-5">
                <h3 className="font-display text-sm font-semibold text-rose-200">
                  Delete Account
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-rose-200/80">
                  Permanently deletes your account, usage history, saved documents, and associated records.
                </p>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-500/45 bg-[#0B0A0F] px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete Account Data
                  </button>
                ) : (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onDeleteAccount}
                      className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="inline-flex h-9 items-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-xs text-[#ECE5F2]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#ECE5F2] sm:text-3xl">
            Account Workspace
          </h1>
          <p className="mt-1.5 text-sm text-[#9C92A6]">
            {user.name} · <span className="font-mono text-xs">{user.email}</span>
          </p>
        </div>
        <PrivacyBadge label="Saved to your account" />
      </div>

      {/* Sub-navigation tabs */}
      <nav aria-label="Account sections" className="mt-6 flex flex-wrap gap-2">
        {ACCOUNT_TABS.map(({ label, route, icon: Icon }) => {
          const active = path === route;
          return (
            <button
              key={route}
              type="button"
              onClick={() => onNavigate(route)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                  : 'border-[#261F2E] bg-[#16121B] text-[#9C92A6] hover:text-[#ECE5F2]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="mt-6">{renderSection()}</div>
    </div>
  );
}
