import crypto from 'node:crypto';
import type { Plan } from '@prisma/client';
import {
  PLAN_CREDITS_ALLOWANCE,
  getNextResetDate,
  requireUser,
} from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  readJsonBody,
  sendJson,
  validateMethodAndRateLimit,
  type ApiRequest,
  type ApiResponse,
} from '../ai/_http.ts';

const PLAN_AMOUNT_INR: Record<Plan, number> = {
  FREE: 0,
  STARTER: 49,
  PRO: 99,
  BUSINESS: 299,
};

const PLAN_ANNUAL_AMOUNT_INR: Partial<Record<Plan, number>> = {
  PRO: 799,
};

function verifyHmacSignature(payload: string, signature: string, secret: string): boolean {
  const expectedHex = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signature.trim(), 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Verifies Razorpay HMAC-SHA256 payment signatures via crypto.timingSafeEqual,
 * persists SubscriptionEvent (CAPTURED | FAILED), increments Coupon.usedCount,
 * and upgrades User.plan + User.creditsRemaining in PostgreSQL.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const signingSecret = keySecret || webhookSecret;

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const signature =
      typeof body.signature === 'string'
        ? body.signature.trim()
        : typeof req.headers['x-razorpay-signature'] === 'string'
          ? req.headers['x-razorpay-signature'].trim()
          : '';
    const rawPlan = typeof body.plan === 'string' ? body.plan.trim().toUpperCase() : '';
    const cycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';
    const couponCode =
      typeof body.couponCode === 'string' && body.couponCode.trim()
        ? body.couponCode.trim().toUpperCase()
        : undefined;
    const isTestOrder = body.testMode === true && orderId.startsWith('order_test_');
    const simulatedFailure = body.simulatedFailure === true;

    if (!(rawPlan in PLAN_AMOUNT_INR) || rawPlan === 'FREE') {
      throw new HttpError(400, 'Invalid paid plan specified.');
    }
    const plan = rawPlan as Plan;
    const baseAmountInr =
      cycle === 'annual' && PLAN_ANNUAL_AMOUNT_INR[plan]
        ? PLAN_ANNUAL_AMOUNT_INR[plan]!
        : PLAN_AMOUNT_INR[plan];
    const amountInr =
      typeof body.amountInr === 'number' && Number.isFinite(body.amountInr) && body.amountInr >= 0
        ? Math.round(body.amountInr)
        : baseAmountInr;

    const isLiveVerified = signingSecret && !isTestOrder;
    if (isLiveVerified) {
      if (!orderId || !paymentId || !signature) {
        throw new HttpError(400, 'Missing orderId, paymentId, or Razorpay signature.');
      }
      const isValid = verifyHmacSignature(`${orderId}|${paymentId}`, signature, signingSecret);
      if (!isValid) {
        sendJson(res, 400, {
          verified: false,
          status: 'FAILED',
          error: 'Payment signature verification failed.',
        });
        return;
      }
    } else if (!isTestOrder) {
      sendJson(res, 501, {
        configured: false,
        error: 'Payment gateway not configured. Connect Razorpay credentials before live launch.',
      });
      return;
    }

    const externalId = paymentId || `pay_test_${Date.now().toString(36)}`;
    const gateway = isTestOrder ? 'razorpay-test' : 'razorpay';
    const status = simulatedFailure ? 'FAILED' : 'CAPTURED';
    const creditsAdded = PLAN_CREDITS_ALLOWANCE[plan];

    if (!isDatabaseConfigured()) {
      sendJson(res, 200, {
        verified: !simulatedFailure,
        persisted: false,
        testMode: isTestOrder,
        status,
        plan,
        amountInr,
        couponCode,
        creditsAdded: simulatedFailure ? 0 : creditsAdded,
        creditsAllowance: creditsAdded,
        externalId,
      });
      return;
    }

    const user = await requireUser(req);
    const prisma = getPrisma();

    if (simulatedFailure) {
      const existingFail = await prisma.subscriptionEvent.findUnique({ where: { externalId } });
      if (!existingFail) {
        await prisma.subscriptionEvent.create({
          data: {
            userId: user.id,
            gateway,
            externalId,
            plan,
            couponCode: couponCode ?? null,
            status: 'FAILED',
            amountInr,
          },
        });
      }
      sendJson(res, 200, {
        verified: false,
        persisted: true,
        testMode: isTestOrder,
        status: 'FAILED',
        plan,
        amountInr,
        couponCode,
        creditsAdded: 0,
        creditsRemaining: user.creditsRemaining,
        creditsAllowance: user.creditsRemaining,
        externalId,
      });
      return;
    }

    // Atomic transaction with externalId idempotency guard + credit rollover (increment)
    const txResult = await prisma.$transaction(async (tx) => {
      const existingEvent = await tx.subscriptionEvent.findUnique({
        where: { externalId },
      });

      if (existingEvent) {
        const currentUser = await tx.user.findUnique({
          where: { id: user.id },
          select: { plan: true, creditsRemaining: true },
        });
        return {
          idempotent: true,
          plan: currentUser?.plan ?? plan,
          creditsAdded: 0,
          creditsRemaining: currentUser?.creditsRemaining ?? user.creditsRemaining,
        };
      }

      await tx.subscriptionEvent.create({
        data: {
          userId: user.id,
          gateway,
          externalId,
          plan,
          couponCode: couponCode ?? null,
          status: 'CAPTURED',
          amountInr,
        },
      });

      if (couponCode) {
        await tx.coupon.updateMany({
          where: { code: couponCode },
          data: { usedCount: { increment: 1 } },
        });
      }

      // Credits roll over / stack: existingRemainingCredits + newPlanCredits
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: {
          plan,
          creditsRemaining: { increment: creditsAdded },
          creditsResetAt: getNextResetDate(plan),
        },
        select: { plan: true, creditsRemaining: true },
      });

      return {
        idempotent: false,
        plan: updatedUser.plan,
        creditsAdded,
        creditsRemaining: updatedUser.creditsRemaining,
      };
    });

    sendJson(res, 200, {
      verified: true,
      persisted: true,
      idempotent: txResult.idempotent,
      testMode: isTestOrder,
      status: 'CAPTURED',
      plan: txResult.plan,
      amountInr,
      couponCode,
      creditsAdded: txResult.creditsAdded,
      creditsRemaining: txResult.creditsRemaining,
      creditsAllowance: txResult.creditsRemaining,
      externalId,
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
