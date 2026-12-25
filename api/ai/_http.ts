import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => ApiResponse | void;
}

export const MAX_REQUEST_BYTES = 200_000;
export const MAX_TEXT_CHARS = 30_000;

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

function getClientIp(req: ApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(
  req: ApiRequest,
  limit = 20,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const ip = getClientIp(req);
  const now = Date.now();
  const existing = rateBuckets.get(ip);

  if (!existing || now >= existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    // Occasional cleanup to keep memory bounded
    if (rateBuckets.size > 500) {
      for (const [key, entry] of rateBuckets.entries()) {
        if (now >= entry.resetAt) rateBuckets.delete(key);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const next = res.status(statusCode);
    if (typeof next.json === 'function') {
      next.json(payload);
    } else {
      res.statusCode = statusCode;
      res.end(JSON.stringify(payload));
    }
    return;
  }

  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(
  req: ApiRequest,
  maxBytes = MAX_REQUEST_BYTES
): Promise<Record<string, unknown>> {
  // Vercel serverless functions often pre-populate req.body
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      throw new HttpError(413, 'Request body exceeds the maximum allowed size.');
    }
    return req.body as Record<string, unknown>;
  }

  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
      throw new HttpError(413, 'Request body exceeds the maximum allowed size.');
    }
    return parseJsonOrThrow(req.body);
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new HttpError(413, 'Request body exceeds the maximum allowed size.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  return parseJsonOrThrow(raw);
}

function parseJsonOrThrow(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'Request payload must be a JSON object.');
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Invalid JSON payload.');
  }
}

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function validateMethodAndRateLimit(
  req: ApiRequest,
  res: ApiResponse
): boolean {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.statusCode = 204;
    res.end();
    return false;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return false;
  }

  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    sendJson(res, 429, {
      error: `Too many requests. Please wait ${rate.retryAfterSec}s before trying again.`,
      code: 'RATE_LIMITED',
    });
    return false;
  }

  return true;
}

export function requireConsent(body: Record<string, unknown>): void {
  if (body.consentAccepted !== true) {
    throw new HttpError(
      400,
      'Explicit consent is required before sending document text for AI processing.'
    );
  }
}

export function requireBoundedText(
  value: unknown,
  fieldLabel = 'document text',
  maxChars = MAX_TEXT_CHARS
): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `Missing ${fieldLabel}.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxChars) {
    throw new HttpError(
      413,
      `The ${fieldLabel} exceeds the ${maxChars.toLocaleString()} character limit.`
    );
  }
  return trimmed;
}

export function handleEndpointError(res: ApiResponse, error: unknown): void {
  if (error instanceof HttpError) {
    sendJson(res, error.status, { error: error.message });
    return;
  }
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Unexpected server error while handling AI request.';
  // Never log full document contents; log error name/status only.
  console.error('[api/ai] request failed:', error instanceof Error ? error.name : 'UnknownError');
  sendJson(res, 502, { error: message });
}
