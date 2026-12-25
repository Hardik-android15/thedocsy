import type { SupportTicketStatus } from '@prisma/client';
import {
  checkAllowedMethods,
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

const VALID_STATUSES = new Set<SupportTicketStatus>(['OPEN', 'IN_PROGRESS', 'RESOLVED']);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET', 'PATCH'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();

    if (req.method === 'GET') {
      const tickets = await prisma.supportTicket.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      sendJson(res, 200, {
        tickets: tickets.map((t) => ({
          id: t.id,
          userId: t.userId ?? undefined,
          email: t.email,
          subject: t.subject,
          message: t.message,
          replyNote: t.replyNote ?? undefined,
          status: t.status,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
        })),
      });
      return;
    }

    const body = await readJsonBody(req);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) throw new HttpError(400, 'Missing ticket id.');

    const data: { status?: SupportTicketStatus; replyNote?: string } = {};
    if (typeof body.status === 'string') {
      const st = body.status.trim().toUpperCase() as SupportTicketStatus;
      if (!VALID_STATUSES.has(st)) {
        throw new HttpError(400, 'Invalid support ticket status.');
      }
      data.status = st;
    }
    if (typeof body.replyNote === 'string') {
      data.replyNote = body.replyNote.trim().slice(0, 2000);
    }

    if (Object.keys(data).length === 0) {
      throw new HttpError(400, 'No valid ticket update fields provided.');
    }

    const updated = await prisma.supportTicket.update({
      where: { id },
      data,
    });

    await logAdminAction(
      admin.email,
      'UPDATE_TICKET',
      id,
      JSON.stringify(data)
    );

    sendJson(res, 200, {
      ticket: {
        id: updated.id,
        userId: updated.userId ?? undefined,
        email: updated.email,
        subject: updated.subject,
        message: updated.message,
        replyNote: updated.replyNote ?? undefined,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
