import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Cpu,
  CreditCard,
  Download,
  Inbox,
  LayoutDashboard,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { ALL_TOOLS } from '../../data/tools';
import {
  addAdminBlockedIp,
  createAdminCoupon,
  deleteAdminCoupon,
  deleteAdminUser,
  fetchAdminCoupons,
  fetchAdminFeatures,
  fetchAdminLogs,
  fetchAdminOverview,
  fetchAdminSettings,
  fetchAdminTickets,
  fetchAdminUsers,
  patchAdminFeature,
  patchAdminSettings,
  patchAdminTicket,
  patchAdminUser,
  refundPaymentAdmin,
  removeAdminBlockedIp,
  toggleAdminCoupon,
  type AdminOverviewResponse,
} from '../../lib/account/api';
import { PLANS_BY_ID, type PlanId } from '../../lib/account/plans';
import {
  exportFullBackupJson,
  type AccountUser,
  type AdminAuditLogEntry,
  type BlockedIpEntry,
  type CouponEntry,
  type FeatureAccessLevel,
  type FeatureFlagEntry,
  type SubscriptionEventEntry,
  type SupportTicketEntry,
  type SupportTicketStatus,
  type SystemConfigState,
  type UsageRecordEntry,
} from '../../lib/account/store';
import { formatINRCompact } from '../../lib/business/calc';
import { PrivacyBadge } from '../tools/PrivacyBadge';
import { DocumentScanLoader } from '../ui/DocumentLoader';

type AdminTab =
  | 'overview'
  | 'users'
  | 'tools'
  | 'coupons'
  | 'ai'
  | 'revenue'
  | 'support'
  | 'security';

