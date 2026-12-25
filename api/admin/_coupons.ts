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
  if (!checkAllowedMethods(req, res, ['GET', 'POST', 'PATCH', 'DELETE'])) return;

  try {
    const admin = await requireAdmin(req);
    const prisma = getPrisma();

    if (req.method === 'GET') {
      const coupons = await prisma.coupon.findMany({
        orderBy: { createdAt: 'desc' },
      });
      sendJson(res, 200, {
        coupons: coupons.map((c) => ({
          id: c.id,
          code: c.code,
          discountPercent: c.discountPercent,
          validPlans: c.validPlans,
          maxUses: c.maxUses,
          usedCount: c.usedCount,
          expiresAt: c.expiresAt ? c.expiresAt.toISOString() : undefined,
          isActive: c.isActive,
          createdAt: c.createdAt.toISOString(),
        })),
      });
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const discountPercent =
        typeof body.discountPercent === 'number' && Number.isFinite(body.discountPercent)
          ? Math.max(1, Math.min(95, Math.trunc(body.discountPercent)))
          : 0;
      const maxUses =
        typeof body.maxUses === 'number' && Number.isFinite(body.maxUses)
          ? Math.max(1, Math.trunc(body.maxUses))
          : 100;
      const validPlans = Array.isArray(body.validPlans)
        ? body.validPlans
            .map((p) => String(p).toUpperCase())
            .filter((p) => ['STARTER', 'PRO', 'BUSINESS'].includes(p))
        : ['STARTER', 'PRO', 'BUSINESS'];
      const expiresAt =
        typeof body.expiresAt === 'string' && body.expiresAt.trim()
          ? new Date(body.expiresAt.trim())
          : null;

      if (!code || discountPercent < 1) {
        throw new HttpError(400, 'Coupon code and valid discount percent (1-95) are required.');
      }

      const existing = await prisma.coupon.findUnique({ where: { code } });
      if (existing) {
        throw new HttpError(409, `Coupon "${code}" already exists.`);
      }

      const created = await prisma.coupon.create({
        data: {
          code,
          discountPercent,
          validPlans: validPlans.length > 0 ? validPlans : ['STARTER', 'PRO', 'BUSINESS'],
          maxUses,
          expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
          isActive: true,
        },
      });

      await logAdminAction(
        admin.email,
        'CREATE_COUPON',
        code,
        `${discountPercent}% off (${created.validPlans.join('/')})`
      );

      sendJson(res, 201, {
        coupon: {
          id: created.id,
          code: created.code,
          discountPercent: created.discountPercent,
          validPlans: created.validPlans,
          maxUses: created.maxUses,
          usedCount: created.usedCount,
          expiresAt: created.expiresAt ? created.expiresAt.toISOString() : undefined,
          isActive: created.isActive,
          createdAt: created.createdAt.toISOString(),
        },
      });
      return;
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      if (!code) {
        throw new HttpError(400, 'Missing coupon code.');
      }
      const existing = await prisma.coupon.findUnique({ where: { code } });
      if (!existing) {
        throw new HttpError(404, 'Coupon not found.');
      }

      const nextActive = typeof body.isActive === 'boolean' ? body.isActive : !existing.isActive;
      const updated = await prisma.coupon.update({
        where: { code },
        data: { isActive: nextActive },
      });

      await logAdminAction(
        admin.email,
        'TOGGLE_COUPON',
        code,
        `isActive=${nextActive}`
      );

      sendJson(res, 200, {
        coupon: {
          id: updated.id,
          code: updated.code,
          discountPercent: updated.discountPercent,
          validPlans: updated.validPlans,
          maxUses: updated.maxUses,
          usedCount: updated.usedCount,
          expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : undefined,
          isActive: updated.isActive,
          createdAt: updated.createdAt.toISOString(),
        },
      });
      return;
    }

    // DELETE
    const code = extractQueryParam(req, 'code').toUpperCase();
    if (!code) {
      throw new HttpError(400, 'Missing coupon code query param.');
    }
    await prisma.coupon.delete({ where: { code } });
    await logAdminAction(admin.email, 'DELETE_COUPON', code, 'Removed promo coupon');
    sendJson(res, 200, { deleted: true, code });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
