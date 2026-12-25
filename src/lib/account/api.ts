import type { PlanId } from './plans';
import type {
  AccountUser,
  AdminAuditLogEntry,
  BlockedIpEntry,
  CouponEntry,
  FeatureAccessLevel,
  FeatureFlagEntry,
  SavedDocumentEntry,
  SubscriptionEventEntry,
  SupportTicketEntry,
  SupportTicketStatus,
  SystemConfigState,
  UsageRecordEntry,
} from './store';

export class ApiClientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (HTTP ${res.status}).`;
    throw new ApiClientError(msg, res.status);
  }

  return data as unknown as T;
}

// ============================================================
// Account & Public Bootstrap Endpoints
// ============================================================

export interface BootstrapResponse {
  databaseConnected: boolean;
  systemConfig: SystemConfigState;
  featureFlags: FeatureFlagEntry[];
}

export function fetchBootstrap(): Promise<BootstrapResponse> {
  return requestJson<BootstrapResponse>(`/api/account/bootstrap?t=${Date.now()}`, {
    cache: 'no-store',
  });
}

export interface AccountMeResponse {
  user: AccountUser;
  usageRecords: UsageRecordEntry[];
  savedDocuments: SavedDocumentEntry[];
}

export function fetchAccountMe(): Promise<AccountMeResponse> {
  return requestJson<AccountMeResponse>('/api/account/me', {
    cache: 'no-store',
  });
}

export interface UpsertAccountResponse extends AccountMeResponse {
  isNewUser: boolean;
  referralBonusAwarded: number;
}

export function upsertAccount(payload: {
  email: string;
  name?: string;
  referralCode?: string;
}): Promise<UpsertAccountResponse> {
  return requestJson<UpsertAccountResponse>('/api/account/upsert', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAccountProfile(payload: {
  name: string;
  email: string;
}): Promise<{ user: AccountUser }> {
  return requestJson<{ user: AccountUser }>('/api/account/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteOwnAccount(): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>('/api/account/me', {
    method: 'DELETE',
  });
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/account/logout', {
    method: 'POST',
  });
}

export function createSavedDocument(payload: {
  toolType: string;
  title: string;
  metadataJson: Record<string, unknown>;
}): Promise<{ document: SavedDocumentEntry }> {
  return requestJson<{ document: SavedDocumentEntry }>('/api/account/documents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteSavedDocument(id: string): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/account/documents?id=${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export function submitSupportTicket(payload: {
  email: string;
  subject: string;
  message: string;
}): Promise<{ ticket: SupportTicketEntry }> {
  return requestJson<{ ticket: SupportTicketEntry }>('/api/account/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================
// Admin Endpoints (Strictly guarded server-side by role === 'ADMIN')
// ============================================================

export interface AdminOverviewResponse {
  totalUsers: number;
  paidUsers: number;
  freeUsers: number;
  totalCreditsUsed: number;
  totalAiCalls: number;
  revenueCapturedInr: number;
  openTickets: number;
  recentPayments: SubscriptionEventEntry[];
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return requestJson<AdminOverviewResponse>('/api/admin/overview');
}

export function fetchAdminUsers(params?: {
  search?: string;
  plan?: string;
}): Promise<{ users: AccountUser[] }> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.plan && params.plan !== 'ALL') query.set('plan', params.plan);
  const qs = query.toString();
  return requestJson<{ users: AccountUser[] }>(`/api/admin/users${qs ? `?${qs}` : ''}`);
}

export function patchAdminUser(
  userId: string,
  patch: {
    plan?: PlanId;
    creditsDelta?: number;
    resetCredits?: boolean;
    isBanned?: boolean;
  }
): Promise<{ user: AccountUser }> {
  return requestJson<{ user: AccountUser }>(
    `/api/admin/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export function deleteAdminUser(userId: string): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}

export function fetchAdminFeatures(): Promise<{ featureFlags: FeatureFlagEntry[] }> {
  return requestJson<{ featureFlags: FeatureFlagEntry[] }>('/api/admin/features', {
    cache: 'no-store',
  });
}

export function patchAdminFeature(payload: {
  toolId: string;
  enabled?: boolean;
  accessLevel?: FeatureAccessLevel;
  creditCost?: number;
}): Promise<{ featureFlag: FeatureFlagEntry }> {
  return requestJson<{ featureFlag: FeatureFlagEntry }>('/api/admin/features', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminCoupons(): Promise<{ coupons: CouponEntry[] }> {
  return requestJson<{ coupons: CouponEntry[] }>('/api/admin/coupons');
}

export function createAdminCoupon(payload: {
  code: string;
  discountPercent: number;
  validPlans: PlanId[];
  maxUses: number;
  expiresAt?: string;
}): Promise<{ coupon: CouponEntry }> {
  return requestJson<{ coupon: CouponEntry }>('/api/admin/coupons', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleAdminCoupon(payload: {
  code: string;
  isActive?: boolean;
}): Promise<{ coupon: CouponEntry }> {
  return requestJson<{ coupon: CouponEntry }>('/api/admin/coupons', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminCoupon(code: string): Promise<{ deleted: boolean; code: string }> {
  return requestJson<{ deleted: boolean; code: string }>(
    `/api/admin/coupons?code=${encodeURIComponent(code)}`,
    { method: 'DELETE' }
  );
}

export function fetchAdminTickets(): Promise<{ tickets: SupportTicketEntry[] }> {
  return requestJson<{ tickets: SupportTicketEntry[] }>('/api/admin/tickets');
}

export function patchAdminTicket(payload: {
  id: string;
  status?: SupportTicketStatus;
  replyNote?: string;
}): Promise<{ ticket: SupportTicketEntry }> {
  return requestJson<{ ticket: SupportTicketEntry }>('/api/admin/tickets', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminSettings(): Promise<{ systemConfig: SystemConfigState }> {
  return requestJson<{ systemConfig: SystemConfigState }>('/api/admin/settings');
}

export function patchAdminSettings(
  patch: Partial<SystemConfigState>
): Promise<{ systemConfig: SystemConfigState }> {
  return requestJson<{ systemConfig: SystemConfigState }>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export interface AdminLogsResponse {
  auditLogs: AdminAuditLogEntry[];
  usageRecords: UsageRecordEntry[];
  subscriptionEvents: SubscriptionEventEntry[];
  blockedIps: BlockedIpEntry[];
}

export function fetchAdminLogs(): Promise<AdminLogsResponse> {
  return requestJson<AdminLogsResponse>('/api/admin/logs');
}

export function addAdminBlockedIp(payload: {
  ip: string;
  reason: string;
}): Promise<{ blockedIp: BlockedIpEntry }> {
  return requestJson<{ blockedIp: BlockedIpEntry }>('/api/admin/logs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function removeAdminBlockedIp(id: string): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/admin/logs?id=${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export function refundPaymentAdmin(payload: {
  paymentId: string;
  amountInr: number;
}): Promise<{
  refunded: boolean;
  testMode: boolean;
  paymentId: string;
  amountInr: number;
  revertedPlan: PlanId;
}> {
  return requestJson('/api/billing/refund', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
