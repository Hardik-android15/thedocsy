import {
  checkAllowedMethods,
  ensureSystemConfig,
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

const VALID_PROVIDERS = new Set(['gemini', 'groq', 'openrouter']);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET', 'PATCH'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();

    if (req.method === 'GET') {
      const config = await ensureSystemConfig();
      sendJson(res, 200, {
        systemConfig: {
          maintenanceMode: config.maintenanceMode,
          announcementBanner: config.announcementBanner || '',
          defaultFreeCredits: config.defaultFreeCredits,
          activeAiProvider: config.activeAiProvider,
          dailyAiSpendCapInr: config.dailyAiSpendCapInr,
          referralBonusCredits: config.referralBonusCredits,
        },
      });
      return;
    }

    const body = await readJsonBody(req);
    const data: Record<string, unknown> = {};

    if (typeof body.maintenanceMode === 'boolean') {
      data.maintenanceMode = body.maintenanceMode;
    }
    if (typeof body.announcementBanner === 'string') {
      data.announcementBanner = body.announcementBanner.trim().slice(0, 300);
    }
    if (typeof body.defaultFreeCredits === 'number' && Number.isFinite(body.defaultFreeCredits)) {
      data.defaultFreeCredits = Math.max(0, Math.min(100, Math.trunc(body.defaultFreeCredits)));
    }
    if (typeof body.activeAiProvider === 'string' && VALID_PROVIDERS.has(body.activeAiProvider)) {
      data.activeAiProvider = body.activeAiProvider;
    }
    if (typeof body.dailyAiSpendCapInr === 'number' && Number.isFinite(body.dailyAiSpendCapInr)) {
      data.dailyAiSpendCapInr = Math.max(0, Math.trunc(body.dailyAiSpendCapInr));
    }
    if (typeof body.referralBonusCredits === 'number' && Number.isFinite(body.referralBonusCredits)) {
      data.referralBonusCredits = Math.max(0, Math.min(500, Math.trunc(body.referralBonusCredits)));
    }

    if (Object.keys(data).length === 0) {
      throw new HttpError(400, 'No valid system config fields provided.');
    }

    await ensureSystemConfig();
    const updated = await prisma.systemConfig.update({
      where: { id: 'default' },
      data,
    });

    await logAdminAction(
      admin.email,
      'UPDATE_SYSTEM_CONFIG',
      'SystemConfig',
      JSON.stringify(data)
    );

    sendJson(res, 200, {
      systemConfig: {
        maintenanceMode: updated.maintenanceMode,
        announcementBanner: updated.announcementBanner || '',
        defaultFreeCredits: updated.defaultFreeCredits,
        activeAiProvider: updated.activeAiProvider,
        dailyAiSpendCapInr: updated.dailyAiSpendCapInr,
        referralBonusCredits: updated.referralBonusCredits,
      },
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
