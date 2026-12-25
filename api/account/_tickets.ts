import { checkAllowedMethods, getSessionUser } from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../ai/_http.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['POST'])) return;

  try {
    if (!isDatabaseConfigured()) {
      throw new HttpError(503, 'DATABASE_URL is not configured on the server.');
    }

    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 140) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';

    if (!email || !email.includes('@')) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (!subject || !message) {
      throw new HttpError(400, 'Subject and message are required.');
    }

    const sessionUser = await getSessionUser(req);
    const prisma = getPrisma();

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: sessionUser?.id ?? null,
        email,
        subject,
        message,
        status: 'OPEN',
      },
    });

    sendJson(res, 201, {
      ticket: {
        ...ticket,
        createdAt: ticket.createdAt.toISOString(),
        updatedAt: ticket.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
