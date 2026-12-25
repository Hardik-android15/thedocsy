import { ALL_TOOLS } from '../../data/tools';
import { getAiCreditCost, type PlanId } from './plans';

export type UserRole = 'USER' | 'ADMIN';
export type FeatureAccessLevel = 'FREE' | 'PAID';
export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type SubscriptionStatus = 'CAPTURED' | 'FAILED' | 'REFUNDED';

export interface AccountUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  plan: PlanId;
  isBanned: boolean;
  creditsRemaining: number;
  creditsResetAt: string;
  referralCode: string;
  referredBy?: string;
  createdAt: string;
  updatedAt?: string;
  isDemoSession?: boolean;
}

export interface UsageRecordEntry {
  id: string;
  userId: string;
  tool: string;
  provider: string;
  model: string;
  creditsUsed: number;
  createdAt: string;
}

export interface SavedDocumentEntry {
  id: string;
  userId: string;
  toolType: string;
  title: string;
  metadataJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ToolHistoryEntry {
  id: string;
  toolId: string;
  title: string;
  route: string;
  categoryLabel: string;
  visitedAt: string;
}

export interface SubscriptionEventEntry {
  id: string;
  userId: string;
  userEmail: string;
  gateway: string;
  externalId: string;
  plan: PlanId;
  billingCycle?: 'monthly' | 'annual';
  couponCode?: string;
  status: SubscriptionStatus;
  amountInr: number;
  createdAt: string;
}

export interface FeatureFlagEntry {
  toolId: string;
  enabled: boolean;
  accessLevel: FeatureAccessLevel;
  creditCost: number;
  updatedAt: string;
}

export interface SystemConfigState {
  maintenanceMode: boolean;
  announcementBanner: string;
  defaultFreeCredits: number;
  activeAiProvider: 'gemini' | 'groq' | 'openrouter';
  dailyAiSpendCapInr: number;
  referralBonusCredits: number;
}

export interface CouponEntry {
  id?: string;
  code: string;
  discountPercent: number;
  validPlans: PlanId[];
  maxUses: number;
  usedCount: number;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
}

export interface SupportTicketEntry {
  id: string;
  userId?: string;
  email: string;
  subject: string;
  message: string;
  replyNote?: string;
  status: SupportTicketStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  adminEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface BlockedIpEntry {
  id: string;
  ip: string;
  reason: string;
  createdAt: string;
}

export interface AccountStoreState {
  user: AccountUser | null;
  usageRecords: UsageRecordEntry[];
  savedDocuments: SavedDocumentEntry[];
  history: ToolHistoryEntry[];
  featureFlags: FeatureFlagEntry[];
  systemConfig: SystemConfigState;
}

const HISTORY_STORAGE_KEY = 'foliogrid:tool-history:v1';

export function createDefaultFeatureFlags(): FeatureFlagEntry[] {
  const now = new Date().toISOString();
  return ALL_TOOLS.map((tool) => ({
    toolId: tool.id,
    enabled: true,
    accessLevel: 'FREE' as FeatureAccessLevel,
    creditCost: tool.category === 'ai' ? getAiCreditCost(tool.id) : 0,
    updatedAt: now,
  }));
}

export function createDefaultSystemConfig(): SystemConfigState {
  return {
    maintenanceMode: false,
    announcementBanner: '',
    defaultFreeCredits: 5,
    activeAiProvider: 'gemini',
    dailyAiSpendCapInr: 500,
    referralBonusCredits: 10,
  };
}

export function mergeFeatureFlags(stored?: FeatureFlagEntry[]): FeatureFlagEntry[] {
  const defaults = createDefaultFeatureFlags();
  if (!Array.isArray(stored) || stored.length === 0) return defaults;
  const map = new Map(stored.map((f) => [f.toolId, f]));
  return defaults.map((def) => {
    const existing = map.get(def.toolId);
    return existing ? { ...def, ...existing } : def;
  });
}

export function loadToolHistory(): ToolHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ToolHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveToolHistory(history: ToolHistoryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 20)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearToolHistoryStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function createInitialAccountState(): AccountStoreState {
  return {
    user: null,
    usageRecords: [],
    savedDocuments: [],
    history: loadToolHistory(),
    featureFlags: createDefaultFeatureFlags(),
    systemConfig: createDefaultSystemConfig(),
  };
}

export function getFeatureFlag(
  flags: FeatureFlagEntry[],
  toolId: string
): FeatureFlagEntry {
  const found = flags.find((f) => f.toolId === toolId);
  if (found) return found;
  return {
    toolId,
    enabled: true,
    accessLevel: 'FREE',
    creditCost: getAiCreditCost(toolId),
    updatedAt: new Date().toISOString(),
  };
}

export function calculateDiscountedPrice(
  baseAmountInr: number,
  discountPercent: number
): number {
  const pct = Math.max(0, Math.min(100, discountPercent));
  return Math.max(0, Math.round(baseAmountInr * ((100 - pct) / 100)));
}

export function exportAccountDataJson(state: AccountStoreState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      notice:
        'Account data export. Usage records intentionally omit document text and sensitive filenames.',
      user: state.user,
      usageRecords: state.usageRecords,
      savedDocuments: state.savedDocuments,
      history: state.history,
    },
    null,
    2
  );
}

export function exportFullBackupJson(payload: {
  systemConfig: SystemConfigState;
  featureFlags: FeatureFlagEntry[];
  coupons: CouponEntry[];
  users: AccountUser[];
  subscriptionEvents: SubscriptionEventEntry[];
  usageRecords: UsageRecordEntry[];
  supportTickets: SupportTicketEntry[];
  blockedIps: BlockedIpEntry[];
  auditLogs: AdminAuditLogEntry[];
}): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      schemaVersion: 3,
      ...payload,
    },
    null,
    2
  );
}
