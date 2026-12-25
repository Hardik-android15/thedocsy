import { getSessionUser } from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import { HttpError, type ApiRequest, type ApiResponse } from './_http.ts';

export type CreditEnforceableTool =
  | 'chat-with-pdf'
  | 'pdf-summary'
  | 'document-extractor'
  | 'document-translator'
  | 'resume-analyzer'
  | 'contract-analyzer';

/**
 * Authoritative fallback server-side credit cost table (mirrors src/lib/account/plans.ts).
 * Can be overridden in PostgreSQL via the FeatureFlag table.
 */
export const SERVER_AI_CREDIT_COSTS: Record<CreditEnforceableTool, number> = {
  'chat-with-pdf': 1,
  'pdf-summary': 2,
  'document-extractor': 2,
  'document-translator': 2,
  'resume-analyzer': 3,
  'contract-analyzer': 4,
};

export interface CreditCheckResult {
  mode: 'local-dev-fallback' | 'database';
  tool: CreditEnforceableTool;
  creditsCost: number;
  charged: boolean;
  userId?: string;
  creditsRemaining?: number;
}

/**
 * Checks FeatureFlag status, user ban status, and credit balance from PostgreSQL.
 * Strictly ignores any client-supplied plan/credit/cost values.
 */
export async function enforceServerCredits(
  req: ApiRequest,
  res: ApiResponse,
  tool: CreditEnforceableTool
): Promise<CreditCheckResult> {
  let creditsCost = SERVER_AI_CREDIT_COSTS[tool];

  if (!isDatabaseConfigured()) {
    res.setHeader('X-Credits-Cost', String(creditsCost));
    res.setHeader('X-Credits-Tool', tool);
    res.setHeader('X-Credits-Mode', 'local-dev-fallback');
    return {
      mode: 'local-dev-fallback',
      tool,
      creditsCost,
      charged: false,
    };
  }

  const prisma = getPrisma();
  const flag = await prisma.featureFlag.findUnique({ where: { toolId: tool } });
  if (flag) {
    if (flag.creditCost > 0) creditsCost = flag.creditCost;
  }

  res.setHeader('X-Credits-Cost', String(creditsCost));
  res.setHeader('X-Credits-Tool', tool);
  res.setHeader('X-Credits-Mode', 'database');

  const user = await getSessionUser(req);
  if (!user) {
    throw new HttpError(401, 'Please sign in to use AI Workspace tools.');
  }

  if (flag && !flag.enabled && user.role !== 'ADMIN') {
    throw new HttpError(503, 'This tool is temporarily unavailable for maintenance.');
  }

  if (user.isBanned) {
    throw new HttpError(403, 'Your account has been suspended. Contact support for help.');
  }

  if (flag && flag.accessLevel === 'PAID' && user.plan === 'FREE' && user.role !== 'ADMIN') {
    throw new HttpError(402, 'This tool requires a paid workspace plan.');
  }

  if (user.creditsRemaining < creditsCost) {
    throw new HttpError(
      402,
      `Insufficient AI credits (${user.creditsRemaining} left, ${creditsCost} required). Please upgrade your plan.`
    );
  }

  return {
    mode: 'database',
    tool,
    creditsCost,
    charged: false,
    userId: user.id,
    creditsRemaining: user.creditsRemaining,
  };
}

/**
 * Atomically deducts credits and inserts a metadata-only UsageRecord after an AI request succeeds.
 * NEVER stores raw document text or sensitive filenames.
 */
export async function recordAiUsage(
  check: CreditCheckResult,
  provider: string,
  model: string
): Promise<CreditCheckResult> {
  if (check.mode !== 'database' || !check.userId) {
    return check;
  }

  const prisma = getPrisma();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: check.userId!,
        creditsRemaining: { gte: check.creditsCost },
      },
      data: {
        creditsRemaining: { decrement: check.creditsCost },
      },
    });

    if (updated.count === 0) {
      throw new HttpError(402, 'Insufficient AI credits. Please upgrade your plan.');
    }

    await tx.usageRecord.create({
      data: {
        userId: check.userId!,
        tool: check.tool,
        provider,
        model,
        creditsUsed: check.creditsCost,
      },
    });

    const refreshed = await tx.user.findUnique({
      where: { id: check.userId! },
      select: { creditsRemaining: true },
    });

    return refreshed?.creditsRemaining ?? 0;
  });

  return {
    ...check,
    charged: true,
    creditsRemaining: result,
  };
}
