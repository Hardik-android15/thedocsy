import {
  checkAllowedMethods,
  extractQueryParam,
  logAdminAction,
  requireAdmin,
} from '../_auth.ts';
import { getPrisma } from '../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../ai/_http.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET', 'POST', 'DELETE'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();

    if (req.method === 'GET') {
      const [auditLogs, usageRecords, subscriptionEvents, blockedIps] = await Promise.all([
        prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
        prisma.usageRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
        prisma.subscriptionEvent.findMany({
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: { user: { select: { email: true } } },
        }),
        prisma.blockedIp.findMany({ orderBy: { createdAt: 'desc' } }),
      ]);

      sendJson(res, 200, {
        auditLogs: auditLogs.map((l) => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
        })),
        usageRecords: usageRecords.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        subscriptionEvents: subscriptionEvents.map((ev) => ({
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
        blockedIps: blockedIps.map((b) => ({
          ...b,
          createdAt: b.createdAt.toISOString(),
        })),
      });
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const ip = typeof body.ip === 'string' ? body.ip.trim().slice(0, 64) : '';
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 240)
          : 'Blocked by administrator';

      if (!ip) throw new HttpError(400, 'Missing IP address.');

      const entry = await prisma.blockedIp.upsert({
        where: { ip },
        create: { ip, reason },
        update: { reason },
      });

      await logAdminAction(admin.email, 'BLOCK_IP', ip, reason);

      sendJson(res, 201, {
        blockedIp: { ...entry, createdAt: entry.createdAt.toISOString() },
      });
      return;
    }

    const id = extractQueryParam(req, 'id');
    if (!id) throw new HttpError(400, 'Missing blocked IP id.');

    const existing = await prisma.blockedIp.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Blocked IP record not found.');

    await prisma.blockedIp.delete({ where: { id } });
    await logAdminAction(admin.email, 'UNBLOCK_IP', existing.ip, 'Removed from blocklist');

    sendJson(res, 200, { deleted: true, id });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