interface AdminViewProps {
  currentUser: AccountUser | null;
  systemConfig: SystemConfigState;
  featureFlags: FeatureFlagEntry[];
  onSystemConfigChanged: (config: SystemConfigState) => void;
  onFeatureFlagChanged: (flag: FeatureFlagEntry) => void;
  onCurrentUserUpdated: (user: AccountUser) => void;
  onOpenSignIn: () => void;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'tools', label: 'Tools & Features', icon: SlidersHorizontal },
  { id: 'coupons', label: 'Coupons & Referrals', icon: Tag },
  { id: 'ai', label: 'AI Control', icon: Cpu },
  { id: 'revenue', label: 'Revenue & Refunds', icon: CreditCard },
  { id: 'support', label: 'Support Inbox', icon: Inbox },
  { id: 'security', label: 'Security & Audit', icon: Shield },
];

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminView({
  currentUser,
  systemConfig,
  featureFlags,
  onSystemConfigChanged,
  onFeatureFlagChanged,
  onCurrentUserUpdated,
  onOpenSignIn,
  onNavigate,
  onNotify,
}: AdminViewProps) {
  const isAdmin = currentUser?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Live PostgreSQL-backed state (no hardcoded seed data)
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [coupons, setCoupons] = useState<CouponEntry[]>([]);
  const [tickets, setTickets] = useState<SupportTicketEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [usageRecords, setUsageRecords] = useState<UsageRecordEntry[]>([]);
  const [subscriptionEvents, setSubscriptionEvents] = useState<SubscriptionEventEntry[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIpEntry[]>([]);

  // Filter / form states
  const [userSearch, setUserSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<'ALL' | PlanId>('ALL');
  const [customCreditMap, setCustomCreditMap] = useState<Record<string, string>>({});
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);

  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDiscount, setNewCouponDiscount] = useState(25);
  const [newCouponMaxUses, setNewCouponMaxUses] = useState(100);
  const [newCouponExpiry, setNewCouponExpiry] = useState('2027-12-31');
  const [newCouponPlans, setNewCouponPlans] = useState<PlanId[]>(['STARTER', 'PRO', 'BUSINESS']);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [newIp, setNewIp] = useState('');
  const [newIpReason, setNewIpReason] = useState('');

  // Local editable drafts for Site Settings / Referrals / Spend Cap
  const [bannerDraft, setBannerDraft] = useState(systemConfig.announcementBanner);
  const [spendCapDraft, setSpendCapDraft] = useState(String(systemConfig.dailyAiSpendCapInr));
  const [referralDraft, setReferralDraft] = useState(String(systemConfig.referralBonusCredits));

  useEffect(() => {
    setBannerDraft(systemConfig.announcementBanner);
    setSpendCapDraft(String(systemConfig.dailyAiSpendCapInr));
    setReferralDraft(String(systemConfig.referralBonusCredits));
  }, [
    systemConfig.announcementBanner,
    systemConfig.dailyAiSpendCapInr,
    systemConfig.referralBonusCredits,
  ]);

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [ov, usrRes, featRes, cpnRes, tktRes, setRes, logRes] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers({ search: userSearch, plan: planFilter }),
        fetchAdminFeatures(),
        fetchAdminCoupons(),
        fetchAdminTickets(),
        fetchAdminSettings(),
        fetchAdminLogs(),
      ]);
      setOverview(ov);
      setUsers(usrRes.users);
      featRes.featureFlags.forEach((f) => onFeatureFlagChanged(f));
      setCoupons(cpnRes.coupons);
      setTickets(tktRes.tickets);
      onSystemConfigChanged(setRes.systemConfig);
      setAuditLogs(logRes.auditLogs);
      setUsageRecords(logRes.usageRecords);
      setSubscriptionEvents(logRes.subscriptionEvents);
      setBlockedIps(logRes.blockedIps);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load live admin data from PostgreSQL.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, onFeatureFlagChanged, onSystemConfigChanged, planFilter, userSearch]);

  const loadUsersFiltered = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const usrRes = await fetchAdminUsers({ search: userSearch, plan: planFilter });
      setUsers(usrRes.users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to search users.');
    }
  }, [isAdmin, onNotify, planFilter, userSearch]);

  useEffect(() => {
    if (isAdmin) {
      void loadAllAdminData();
    }
    // Load initial snapshot once when entering /admin or becoming admin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // Admin role protection gate
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#ECE5F2] sm:text-3xl">
              Admin Console
            </h1>
            <p className="mt-1.5 text-sm text-[#9C92A6]">
              Restricted operational console for administrators only.
            </p>
          </div>
          <PrivacyBadge label="Saved to your account" />
        </div>

        <div className="mt-8 rounded-xl border border-[#261F2E] bg-[#16121B] p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E288B8]/40 bg-[#E288B8]/15 text-[#E288B8]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-[#ECE5F2]">
            Administrator access required
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#9C92A6]">
            Only accounts with <code className="font-mono text-[#ECE5F2]">role === &quot;ADMIN&quot;</code> verified against Supabase PostgreSQL can open this workspace. Sign in using your server-configured admin email address.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="h-10 rounded-lg btn-mauve-primary px-5 text-xs font-semibold"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="h-10 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-5 text-xs font-medium text-[#ECE5F2]"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const refreshLogsAndOverview = async () => {
    try {
      const [ov, logRes] = await Promise.all([fetchAdminOverview(), fetchAdminLogs()]);
      setOverview(ov);
      setAuditLogs(logRes.auditLogs);
      setUsageRecords(logRes.usageRecords);
      setSubscriptionEvents(logRes.subscriptionEvents);
      setBlockedIps(logRes.blockedIps);
    } catch {
      // ignore secondary refresh errors
    }
  };

  const handlePatchUser = async (
    userId: string,
    patch: Parameters<typeof patchAdminUser>[1],
    successMsg: string
  ) => {
    try {
      const { user } = await patchAdminUser(userId, patch);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      if (currentUser?.id === user.id) {
        onCurrentUserUpdated(user);
      }
      onNotify(successMsg);
      void refreshLogsAndOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'User update failed.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      await deleteAdminUser(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteUserId(null);
      onNotify('User account and associated records permanently deleted.');
      void refreshLogsAndOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete user.');
    }
  };

  const handleUpdateFeature = async (
    toolId: string,
    patch: { enabled?: boolean; accessLevel?: FeatureAccessLevel; creditCost?: number }
  ) => {
    try {
      const { featureFlag } = await patchAdminFeature({ toolId, ...patch });
      onFeatureFlagChanged(featureFlag);
      onNotify(`Updated feature flag for ${toolId}.`);
      void refreshLogsAndOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update feature flag.');
    }
  };

  const handleUpdateConfig = async (patch: Partial<SystemConfigState>, successMsg: string) => {
    try {
      const { systemConfig: next } = await patchAdminSettings(patch);
      onSystemConfigChanged(next);
      onNotify(successMsg);
      void refreshLogsAndOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update system settings.');
    }
  };

  const handleExportRevenueCsv = () => {
    const header = 'ID,UserEmail,Plan,Coupon,Status,AmountINR,GSTIncluded18PctINR,Gateway,Date';
    const rows = subscriptionEvents.map((ev) => {
      const gstComponent =
        ev.status === 'CAPTURED' ? ((ev.amountInr * 18) / 118).toFixed(2) : '0.00';
      return [
        ev.externalId,
        ev.userEmail,
        ev.plan,
        ev.couponCode || '',
        ev.status,
        ev.amountInr,
        gstComponent,
        ev.gateway,
        ev.createdAt,
      ].join(',');
    });
    downloadFile([header, ...rows].join('\n'), 'thedocsy-revenue-gst.csv', 'text/csv;charset=utf-8');
    onNotify('Revenue & GST CSV exported.');
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'overview': {
        const stats = overview ?? {
          totalUsers: 0,
          paidUsers: 0,
          freeUsers: 0,
          totalCreditsUsed: 0,
          totalAiCalls: 0,
          revenueCapturedInr: 0,
          openTickets: 0,
          recentPayments: [],
        };
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Total Users', value: String(stats.totalUsers), accent: 'text-[#ECE5F2]' },
                {
                  label: 'Paid / Free',
                  value: `${stats.paidUsers} / ${stats.freeUsers}`,
                  accent: 'text-[#D4A5FF]',
                },
                {
                  label: 'AI Credits Used',
                  value: String(stats.totalCreditsUsed),
                  accent: 'text-[#E288B8]',
                },
                {
                  label: 'Captured Revenue',
                  value: formatINRCompact(stats.revenueCapturedInr),
                  accent: 'text-[#D4A5FF]',
                },
                {
                  label: 'Open Tickets',
                  value: String(stats.openTickets),
                  accent: stats.openTickets > 0 ? 'text-amber-300' : 'text-[#ECE5F2]',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl border border-[#261F2E] bg-[#16121B] p-4"
                >
                  <p className="text-[11px] text-[#9C92A6]">{card.label}</p>
                  <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${card.accent}`}>
                    {card.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5">
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                Recent Payments
              </h2>
              {stats.recentPayments.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F] p-6 text-center text-xs text-[#9C92A6]">
                  No payments recorded yet. Completed or failed checkouts will appear here automatically.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                        <th className="px-4 py-2.5 font-medium">User</th>
                        <th className="px-4 py-2.5 font-medium">Plan</th>
                        <th className="px-4 py-2.5 font-medium">Amount</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 text-right font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#261F2E]">
                      {stats.recentPayments.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-4 py-2.5 text-[#ECE5F2]">{ev.userEmail}</td>
                          <td className="px-4 py-2.5 font-mono text-[#9C92A6]">{ev.plan}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-[#ECE5F2]">
                            {formatINRCompact(ev.amountInr)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                ev.status === 'CAPTURED'
                                  ? 'bg-[#D4A5FF]/15 text-[#D4A5FF]'
                                  : ev.status === 'REFUNDED'
                                    ? 'bg-amber-500/15 text-amber-200'
                                    : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {ev.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[11px] text-[#9C92A6]">
                            {formatDateTime(ev.createdAt)}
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
      }

      case 'users':
        return (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadUsersFiltered();
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-1 gap-2 sm:max-w-md">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by email, name, or referral code…"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-10 rounded-lg border border-[#261F2E] bg-[#16121B] px-3.5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60"
                >
                  Filter
                </button>
              </div>
              <select
                aria-label="Filter users by plan"
                value={planFilter}
                onChange={(e) => {
                  const next = e.target.value as 'ALL' | PlanId;
                  setPlanFilter(next);
                  void fetchAdminUsers({ search: userSearch, plan: next })
                    .then((res) => setUsers(res.users))
                    .catch((err) =>
                      onNotify(err instanceof Error ? err.message : 'Failed to filter users.')
                    );
                }}
                className="h-10 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
              >
                <option value="ALL">All Plans</option>
                <option value="FREE">FREE</option>
                <option value="STARTER">STARTER</option>
                <option value="PRO">PRO</option>
                <option value="BUSINESS">BUSINESS</option>
              </select>
            </form>

            {users.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#261F2E] bg-[#16121B] p-8 text-center text-xs text-[#9C92A6]">
                No users yet matching this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {users.map((u) => {
                  const customVal = customCreditMap[u.id] ?? '';
                  return (
                    <div
                      key={u.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        u.isBanned
                          ? 'border-rose-500/40 bg-rose-500/5'
                          : 'border-[#261F2E] bg-[#16121B]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-semibold text-[#ECE5F2]">
                              {u.name}
                            </span>
                            <span className="rounded border border-[#261F2E] bg-[#0B0A0F] px-1.5 py-0.5 font-mono text-[10px] text-[#D4A5FF]">
                              {u.plan}
                            </span>
                            {u.role === 'ADMIN' && (
                              <span className="rounded border border-[#E288B8]/45 bg-[#E288B8]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#F0A5D6]">
                                ADMIN
                              </span>
                            )}
                            {u.isBanned && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                                BANNED
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-[#9C92A6]">
                            {u.email} · Ref: {u.referralCode}
                            {u.referredBy ? ` (by ${u.referredBy})` : ''}
                          </p>
                        </div>
                        <div className="text-left sm:text-right font-mono text-xs">
                          <span className="text-[#9C92A6]">Credits: </span>
                          <span className="font-bold text-[#D4A5FF] tabular-nums">
                            {u.creditsRemaining}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-[#261F2E] pt-3 text-[11px]">
                        <select
                          aria-label={`Change plan for ${u.email}`}
                          value={u.plan}
                          onChange={(e) =>
                            void handlePatchUser(
                              u.id,
                              { plan: e.target.value as PlanId },
                              `Updated ${u.email} plan to ${e.target.value}.`
                            )
                          }
                          className="h-8 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-[#ECE5F2]"
                        >
                          <option value="FREE">FREE (₹0)</option>
                          <option value="STARTER">STARTER (₹49)</option>
                          <option value="PRO">PRO (₹99)</option>
                          <option value="BUSINESS">BUSINESS (₹299)</option>
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(u.id, { creditsDelta: 10 }, `Added +10 credits to ${u.email}.`)
                          }
                          className="h-8 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 font-mono text-[#D4A5FF] hover:border-[#D4A5FF]/60"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(u.id, { creditsDelta: 50 }, `Added +50 credits to ${u.email}.`)
                          }
                          className="h-8 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 font-mono text-[#D4A5FF] hover:border-[#D4A5FF]/60"
                        >
                          +50
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(u.id, { creditsDelta: -10 }, `Removed 10 credits from ${u.email}.`)
                          }
                          className="h-8 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 font-mono text-[#9C92A6] hover:text-[#ECE5F2]"
                        >
                          -10
                        </button>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            placeholder="±"
                            value={customVal}
                            onChange={(e) =>
                              setCustomCreditMap((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="h-8 w-16 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-[#ECE5F2]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const num = Number.parseInt(customVal, 10);
                              if (Number.isFinite(num) && num !== 0) {
                                void handlePatchUser(
                                  u.id,
                                  { creditsDelta: num },
                                  `Adjusted credits for ${u.email} by ${num}.`
                                );
                                setCustomCreditMap((prev) => ({ ...prev, [u.id]: '' }));
                              }
                            }}
                            className="h-8 rounded-md border border-[#261F2E] bg-[#1B1622] px-2 text-[#ECE5F2]"
                          >
                            Apply
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(
                              u.id,
                              { resetCredits: true },
                              `Reset credits for ${u.email} to plan allowance.`
                            )
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-[#9C92A6] hover:text-[#ECE5F2]"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Reset ({PLANS_BY_ID[u.plan].creditsAllowance})
                        </button>

                        {u.plan !== 'FREE' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handlePatchUser(
                                u.id,
                                { plan: 'FREE' },
                                `Cancelled subscription for ${u.email} (reverted to FREE).`
                              )
                            }
                            className="h-8 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 text-amber-200"
                          >
                            Cancel Sub
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(
                              u.id,
                              { isBanned: !u.isBanned },
                              u.isBanned ? `Unbanned ${u.email}.` : `Banned ${u.email}.`
                            )
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-amber-200 hover:border-amber-500/50"
                        >
                          <Ban className="h-3 w-3" aria-hidden="true" />
                          {u.isBanned ? 'Unban' : 'Ban'}
                        </button>

                        {confirmDeleteUserId === u.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u.id)}
                              className="h-8 rounded-md bg-rose-600 px-2.5 font-semibold text-white"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="h-8 rounded-md border border-[#261F2E] px-2 text-[#9C92A6]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(u.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'tools':
        return (
          <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5">
            <p className="mb-2 text-xs text-[#9C92A6]">
              Control availability, access tier, and AI credit cost across all {ALL_TOOLS.length} tools in PostgreSQL. Disabled tools immediately show a maintenance banner.
            </p>
            <p className="mb-4 rounded-lg border border-[#D4A5FF]/20 bg-[#D4A5FF]/8 px-3 py-2 text-[11px] text-[#ECE5F2]/90">
              <strong className="text-[#D4A5FF]">Note:</strong> Tools set to <code className="font-mono text-[#F0A5D6]">PAID ONLY</code> immediately show a <code className="font-mono text-[#F0A5D6]">PRO</code> lock badge and block Free/signed-out users with the Upgrade modal. <strong>Admin</strong> accounts and users on Paid plans (<code className="font-mono">STARTER / PRO / BUSINESS</code>) keep access automatically.
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                    <th className="px-4 py-2.5 font-medium">Tool</th>
                    <th className="px-4 py-2.5 font-medium">Suite</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Access</th>
                    <th className="px-4 py-2.5 text-right font-medium">Credit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#261F2E]">
                  {ALL_TOOLS.map((tool) => {
                    const flag = featureFlags.find((f) => f.toolId === tool.id);
                    const enabled = flag?.enabled ?? true;
                    const accessLevel = flag?.accessLevel ?? 'FREE';
                    const creditCost = flag?.creditCost ?? tool.creditCost ?? 0;

                    return (
                      <tr key={tool.id}>
                        <td className="px-4 py-2.5 font-medium text-[#ECE5F2]">{tool.title}</td>
                        <td className="px-4 py-2.5 text-[#9C92A6]">{tool.categoryLabel}</td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => void handleUpdateFeature(tool.id, { enabled: !enabled })}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                              enabled
                                ? 'border-[#D4A5FF]/40 bg-[#D4A5FF]/10 text-[#D4A5FF]'
                                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                            }`}
                          >
                            {enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`Access level for ${tool.title}`}
                            value={accessLevel}
                            onChange={(e) =>
                              void handleUpdateFeature(tool.id, {
                                accessLevel: e.target.value as FeatureAccessLevel,
                              })
                            }
                            className="h-8 rounded border border-[#261F2E] bg-[#16121B] px-2 font-mono text-[11px] text-[#ECE5F2]"
                          >
                            <option value="FREE">FREE</option>
                            <option value="PAID">PAID ONLY</option>
                          </select>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {tool.category === 'ai' ? (
                            <input
                              type="number"
                              min={1}
                              max={25}
                              aria-label={`Credit cost for ${tool.title}`}
                              defaultValue={creditCost}
                              key={`${tool.id}-${creditCost}`}
                              onBlur={(e) => {
                                const parsed = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                                if (parsed !== creditCost) {
                                  void handleUpdateFeature(tool.id, { creditCost: parsed });
                                }
                              }}
                              className="h-8 w-16 rounded border border-[#261F2E] bg-[#16121B] px-2 text-right font-mono text-xs text-[#D4A5FF]"
                            />
                          ) : (
                            <span className="font-mono text-[11px] text-[#9C92A6]">0 (local)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'coupons':
        return (
          <div className="space-y-6">
            {/* Global Referral Bonus */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                  Global Referral Bonus Credits
                </h2>
                <p className="mt-1 text-xs text-[#9C92A6]">
                  Granted automatically when a new user signs up with a valid referral code.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={500}
                  aria-label="Referral bonus credits"
                  value={referralDraft}
                  onChange={(e) => setReferralDraft(e.target.value)}
                  className="h-9 w-24 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#D4A5FF]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateConfig(
                      { referralBonusCredits: Math.max(0, Number.parseInt(referralDraft, 10) || 0) },
                      'Referral bonus credits saved.'
                    )
                  }
                  className="h-9 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-3 text-xs font-semibold text-[#D4A5FF]"
                >
                  Save
                </button>
              </div>
            </div>

            {/* Create Coupon */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const code = newCouponCode.trim().toUpperCase();
                if (!code) return;
                try {
                  const { coupon } = await createAdminCoupon({
                    code,
                    discountPercent: Math.max(1, Math.min(95, newCouponDiscount)),
                    validPlans:
                      newCouponPlans.length > 0 ? newCouponPlans : ['STARTER', 'PRO', 'BUSINESS'],
                    maxUses: Math.max(1, newCouponMaxUses),
                    expiresAt: newCouponExpiry || undefined,
                  });
                  setCoupons((prev) => [coupon, ...prev]);
                  setNewCouponCode('');
                  onNotify(`Coupon ${coupon.code} created.`);
                  void refreshLogsAndOverview();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Could not create coupon.');
                }
              }}
              className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-4 text-xs"
            >
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                Create Promo Coupon
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="CODE (e.g. LAUNCH50)"
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  className="h-9 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-[#ECE5F2]"
                />
                <input
                  type="number"
                  min={1}
                  max={95}
                  placeholder="Discount %"
                  value={newCouponDiscount}
                  onChange={(e) => setNewCouponDiscount(Number(e.target.value) || 10)}
                  className="h-9 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-[#ECE5F2]"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Max uses"
                  value={newCouponMaxUses}
                  onChange={(e) => setNewCouponMaxUses(Number(e.target.value) || 100)}
                  className="h-9 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-[#ECE5F2]"
                />
                <input
                  type="date"
                  value={newCouponExpiry}
                  onChange={(e) => setNewCouponExpiry(e.target.value)}
                  className="h-9 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-[#ECE5F2]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3">
                  {(['STARTER', 'PRO', 'BUSINESS'] as PlanId[]).map((pid) => (
                    <label
                      key={pid}
                      className="inline-flex items-center gap-1.5 cursor-pointer text-[#ECE5F2]"
                    >
                      <input
                        type="checkbox"
                        checked={newCouponPlans.includes(pid)}
                        onChange={(e) =>
                          setNewCouponPlans((prev) =>
                            e.target.checked ? [...prev, pid] : prev.filter((p) => p !== pid)
                          )
                        }
                        className="accent-[#D4A5FF]"
                      />
                      {pid}
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg btn-mauve-primary px-4 font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Coupon
                </button>
              </div>
            </form>

            {/* Coupon List */}
            {coupons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#261F2E] bg-[#16121B] p-8 text-center text-xs text-[#9C92A6]">
                No coupons created yet. Use the form above to add a promo code.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#261F2E] bg-[#16121B]">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                      <th className="px-4 py-2.5 font-medium">Code</th>
                      <th className="px-4 py-2.5 font-medium">Discount</th>
                      <th className="px-4 py-2.5 font-medium">Plans</th>
                      <th className="px-4 py-2.5 font-medium">Usage</th>
                      <th className="px-4 py-2.5 font-medium">Expiry</th>
                      <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#261F2E]">
                    {coupons.map((c) => (
                      <tr key={c.code}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#D4A5FF]">
                          {c.code}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#ECE5F2]">{c.discountPercent}%</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#9C92A6]">
                          {c.validPlans.join(', ')}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#ECE5F2]">
                          {c.usedCount} / {c.maxUses}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#9C92A6]">
                          {c.expiresAt ? c.expiresAt.slice(0, 10) : 'Never'}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const { coupon } = await toggleAdminCoupon({ code: c.code });
                                setCoupons((prev) =>
                                  prev.map((row) => (row.code === coupon.code ? coupon : row))
                                );
                                void refreshLogsAndOverview();
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'Failed to toggle coupon.'
                                );
                              }
                            }}
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              c.isActive
                                ? 'border-[#D4A5FF]/40 text-[#D4A5FF]'
                                : 'border-[#261F2E] text-[#9C92A6]'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteAdminCoupon(c.code);
                                setCoupons((prev) => prev.filter((row) => row.code !== c.code));
                                onNotify(`Coupon ${c.code} deleted.`);
                                void refreshLogsAndOverview();
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'Failed to delete coupon.'
                                );
                              }
                            }}
                            aria-label={`Delete coupon ${c.code}`}
                            className="rounded border border-rose-500/40 px-2 py-0.5 text-[10px] text-rose-300"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );

      case 'ai': {
        const creditsSum = usageRecords.reduce((acc, r) => acc + r.creditsUsed, 0);
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                  Active AI Provider
                </h2>
                <p className="text-xs text-[#9C92A6]">
                  Stored in <code className="font-mono text-[#ECE5F2]">SystemConfig</code>. Server env{' '}
                  <code className="font-mono text-[#ECE5F2]">AI_PROVIDER</code> provides the default fallback.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['gemini', 'groq', 'openrouter'] as const).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() =>
                        void handleUpdateConfig(
                          { activeAiProvider: prov },
                          `Active AI provider preference set to ${prov}.`
                        )
                      }
                      className={`h-10 rounded-lg border font-mono text-xs uppercase font-semibold ${
                        systemConfig.activeAiProvider === prov
                          ? 'border-[#D4A5FF] bg-[#D4A5FF]/15 text-[#D4A5FF]'
                          : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                  Daily AI Spend Guardrail (₹)
                </h2>
                <p className="text-xs text-[#9C92A6]">
                  Soft daily ceiling saved in PostgreSQL for operator awareness.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step={50}
                    aria-label="Daily AI spend cap in INR"
                    value={spendCapDraft}
                    onChange={(e) => setSpendCapDraft(e.target.value)}
                    className="h-10 w-36 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-sm text-[#D4A5FF]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateConfig(
                        { dailyAiSpendCapInr: Math.max(0, Number.parseInt(spendCapDraft, 10) || 0) },
                        'Daily AI spend guardrail saved.'
                      )
                    }
                    className="h-10 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-4 text-xs font-semibold text-[#D4A5FF]"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#ECE5F2]">
                  <Activity className="h-4 w-4 text-[#D4A5FF]" aria-hidden="true" />
                  <span>Recent Metadata-Only AI Usage Ledger</span>
                </div>
                <span className="font-mono text-xs text-[#9C92A6]">
                  {usageRecords.length} runs · {creditsSum} credits
                </span>
              </div>

              {usageRecords.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F] p-6 text-center text-xs text-[#9C92A6]">
                  No AI requests recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#261F2E] bg-[#0B0A0F] max-h-80">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                        <th className="px-4 py-2 font-medium">Tool</th>
                        <th className="px-4 py-2 font-medium">Provider</th>
                        <th className="px-4 py-2 font-medium">Model</th>
                        <th className="px-4 py-2 text-right font-medium">Credits</th>
                        <th className="px-4 py-2 text-right font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#261F2E]">
                      {usageRecords.map((rec) => (
                        <tr key={rec.id}>
                          <td className="px-4 py-2 text-[#ECE5F2]">{rec.tool}</td>
                          <td className="px-4 py-2 font-mono uppercase text-[#9C92A6]">
                            {rec.provider}
                          </td>
                          <td className="px-4 py-2 font-mono text-[11px] text-[#9C92A6]">
                            {rec.model}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-semibold text-[#D4A5FF]">
                            −{rec.creditsUsed}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-[11px] text-[#9C92A6]">
                            {formatDateTime(rec.createdAt)}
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
      }

      case 'revenue': {
        const capturedTotal = subscriptionEvents
          .filter((e) => e.status === 'CAPTURED')
          .reduce((s, e) => s + e.amountInr, 0);
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#ECE5F2]">
                  Subscription Payments, Refunds &amp; GST
                </h2>
                <p className="text-xs text-[#9C92A6]">
                  Captured total: {formatINRCompact(capturedTotal)} (18% GST inclusive estimate exported in CSV).
                </p>
              </div>
              <button
                type="button"
                disabled={subscriptionEvents.length === 0}
                onClick={handleExportRevenueCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-3.5 text-xs font-semibold text-[#D4A5FF] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Revenue &amp; GST CSV
              </button>
            </div>

            {subscriptionEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#261F2E] bg-[#16121B] p-8 text-center text-xs text-[#9C92A6]">
                No payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#261F2E] bg-[#16121B]">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#261F2E] bg-[#1B1622]/60 text-[#9C92A6]">
                      <th className="px-4 py-2.5 font-medium">Payment ID</th>
                      <th className="px-4 py-2.5 font-medium">Customer</th>
                      <th className="px-4 py-2.5 font-medium">Plan</th>
                      <th className="px-4 py-2.5 font-medium">Coupon</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#261F2E]">
                    {subscriptionEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#9C92A6]">
                          {ev.externalId}
                        </td>
                        <td className="px-4 py-2.5 text-[#ECE5F2]">{ev.userEmail}</td>
                        <td className="px-4 py-2.5 font-mono text-[#ECE5F2]">{ev.plan}</td>
                        <td className="px-4 py-2.5 font-mono text-[#9C92A6]">
                          {ev.couponCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-[#ECE5F2]">
                          {formatINRCompact(ev.amountInr)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              ev.status === 'CAPTURED'
                                ? 'bg-[#D4A5FF]/15 text-[#D4A5FF]'
                                : ev.status === 'REFUNDED'
                                  ? 'bg-amber-500/15 text-amber-200'
                                  : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {ev.status === 'CAPTURED' ? (
                            <button
                              type="button"
                              disabled={refundingId === ev.id}
                              onClick={async () => {
                                setRefundingId(ev.id);
                                try {
                                  await refundPaymentAdmin({
                                    paymentId: ev.externalId,
                                    amountInr: ev.amountInr,
                                  });
                                  onNotify(`Refunded ${ev.externalId} and reverted user to FREE.`);
                                  await loadAllAdminData();
                                } catch (err) {
                                  onNotify(
                                    err instanceof Error ? err.message : 'Refund failed.'
                                  );
                                } finally {
                                  setRefundingId(null);
                                }
                              }}
                              className="rounded border border-rose-500/45 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              {refundingId === ev.id ? 'Refunding…' : 'Refund & Revert'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#9C92A6]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }

      case 'support':
        return (
          <div className="space-y-4">
            {tickets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#261F2E] bg-[#16121B] p-8 text-center text-xs text-[#9C92A6]">
                No support tickets yet. Messages submitted from /contact will appear here.
              </div>
            ) : (
              tickets.map((tkt) => (
                <div
                  key={tkt.id}
                  className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-sm font-semibold text-[#ECE5F2]">
                        {tkt.subject}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#9C92A6]">
                        {tkt.email} · {formatDateTime(tkt.createdAt)}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for ${tkt.subject}`}
                      value={tkt.status}
                      onChange={async (e) => {
                        try {
                          const { ticket } = await patchAdminTicket({
                            id: tkt.id,
                            status: e.target.value as SupportTicketStatus,
                          });
                          setTickets((prev) =>
                            prev.map((row) => (row.id === ticket.id ? ticket : row))
                          );
                          onNotify('Support ticket status updated.');
                          void refreshLogsAndOverview();
                        } catch (err) {
                          onNotify(
                            err instanceof Error ? err.message : 'Failed to update ticket status.'
                          );
                        }
                      }}
                      className="h-8 rounded-md border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-[11px] text-[#D4A5FF]"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                    </select>
                  </div>
                  <p className="text-[#ECE5F2]/90 leading-relaxed">{tkt.message}</p>
                  {tkt.replyNote && (
                    <div className="rounded-lg border border-[#D4A5FF]/30 bg-[#D4A5FF]/5 p-2.5 text-[11px] text-[#ECE5F2]">
                      <span className="font-semibold text-[#D4A5FF]">Internal reply note: </span>
                      {tkt.replyNote}
                    </div>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row pt-2 border-t border-[#261F2E]">
                    <input
                      type="text"
                      placeholder="Add quick reply note…"
                      value={replyDrafts[tkt.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [tkt.id]: e.target.value }))
                      }
                      className="h-9 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-[#ECE5F2]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const note = (replyDrafts[tkt.id] ?? '').trim();
                        if (!note) return;
                        try {
                          const { ticket } = await patchAdminTicket({
                            id: tkt.id,
                            replyNote: note,
                          });
                          setTickets((prev) =>
                            prev.map((row) => (row.id === ticket.id ? ticket : row))
                          );
                          setReplyDrafts((prev) => ({ ...prev, [tkt.id]: '' }));
                          onNotify('Internal reply note saved.');
                          void refreshLogsAndOverview();
                        } catch (err) {
                          onNotify(
                            err instanceof Error ? err.message : 'Failed to save reply note.'
                          );
                        }
                      }}
                      className="h-9 rounded-lg btn-mauve-primary px-4 font-semibold"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        );

      case 'security':
      default:
        return (
          <div className="space-y-6">
            {/* Site Settings */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                  Global Site Settings
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(
                      exportFullBackupJson({
                        systemConfig,
                        featureFlags,
                        coupons,
                        users,
                        subscriptionEvents,
                        usageRecords,
                        supportTickets: tickets,
                        blockedIps,
                        auditLogs,
                      }),
                      'thedocsy-admin-backup.json',
                      'application/json'
                    );
                    onNotify('Full admin JSON backup downloaded.');
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-3.5 font-semibold text-[#D4A5FF]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Full Backup (JSON)
                </button>
              </div>

              <div>
                <label htmlFor="admin-announcement" className="block font-medium text-[#ECE5F2]">
                  Global Announcement Banner (leave blank to hide)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="admin-announcement"
                    type="text"
                    value={bannerDraft}
                    onChange={(e) => setBannerDraft(e.target.value)}
                    placeholder="e.g., Scheduled maintenance tonight at 11 PM IST."
                    className="h-10 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-[#ECE5F2]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateConfig(
                        { announcementBanner: bannerDraft.trim() },
                        'Announcement banner updated.'
                      )
                    }
                    className="h-10 rounded-lg btn-mauve-primary px-4 font-semibold"
                  >
                    Save Banner
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer text-[#ECE5F2]">
                <input
                  type="checkbox"
                  checked={systemConfig.maintenanceMode}
                  onChange={(e) =>
                    void handleUpdateConfig(
                      { maintenanceMode: e.target.checked },
                      e.target.checked
                        ? 'Maintenance mode enabled.'
                        : 'Maintenance mode disabled.'
                    )
                  }
                  className="h-4 w-4 accent-rose-500"
                />
                <span>Enable Maintenance Mode (admins still access /admin)</span>
              </label>
            </div>

            {/* IP Blocklist */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-4 text-xs">
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                IP Blocklist
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newIp.trim()) return;
                  try {
                    const { blockedIp } = await addAdminBlockedIp({
                      ip: newIp.trim(),
                      reason: newIpReason.trim() || 'Abuse / rate-limit violation',
                    });
                    setBlockedIps((prev) => [
                      blockedIp,
                      ...prev.filter((b) => b.id !== blockedIp.id),
                    ]);
                    setNewIp('');
                    setNewIpReason('');
                    onNotify(`Blocked IP ${blockedIp.ip}.`);
                    void refreshLogsAndOverview();
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Failed to block IP.');
                  }
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  required
                  value={newIp}
                  onChange={(e) => setNewIp(e.target.value)}
                  placeholder="IP address (e.g. 203.0.113.42)"
                  className="h-9 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-[#ECE5F2] sm:w-56"
                />
                <input
                  type="text"
                  value={newIpReason}
                  onChange={(e) => setNewIpReason(e.target.value)}
                  placeholder="Reason"
                  className="h-9 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-[#ECE5F2]"
                />
                <button
                  type="submit"
                  className="h-9 rounded-lg btn-mauve-primary px-4 font-semibold"
                >
                  Block IP
                </button>
              </form>
              {blockedIps.length === 0 ? (
                <p className="text-[#9C92A6]">No blocked IPs configured.</p>
              ) : (
                <div className="divide-y divide-[#261F2E] rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                  {blockedIps.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div>
                        <span className="font-mono font-semibold text-rose-300">{entry.ip}</span>
                        <span className="ml-2 text-[#9C92A6]">— {entry.reason}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await removeAdminBlockedIp(entry.id);
                            setBlockedIps((prev) => prev.filter((b) => b.id !== entry.id));
                            onNotify(`Unblocked ${entry.ip}.`);
                            void refreshLogsAndOverview();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Failed to unblock IP.');
                          }
                        }}
                        className="rounded border border-[#261F2E] px-2 py-0.5 text-[10px] text-[#9C92A6] hover:text-[#ECE5F2]"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admin Audit Log */}
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-5 space-y-3 text-xs">
              <h2 className="font-display text-sm font-semibold text-[#ECE5F2]">
                Admin Activity Audit Log
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-[#9C92A6]">
                  No actions logged yet. Plan changes, credit tweaks, refunds, bans, and deletions appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-[#261F2E] rounded-lg border border-[#261F2E] bg-[#0B0A0F] max-h-80 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                      <div>
                        <span className="font-mono font-semibold text-[#D4A5FF]">{log.action}</span>
                        <span className="mx-1.5 text-[#9C92A6]">→</span>
                        <span className="text-[#ECE5F2]">{log.target}</span>
                        <p className="mt-0.5 text-[11px] text-[#9C92A6]">
                          {log.details} · by {log.adminEmail}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] text-[#9C92A6]">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#ECE5F2] sm:text-3xl">
            Admin Control Console
          </h1>
          <p className="mt-1.5 text-sm text-[#9C92A6]">
            Signed in as {currentUser?.email} · Live Supabase PostgreSQL
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAllAdminData()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/60 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <PrivacyBadge label="Saved to your account" />
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          {loadError}
        </div>
      )}

      <nav aria-label="Admin sections" className="mt-6 flex flex-wrap gap-2">
        {ADMIN_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#D4A5FF]'
                  : 'border-[#261F2E] bg-[#16121B] text-[#9C92A6] hover:text-[#ECE5F2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="mt-6">
        {loading && !overview ? (
          <DocumentScanLoader label="Loading live database records…" showSkeletonGrid />
        ) : (
          renderTabContent()
        )}
      </div>
    </div>
  );
}
