import type { Plan } from '@prisma/client';
import {
  checkAllowedMethods,
  extractQueryParam,
  requireAdmin,
  serializeUser,
} from '../_auth.ts';
import { getPrisma } from '../_prisma.ts';
import { handleEndpointError, sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';

const VALID_PLANS = new Set<Plan>(['FREE', 'STARTER', 'PRO', 'BUSINESS']);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET'])) return;

  try {
    await requireAdmin(req);
    const prisma = getPrisma();

    const search = extractQueryParam(req, 'search');
    const planParam = extractQueryParam(req, 'plan').toUpperCase();

    const where: Record<string, unknown> = {};
    if (planParam && VALID_PLANS.has(planParam as Plan)) {
      where.plan = planParam as Plan;
    }
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { referralCode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    sendJson(res, 200, { users: users.map(serializeUser) });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
