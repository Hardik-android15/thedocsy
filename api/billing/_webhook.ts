import crypto from 'node:crypto';
import type { Plan } from '@prisma/client';
import {
  PLAN_CREDITS_ALLOWANCE,
  checkAllowedMethods,
  getNextResetDate,
} from '../_auth.ts';
import { getPrisma, isDatabaseConfigured } from '../_prisma.ts';
import {
  HttpError,
  handleEndpointError,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../ai/_http.ts';

const MAX_WEBHOOK_BYTES = 1_000_000; // 1 MB safety limit
const HEX_SHA256_RE = /^[0-9a-f]{64}$/i;

const SUPPORTED_EVENTS = new Set(['payment.captured', 'payment.failed', 'order.paid']);

const AUTHORITATIVE_AMOUNT_TO_PLAN: Record<number, Exclude<Plan, 'FREE'>> = {
  49: 'STARTER',
  99: 'PRO',
  799: 'PRO',
  299: 'BUSINESS',
};

type PaidPlan = Exclude<Plan, 'FREE'>;

interface RazorpayPaymentEntity {
  id?: unknown;
  order_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  email?: unknown;
  notes?: unknown;
}

interface RazorpayOrderEntity {
  id?: unknown;
  amount?: unknown;
  amount_paid?: unknown;
  currency?: unknown;
  status?: unknown;
  notes?: unknown;
}

interface RazorpayWebhookPayload {
  event?: unknown;
  payload?: {
    payment?: { entity?: RazorpayPaymentEntity };
    order?: { entity?: RazorpayOrderEntity };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getHeaderValue(req: ApiRequest, name: string): string {
  const value = req.headers[name];
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
  return '';
}

function readNoteString(
  sources: Array<Record<string, unknown> | undefined>,
  key: string
): string {
  for (const source of sources) {
    if (!source) continue;
    const value = source[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function toPaidPlan(raw: string): PaidPlan | null {
  const upper = raw.trim().toUpperCase();
  if (upper === 'STARTER' || upper === 'PRO' || upper === 'BUSINESS') {
    return upper;
  }
  return null;
}

function resolvePaidPlan(
  noteSources: Array<Record<string, unknown> | undefined>,
  amountInr: number
): PaidPlan | null {
  const fromNotes = toPaidPlan(
    readNoteString(noteSources, 'planId') || readNoteString(noteSources, 'plan')
  );
  if (fromNotes) return fromNotes;
  return AUTHORITATIVE_AMOUNT_TO_PLAN[amountInr] ?? null;
}

function toPaiseNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

async function readRawBody(req: ApiRequest, maxBytes = MAX_WEBHOOK_BYTES): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.byteLength > maxBytes) {
      throw new HttpError(413, 'Webhook payload exceeds the maximum allowed size.');
    }
    return req.body;
  }

  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    if (buf.byteLength > maxBytes) {
      throw new HttpError(413, 'Webhook payload exceeds the maximum allowed size.');
    }
    return buf;
  }

  if (req.body && typeof req.body === 'object') {
    throw new HttpError(
      400,
      'Raw request body is unavailable for webhook signature verification.'
    );
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new HttpError(413, 'Webhook payload exceeds the maximum allowed size.');
    }
    chunks.push(buf);
  }

  return Buffer.concat(chunks);
}

function verifyRawWebhookSignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const trimmed = signature.trim();
  if (!HEX_SHA256_RE.test(trimmed)) return false;

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(trimmed, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function parseWebhookJson(rawBody: Buffer): RazorpayWebhookPayload {
  const text = rawBody.toString('utf8');
  if (!text.trim()) {
    throw new HttpError(400, 'Webhook payload is empty.');
  }
  try {
    const parsed = JSON.parse(text);
    if (!isRecord(parsed)) {
      throw new HttpError(400, 'Webhook payload must be a JSON object.');
    }
    return parsed as RazorpayWebhookPayload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Invalid JSON webhook payload.');
  }
}

/**
 * Razorpay server-to-server webhook endpoint (/api/billing/webhook).
 * Verifies raw-body HMAC-SHA256 via X-Razorpay-Signature using RAZORPAY_WEBHOOK_SECRET.
 * Intentionally requires no user session cookie/token.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['POST'])) return;

  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      sendJson(res, 503, {
        error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
      });
      return;
    }

    const signature = getHeaderValue(req, 'x-razorpay-signature');
    if (!signature) {
      throw new HttpError(400, 'Missing X-Razorpay-Signature header.');
    }

    const rawBody = await readRawBody(req);
    if (!verifyRawWebhookSignature(rawBody, signature, webhookSecret)) {
      sendJson(res, 400, {
        verified: false,
        error: 'Invalid Razorpay webhook signature.',
      });
      return;
    }

    const payload = parseWebhookJson(rawBody);
    const event = typeof payload.event === 'string' ? payload.event.trim() : '';
    const webhookEventId = getHeaderValue(req, 'x-razorpay-event-id') || undefined;

    if (!SUPPORTED_EVENTS.has(event)) {
      sendJson(res, 200, {
        received: true,
        handled: false,
        event: event || 'unknown',
        webhookEventId,
      });
      return;
    }

    const paymentEntity = isRecord(payload.payload?.payment?.entity)
      ? payload.payload.payment.entity
      : undefined;
    const orderEntity = isRecord(payload.payload?.order?.entity)
      ? payload.payload.order.entity
      : undefined;

    const paymentId = typeof paymentEntity?.id === 'string' ? paymentEntity.id.trim() : '';
    const orderId =
      typeof orderEntity?.id === 'string'
        ? orderEntity.id.trim()
        : typeof paymentEntity?.order_id === 'string'
          ? paymentEntity.order_id.trim()
          : '';

    const externalId = paymentId || (event === 'order.paid' ? orderId : '');
    if (!externalId) {
      sendJson(res, 200, {
        received: true,
        handled: false,
        event,
        reason: 'missing_external_id',
        webhookEventId,
      });
      return;
    }

    const noteSources = [
      isRecord(paymentEntity?.notes) ? paymentEntity.notes : undefined,
      isRecord(orderEntity?.notes) ? orderEntity.notes : undefined,
    ];

    const amountPaise =
      event === 'order.paid'
        ? (toPaiseNumber(orderEntity?.amount_paid) ??
          toPaiseNumber(orderEntity?.amount) ??
          toPaiseNumber(paymentEntity?.amount) ??
          0)
        : (toPaiseNumber(paymentEntity?.amount) ?? toPaiseNumber(orderEntity?.amount) ?? 0);
    const amountInr = Math.max(0, Math.round(amountPaise / 100));

    const couponCodeRaw = readNoteString(noteSources, 'couponCode');
    const couponCode = couponCodeRaw ? couponCodeRaw.toUpperCase() : null;
    const resolvedPlan = resolvePaidPlan(noteSources, amountInr);

    if (!isDatabaseConfigured()) {
      sendJson(res, 200, {
        received: true,
        handled: true,
        persisted: false,
        event,
        externalId,
        webhookEventId,
      });
      return;
    }

    const prisma = getPrisma();
    const noteUserId = readNoteString(noteSources, 'userId');
    const candidateEmail = (
      (typeof paymentEntity?.email === 'string' ? paymentEntity.email : '') ||
      readNoteString(noteSources, 'userEmail') ||
      readNoteString(noteSources, 'email')
    )
      .trim()
      .toLowerCase();

    const user = noteUserId
      ? await prisma.user.findUnique({ where: { id: noteUserId } })
      : candidateEmail
        ? await prisma.user.findUnique({ where: { email: candidateEmail } })
        : null;

    if (!user) {
      console.warn('[api/billing/webhook] user not found for event:', event, externalId);
      sendJson(res, 200, {
        received: true,
        handled: false,
        event,
        externalId,
        reason: 'user_not_found',
        webhookEventId,
      });
      return;
    }

    if (event === 'payment.failed') {
      const failedPlan: Plan = resolvedPlan ?? 'PRO';
      try {
        const result = await prisma.$transaction(async (tx) => {
          const existing = await tx.subscriptionEvent.findUnique({
            where: { externalId },
          });
          if (existing) {
            return { idempotent: true, status: existing.status };
          }
          await tx.subscriptionEvent.create({
            data: {
              userId: user.id,
              gateway: 'razorpay',
              externalId,
              plan: failedPlan,
              couponCode,
              status: 'FAILED',
              amountInr,
            },
          });
          return { idempotent: false, status: 'FAILED' };
        });

        sendJson(res, 200, {
          received: true,
          handled: true,
          idempotent: result.idempotent,
          event,
          externalId,
          status: result.status,
          webhookEventId,
        });
        return;
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          sendJson(res, 200, {
            received: true,
            handled: true,
            idempotent: true,
            event,
            externalId,
            webhookEventId,
          });
          return;
        }
        throw error;
      }
    }

    // payment.captured or order.paid
    if (!resolvedPlan) {
      console.warn('[api/billing/webhook] unrecognized plan for event:', event, externalId);
      sendJson(res, 200, {
        received: true,
        handled: false,
        event,
        externalId,
        reason: 'unrecognized_plan',
        webhookEventId,
      });
      return;
    }

    const creditsAdded = PLAN_CREDITS_ALLOWANCE[resolvedPlan];

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.subscriptionEvent.findUnique({
          where: { externalId },
        });

        if (existing) {
          if (existing.status === 'CAPTURED' || existing.status === 'REFUNDED') {
            return { idempotent: true, status: existing.status, creditsAdded: 0 };
          }

          // Guarded transition if a prior FAILED event exists for the same externalId
          const transitioned = await tx.subscriptionEvent.updateMany({
            where: { id: existing.id, status: 'FAILED' },
            data: {
              plan: resolvedPlan,
              couponCode: couponCode ?? existing.couponCode,
              status: 'CAPTURED',
              amountInr,
            },
          });

          if (transitioned.count === 0) {
            return { idempotent: true, status: 'CAPTURED', creditsAdded: 0 };
          }
        } else {
          await tx.subscriptionEvent.create({
            data: {
              userId: user.id,
              gateway: 'razorpay',
              externalId,
              plan: resolvedPlan,
              couponCode,
              status: 'CAPTURED',
              amountInr,
            },
          });
        }

        if (couponCode) {
          await tx.coupon.updateMany({
            where: { code: couponCode },
            data: { usedCount: { increment: 1 } },
          });
        }

        await tx.user.update({
          where: { id: user.id },
          data: {
            plan: resolvedPlan,
            creditsRemaining: { increment: creditsAdded },
            creditsResetAt: getNextResetDate(resolvedPlan),
          },
        });

        return { idempotent: false, status: 'CAPTURED', creditsAdded };
      });

      sendJson(res, 200, {
        received: true,
        handled: true,
        idempotent: result.idempotent,
        event,
        externalId,
        plan: resolvedPlan,
        status: result.status,
        creditsAdded: result.creditsAdded,
        webhookEventId,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        sendJson(res, 200, {
          received: true,
          handled: true,
          idempotent: true,
          event,
          externalId,
          webhookEventId,
        });
        return;
      }
      throw error;
    }
  } catch (error) {
    handleEndpointError(res, error);
  }
}
