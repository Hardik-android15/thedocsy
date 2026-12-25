import { getSessionUser } from '../_auth.ts';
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

type BillingPlan = 'FREE' | 'STARTER' | 'PRO' | 'BUSINESS';

const AUTHORITATIVE_MONTHLY_INR: Record<BillingPlan, number> = {
  FREE: 0,
  STARTER: 49,
  PRO: 99,
  BUSINESS: 299,
};

const AUTHORITATIVE_ANNUAL_INR: Partial<Record<BillingPlan, number>> = {
  PRO: 799,
};

async function validateServerCoupon(
  rawCode: string,
  planId: BillingPlan
): Promise<{ code: string; discountPercent: number } | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;

  if (!isDatabaseConfigured()) {
    throw new HttpError(503, 'Database is not configured to validate promo coupons.');
  }

  const prisma = getPrisma();
  const coupon = await prisma.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive) {
    throw new HttpError(400, `Coupon "${code}" is invalid or inactive.`);
  }
  if (coupon.usedCount >= coupon.maxUses) {
    throw new HttpError(400, `Coupon "${code}" has reached its maximum uses.`);
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new HttpError(400, `Coupon "${code}" has expired.`);
  }
  if (coupon.validPlans.length > 0 && !coupon.validPlans.includes(planId)) {
    throw new HttpError(400, `Coupon "${code}" is not valid for the ${planId} plan.`);
  }
  return { code: coupon.code, discountPercent: coupon.discountPercent };
}

/**
 * Creates a Razorpay Order strictly from authoritative server-side plan prices.
 * Validates promo coupons directly against PostgreSQL.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!validateMethodAndRateLimit(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const rawPlan = typeof body.planId === 'string' ? body.planId.trim().toUpperCase() : '';
    const billingCycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';
    const rawCoupon = typeof body.couponCode === 'string' ? body.couponCode : '';

    if (isDatabaseConfigured()) {
      const user = await getSessionUser(req);
      if (!user) {
        throw new HttpError(401, 'Please sign in before upgrading your plan.');
      }
      if (user.isBanned) {
        throw new HttpError(403, 'Your account has been suspended.');
      }
    }

    if (!(rawPlan in AUTHORITATIVE_MONTHLY_INR) || rawPlan === 'FREE') {
      throw new HttpError(400, 'Select a valid paid plan (STARTER, PRO, or BUSINESS).');
    }

    const planId = rawPlan as BillingPlan;
    const baseAmountInr =
      billingCycle === 'annual' && AUTHORITATIVE_ANNUAL_INR[planId]
        ? AUTHORITATIVE_ANNUAL_INR[planId]!
        : AUTHORITATIVE_MONTHLY_INR[planId];

    const coupon = rawCoupon.trim() ? await validateServerCoupon(rawCoupon, planId) : null;
    const discountAppliedInr = coupon
      ? Math.round(baseAmountInr * (coupon.discountPercent / 100))
      : 0;
    const amountInr = Math.max(1, baseAmountInr - discountAppliedInr);
    const amountPaise = amountInr * 100;

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!keyId || !keySecret) {
      sendJson(res, 200, {
        orderId: `order_test_${Date.now().toString(36)}`,
        amountInr,
        amountPaise,
        currency: 'INR',
        planId,
        billingCycle,
        discountAppliedInr,
        couponCode: coupon?.code,
        testMode: true,
        notice: 'Razorpay keys not configured — using explicit local simulated checkout order.',
      });
      return;
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `fg_${planId.toLowerCase()}_${Date.now().toString(36)}`,
        notes: {
          planId,
          billingCycle,
          couponCode: coupon?.code || '',
        },
      }),
    });

    if (!rzpRes.ok) {
      throw new HttpError(502, `Razorpay order API returned HTTP ${rzpRes.status}.`);
    }

    const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };
    sendJson(res, 200, {
      orderId: order.id,
      amountInr,
      amountPaise: order.amount,
      currency: 'INR',
      planId,
      billingCycle,
      discountAppliedInr,
      couponCode: coupon?.code,
      keyId,
      testMode: false,
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
