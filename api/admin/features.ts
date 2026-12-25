import type { FeatureAccessLevel } from '@prisma/client';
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

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET', 'PATCH'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();

    if (req.method === 'GET') {
      const featureFlags = await prisma.featureFlag.findMany({
        orderBy: { toolId: 'asc' },
      });
      sendJson(res, 200, {
        featureFlags: featureFlags.map((f) => ({
          toolId: f.toolId,
          enabled: f.enabled,
          accessLevel: f.accessLevel,
          creditCost: f.creditCost,
          updatedAt: f.updatedAt.toISOString(),
        })),
      });
      return;
    }

    const body = await readJsonBody(req);
    const toolId = typeof body.toolId === 'string' ? body.toolId.trim() : '';
    if (!toolId) {
      throw new HttpError(400, 'Missing toolId.');
    }

    const accessLevel: FeatureAccessLevel | undefined =
      body.accessLevel === 'PAID' || body.accessLevel === 'FREE'
        ? body.accessLevel
        : undefined;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : undefined;
    const creditCost =
      typeof body.creditCost === 'number' && Number.isFinite(body.creditCost)
        ? Math.max(0, Math.min(100, Math.trunc(body.creditCost)))
        : undefined;

    const updated = await prisma.featureFlag.upsert({
      where: { toolId },
      create: {
        toolId,
        enabled: enabled ?? true,
        accessLevel: accessLevel ?? 'FREE',
        creditCost: creditCost ?? 0,
      },
      update: {
        ...(enabled !== undefined ? { enabled } : {}),
        ...(accessLevel !== undefined ? { accessLevel } : {}),
        ...(creditCost !== undefined ? { creditCost } : {}),
      },
    });

    await logAdminAction(
      admin.email,
      'UPDATE_FEATURE_FLAG',
      toolId,
      JSON.stringify({ enabled, accessLevel, creditCost })
    );

    sendJson(res, 200, {
      featureFlag: {
        toolId: updated.toolId,
        enabled: updated.enabled,
        accessLevel: updated.accessLevel,
        creditCost: updated.creditCost,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
