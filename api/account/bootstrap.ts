import { checkAllowedMethods, ensureSystemConfig } from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import { handleEndpointError, sendJson, type ApiRequest, type ApiResponse } from '../ai/_http.ts';

/**
 * Public read-only bootstrap endpoint returning live FeatureFlags, SystemConfig,
 * and active Coupons count (no secrets or user PII) so the UI respects admin settings.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['GET'])) return;

  // Never cache dynamic feature flags or maintenance settings
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  try {
    if (!isDatabaseConfigured()) {
      sendJson(res, 200, {
        databaseConnected: false,
        systemConfig: {
          maintenanceMode: false,
          announcementBanner: '',
          defaultFreeCredits: 5,
          activeAiProvider: process.env.AI_PROVIDER?.trim() || 'gemini',
          dailyAiSpendCapInr: 500,
          referralBonusCredits: 10,
        },
        featureFlags: [],
      });
      return;
    }

    const prisma = getPrisma();
    const [config, featureFlags] = await Promise.all([
      ensureSystemConfig(),
      prisma.featureFlag.findMany(),
    ]);

    sendJson(res, 200, {
      databaseConnected: true,
      systemConfig: {
        maintenanceMode: config.maintenanceMode,
        announcementBanner: config.announcementBanner || '',
        defaultFreeCredits: config.defaultFreeCredits,
        activeAiProvider: config.activeAiProvider,
        dailyAiSpendCapInr: config.dailyAiSpendCapInr,
        referralBonusCredits: config.referralBonusCredits,
      },
      featureFlags: featureFlags.map((f) => ({
        toolId: f.toolId,
        enabled: f.enabled,
        accessLevel: f.accessLevel,
        creditCost: f.creditCost,
        updatedAt: f.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
