import { checkAllowedMethods, requireAdmin } from '../_auth.ts';
import { getPrisma } from '../_prisma.ts';
import { handleEndpointError, sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET'])) return;

  try {
    await requireAdmin(req);
    const prisma = getPrisma();

    const [
      totalUsers,
      paidUsers,
      usageAgg,
      revenueAgg,
      openTickets,
      recentPayments,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { plan: { not: 'FREE' } } }),
      prisma.usageRecord.aggregate({ _sum: { creditsUsed: true }, _count: true }),
      prisma.subscriptionEvent.aggregate({
        where: { status: 'CAPTURED' },
        _sum: { amountInr: true },
      }),
      prisma.supportTicket.count({ where: { status: 'OPEN' } }),
      prisma.subscriptionEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { user: { select: { email: true } } },
      }),
    ]);

    sendJson(res, 200, {
      totalUsers,
      paidUsers,
      freeUsers: Math.max(0, totalUsers - paidUsers),
      totalCreditsUsed: usageAgg._sum.creditsUsed ?? 0,
      totalAiCalls: usageAgg._count ?? 0,
      revenueCapturedInr: revenueAgg._sum.amountInr ?? 0,
      openTickets,
      recentPayments: recentPayments.map((ev) => ({
        id: ev.id,
        userId: ev.userId,
        userEmail: ev.user.email,
        gateway: ev.gateway,
        externalId: ev.externalId,
        plan: ev.plan,
        couponCode: ev.couponCode ?? undefined,
        status: ev.status,
        amountInr: ev.amountInr,
        createdAt: ev.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
