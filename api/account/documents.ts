import {
  checkAllowedMethods,
  extractQueryParam,
  requireUser,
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
  if (!checkAllowedMethods(req, res, ['POST', 'DELETE'])) return;

  try {
    const prisma = getPrisma();
    const user = await requireUser(req);

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const toolType = typeof body.toolType === 'string' ? body.toolType.trim().slice(0, 64) : '';
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
      const metadataJson =
        body.metadataJson && typeof body.metadataJson === 'object' && !Array.isArray(body.metadataJson)
          ? body.metadataJson
          : {};

      if (!toolType || !title) {
        throw new HttpError(400, 'Missing toolType or title.');
      }

      const created = await prisma.savedDocument.create({
        data: {
          userId: user.id,
          toolType,
          title,
          metadataJson: metadataJson as object,
        },
      });

      sendJson(res, 201, {
        document: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      });
      return;
    }

    const docId = extractQueryParam(req, 'id');
    if (!docId) {
      throw new HttpError(400, 'Missing document id.');
    }

    const existing = await prisma.savedDocument.findUnique({ where: { id: docId } });
    if (!existing || existing.userId !== user.id) {
      throw new HttpError(404, 'Saved document not found.');
    }

    await prisma.savedDocument.delete({ where: { id: docId } });
    sendJson(res, 200, { deleted: true, id: docId });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
