import {
  checkAllowedMethods,
  clearSessionCookie,
  requireUser,
  serializeUser,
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
  if (!checkAllowedMethods(req, res, ['GET', 'PATCH', 'DELETE'])) return;

  try {
    const prisma = getPrisma();
    const user = await requireUser(req);

    if (req.method === 'GET') {
      const [usageRecords, savedDocuments] = await Promise.all([
        prisma.usageRecord.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.savedDocument.findMany({
          where: { userId: user.id },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        }),
      ]);

      sendJson(res, 200, {
        user: serializeUser(user),
        usageRecords: usageRecords.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        savedDocuments: savedDocuments.map((d) => ({
          ...d,
          metadataJson: d.metadataJson,
          createdAt: d.createdAt.toISOString(),
          updatedAt: d.updatedAt.toISOString(),
        })),
      });
      return;
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const nextName =
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 80)
          : user.name;
      const nextEmail =
        typeof body.email === 'string' && body.email.trim().includes('@')
          ? body.email.trim().toLowerCase().slice(0, 160)
          : user.email;

      if (nextEmail !== user.email) {
        const conflict = await prisma.user.findUnique({ where: { email: nextEmail } });
        if (conflict && conflict.id !== user.id) {
          throw new HttpError(409, 'That email address is already registered to another account.');
        }
      }

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { name: nextName, email: nextEmail },
      });

      sendJson(res, 200, { user: serializeUser(updated) });
      return;
    }

    // DELETE own account (cascades UsageRecord, SavedDocument, SubscriptionEvent)
    await prisma.user.delete({ where: { id: user.id } });
    clearSessionCookie(res);
    sendJson(res, 200, { deleted: true });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
