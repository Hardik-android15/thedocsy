export type PlanId = 'FREE' | 'STARTER' | 'PRO' | 'BUSINESS';

export type AiToolId =
  | 'chat-with-pdf'
  | 'pdf-summary'
  | 'document-extractor'
  | 'document-translator'
  | 'resume-analyzer'
  | 'contract-analyzer';

export interface PlanDefinition {
  id: PlanId;
  slug: 'free' | 'starter' | 'pro' | 'business';
  name: string;
  audience: string;
  monthlyPriceInr: number;
  annualPriceInr?: number;
  creditsAllowance: number;
  resetCadence: 'daily' | 'monthly';
  aiQuotaLabel: string;
  fileLimitLabel: string;
  savedTemplatesLimit: string;
  supportChannel: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: string[];
}

export const AI_TOOL_CREDIT_COSTS: Record<AiToolId, number> = {
  'chat-with-pdf': 1,
  'pdf-summary': 2,
  'document-extractor': 2,
  'document-translator': 2,
  'resume-analyzer': 3,
  'contract-analyzer': 4,
};

export const AI_TOOL_LABELS: Record<AiToolId, string> = {
  'chat-with-pdf': 'Chat with PDF',
  'pdf-summary': 'PDF Summary',
  'document-extractor': 'Document Extractor',
  'document-translator': 'Document Translator',
  'resume-analyzer': 'Resume Analyzer',
  'contract-analyzer': 'Contract Analyzer',
};

export const PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    id: 'FREE',
    slug: 'free',
    name: 'Free',
    audience: 'For everyday document tasks',
    monthlyPriceInr: 0,
    creditsAllowance: 5,
    resetCadence: 'daily',
    aiQuotaLabel: '5 AI actions / day',
    fileLimitLabel: 'Up to 25 MB local files',
    savedTemplatesLimit: 'Local browser only',
    supportChannel: 'Docs & FAQ',
    ctaLabel: 'Start Free',
    features: [
      'All 10 local PDF tools with zero uploads',
      'All 5 business calculators (INR & GST)',
      'All 7 Creative Lab browser utilities',
      '5 consented AI actions per day',
    ],
  },
  {
    id: 'STARTER',
    slug: 'starter',
    name: 'Starter',
    audience: 'For students & solo creators',
    monthlyPriceInr: 49,
    creditsAllowance: 100,
    resetCadence: 'monthly',
    aiQuotaLabel: '100 AI credits / month',
    fileLimitLabel: 'Up to 50 MB local files',
    savedTemplatesLimit: '10 saved templates',
    supportChannel: 'Standard email',
    ctaLabel: 'Choose Starter',
    features: [
      'Everything in Free',
      '100 monthly AI credits across all AI tools',
      'Saved invoice templates in your account',
      'Standard AI processing queue',
    ],
  },
  {
    id: 'PRO',
    slug: 'pro',
    name: 'Pro',
    audience: 'For heavy users & freelancers',
    monthlyPriceInr: 99,
    annualPriceInr: 799,
    creditsAllowance: 500,
    resetCadence: 'monthly',
    aiQuotaLabel: '500 AI credits / month',
    fileLimitLabel: 'Up to 100 MB local files',
    savedTemplatesLimit: '50 saved templates',
    supportChannel: 'Priority email',
    highlighted: true,
    ctaLabel: 'Upgrade to Pro',
    features: [
      'Everything in Starter',
      '500 monthly AI credits with transparent cost labels',
      'Large multi-page document summaries',
      'Saved CSV & JSON extraction records',
    ],
  },
  {
    id: 'BUSINESS',
    slug: 'business',
    name: 'Business',
    audience: 'For commercial teams & studios',
    monthlyPriceInr: 299,
    creditsAllowance: 2000,
    resetCadence: 'monthly',
    aiQuotaLabel: '2,000 AI credits / month',
    fileLimitLabel: 'Up to 150 MB local files',
    savedTemplatesLimit: 'Shared team library',
    supportChannel: 'Dedicated team queue',
    ctaLabel: 'Choose Business',
    features: [
      'Everything in Pro',
      '2,000 monthly AI credits shared workspace pool',
      'Priority support & billing invoices',
      'Extended saved document archive',
    ],
  },
];

export const PLANS_BY_ID: Record<PlanId, PlanDefinition> = {
  FREE: PLAN_DEFINITIONS[0],
  STARTER: PLAN_DEFINITIONS[1],
  PRO: PLAN_DEFINITIONS[2],
  BUSINESS: PLAN_DEFINITIONS[3],
};

export function getAiCreditCost(toolId: string): number {
  return (AI_TOOL_CREDIT_COSTS as Record<string, number>)[toolId] ?? 2;
}

export function getNextResetDate(plan: PlanId, from: Date = new Date()): string {
  const def = PLANS_BY_ID[plan] ?? PLANS_BY_ID.FREE;
  const next = new Date(from);
  if (def.resetCadence === 'daily') {
    next.setHours(24, 0, 0, 0);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next.toISOString();
}

export function formatCreditLabel(cost: number): string {
  return `${cost} ${cost === 1 ? 'credit' : 'credits'}`;
}
