import {
  PLAN_CREDITS_ALLOWANCE,
  checkAllowedMethods,
  getNextResetDate,
  logAdminAction,
  requireAdmin,
} from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../ai/_http.ts';

/**
 * Admin-only endpoint for issuing a refund on a SubscriptionEvent
 * and reverting the user's plan back to FREE in PostgreSQL.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['POST'])) return;

  try {
    const admin = await requireAdmin(req);
    const body = await readJsonBody(req);
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const amountInr =
      typeof body.amountInr === 'number' && Number.isFinite(body.amountInr)
        ? Math.round(body.amountInr)
        : 0;

    if (!paymentId) {
      throw new HttpError(400, 'Missing paymentId to refund.');
    }

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const isTestPayment = !keyId || !keySecret || paymentId.startsWith('pay_test_');

    if (!isTestPayment) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${authHeader}`,
          },
          body: JSON.stringify(amountInr > 0 ? { amount: amountInr * 100 } : {}),
        }
      );

      if (!rzpRes.ok) {
        throw new HttpError(502, `Razorpay refund API returned HTTP ${rzpRes.status}.`);
      }
    }

    if (isDatabaseConfigured()) {
      const prisma = getPrisma();
      const event = await prisma.subscriptionEvent.findUnique({
        where: { externalId: paymentId },
        include: { user: { select: { id: true, email: true } } },
      });

      if (!event) {
        throw new HttpError(404, 'Payment event not found in database.');
      }

      await prisma.$transaction([
        prisma.subscriptionEvent.update({
          where: { id: event.id },
          data: { status: 'REFUNDED' },
        }),
        prisma.user.update({
          where: { id: event.userId },
          data: {
            plan: 'FREE',
            creditsRemaining: PLAN_CREDITS_ALLOWANCE.FREE,
            creditsResetAt: getNextResetDate('FREE'),
          },
        }),
      ]);

      await logAdminAction(
        admin.email,
        'REFUND_PAYMENT',
        event.externalId,
        `Refunded INR ${event.amountInr} for ${event.user.email} and reverted plan to FREE`
      );
    }

    sendJson(res, 200, {
      refunded: true,
      testMode: isTestPayment,
      paymentId,
      amountInr,
      revertedPlan: 'FREE',
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
