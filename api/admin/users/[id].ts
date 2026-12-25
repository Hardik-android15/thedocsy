import type { Plan } from '@prisma/client';
import {
  PLAN_CREDITS_ALLOWANCE,
  checkAllowedMethods,
  extractPathId,
  getNextResetDate,
  logAdminAction,
  requireAdmin,
  serializeUser,
} from '../../_auth.ts';
import { getPrisma } from '../../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../../ai/_http.ts';

const VALID_PLANS = new Set<Plan>(['FREE', 'STARTER', 'PRO', 'BUSINESS']);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['PATCH', 'DELETE'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();
    const userId = extractPathId(req, '/api/admin/users/');

    if (!userId) {
      throw new HttpError(400, 'Missing user id.');
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new HttpError(404, 'User not found.');
    }

    if (req.method === 'DELETE') {
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot delete your own active admin account here.');
      }
      await prisma.user.delete({ where: { id: userId } });
      await logAdminAction(
        admin.email,
        'DELETE_USER',
        target.email,
        'Deleted user account with cascading cleanup of usage records, saved docs, and events'
      );
      sendJson(res, 200, { deleted: true, id: userId });
      return;
    }

    const body = await readJsonBody(req);
    const data: {
      plan?: Plan;
      creditsRemaining?: number;
      creditsResetAt?: Date;
      isBanned?: boolean;
    } = {};
    const actions: string[] = [];

    if (typeof body.plan === 'string') {
      const nextPlan = body.plan.trim().toUpperCase() as Plan;
      if (!VALID_PLANS.has(nextPlan)) {
        throw new HttpError(400, 'Invalid plan value.');
      }
      data.plan = nextPlan;
      data.creditsRemaining = PLAN_CREDITS_ALLOWANCE[nextPlan];
      data.creditsResetAt = getNextResetDate(nextPlan);
      actions.push(`plan ${target.plan} -> ${nextPlan}`);
    }

    if (body.resetCredits === true) {
      const planForReset = data.plan ?? target.plan;
      data.creditsRemaining = PLAN_CREDITS_ALLOWANCE[planForReset];
      data.creditsResetAt = getNextResetDate(planForReset);
      actions.push(`credits reset to ${data.creditsRemaining}`);
    } else if (typeof body.creditsDelta === 'number' && Number.isFinite(body.creditsDelta)) {
      const current = data.creditsRemaining ?? target.creditsRemaining;
      const next = Math.max(0, current + Math.trunc(body.creditsDelta));
      data.creditsRemaining = next;
      actions.push(`credits ${current} -> ${next}`);
    }

    if (typeof body.isBanned === 'boolean') {
      if (target.id === admin.id && body.isBanned) {
        throw new HttpError(400, 'You cannot ban your own active admin account.');
      }
      data.isBanned = body.isBanned;
      actions.push(body.isBanned ? 'banned user' : 'unbanned user');
    }

    if (Object.keys(data).length === 0) {
      throw new HttpError(400, 'No valid update fields supplied.');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
    });

    await logAdminAction(
      admin.email,
      data.isBanned === true
        ? 'BAN_USER'
        : data.isBanned === false
          ? 'UNBAN_USER'
          : data.plan
            ? 'CHANGE_PLAN'
            : 'ADJUST_CREDITS',
      target.email,
      actions.join('; ')
    );

    sendJson(res, 200, { user: serializeUser(updated) });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
