import crypto from 'node:crypto';
import type { User } from '@prisma/client';
import { HttpError, type ApiRequest, type ApiResponse } from './ai/_http.ts';
import { getPrisma, isDatabaseConfigured } from './_prisma.ts';

export const SESSION_COOKIE_NAME = 'fg_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 14; // 14 days

interface SessionPayload {
  uid: string;
  email: string;
  exp: number;
}

function getSigningSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  // Deterministic server-only secret derived from private server env vars so sessions survive HMR/restarts.
  const seed = process.env.DATABASE_URL?.trim() || process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || 'local-dev-only-key';
  return crypto.createHash('sha256').update(`foliogrid-session:${seed}`).digest('hex');
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function createSessionToken(user: Pick<User, 'id' | 'email'>): string {
  const payload: SessionPayload = {
    uid: user.id,
    email: user.email,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload, 'utf8')
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload, 'utf8')
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as SessionPayload;
    if (!parsed?.uid || !parsed?.email || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: ApiRequest): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function extractSessionToken(req: ApiRequest): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function setSessionCookie(res: ApiResponse, token: string): void {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: ApiResponse): void {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function getSessionUser(req: ApiRequest): Promise<User | null> {
  if (!isDatabaseConfigured()) return null;
  const payload = verifySessionToken(extractSessionToken(req));
  if (!payload) return null;

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: payload.uid } });
  return user;
}

export async function requireUser(req: ApiRequest): Promise<User> {
  if (!isDatabaseConfigured()) {
    throw new HttpError(503, 'Database is not configured on the server.');
  }
  const user = await getSessionUser(req);
  if (!user) {
    throw new HttpError(401, 'Please sign in to continue.');
  }
  return user;
}

export async function requireAdmin(req: ApiRequest): Promise<User> {
  const user = await requireUser(req);
  if (user.role !== 'ADMIN') {
    throw new HttpError(403, 'Administrator access required.');
  }
  return user;
}

export function generateReferralCode(seed = ''): string {
  const clean = seed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'FG';
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${clean}-${rand}`;
}

export function getNextResetDate(plan: 'FREE' | 'STARTER' | 'PRO' | 'BUSINESS'): Date {
  const next = new Date();
  if (plan === 'FREE') {
    next.setHours(24, 0, 0, 0);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

export const PLAN_CREDITS_ALLOWANCE: Record<'FREE' | 'STARTER' | 'PRO' | 'BUSINESS', number> = {
  FREE: 5,
  STARTER: 100,
  PRO: 500,
  BUSINESS: 2000,
};

export function extractQueryParam(req: ApiRequest, key: string): string {
  const rawUrl = req.url || '';
  const qIdx = rawUrl.indexOf('?');
  if (qIdx === -1) return '';
  const params = new URLSearchParams(rawUrl.slice(qIdx + 1));
  return params.get(key)?.trim() ?? '';
}

export function extractPathId(req: ApiRequest, prefix: string): string {
  const urlPath = (req.url || '').split('?')[0];
  if (urlPath.startsWith(prefix)) {
    const raw = decodeURIComponent(urlPath.slice(prefix.length).replace(/\/+$/, ''));
    if (raw && !raw.includes('[...')) return raw;
  }
  const routeParam =
    (typeof req.query?.__route === 'string' && req.query.__route) ||
    (Array.isArray(req.query?.route) ? req.query.route.join('/') : typeof req.query?.route === 'string' ? req.query.route : '');
  if (routeParam) {
    const stripped = routeParam.replace(/^\/+|\/+$/g, '');
    if (prefix.endsWith('/users/') && stripped.startsWith('users/')) {
      return decodeURIComponent(stripped.slice('users/'.length));
    }
  }
  if (req.query && typeof req.query.id === 'string') {
    return req.query.id.trim();
  }
  return '';
}

/**
 * Resolves the sub-route inside a catch-all serverless function across:
 * 1) direct req.url (Vite dev middleware & Vercel direct routing)
 * 2) vercel.json rewrite query param (?__route=...)
 * 3) Vercel native catch-all query param (req.query.route)
 */
export function resolveSubRoute(req: ApiRequest, apiPrefix: string): string {
  const urlPath = (req.url || '').split('?')[0];
  const normalizedPrefix = apiPrefix.endsWith('/') ? apiPrefix : `${apiPrefix}/`;

  if (urlPath.startsWith(normalizedPrefix)) {
    const rest = urlPath.slice(normalizedPrefix.length).replace(/^\/+|\/+$/g, '');
    if (rest && !rest.startsWith('[...')) {
      return rest;
    }
  }

  const fromQuery = extractQueryParam(req, '__route');
  if (fromQuery) {
    return decodeURIComponent(fromQuery).replace(/^\/+|\/+$/g, '');
  }

  const nativeRoute = req.query?.route;
  if (Array.isArray(nativeRoute) && nativeRoute.length > 0) {
    return nativeRoute.join('/').replace(/^\/+|\/+$/g, '');
  }
  if (typeof nativeRoute === 'string' && nativeRoute.trim()) {
    return nativeRoute.trim().replace(/^\/+|\/+$/g, '');
  }

  return '';
}

export function checkAllowedMethods(
  req: ApiRequest,
  res: ApiResponse,
  methods: string[]
): boolean {
  const allowed = Array.from(new Set([...methods, 'OPTIONS'])).join(', ');
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', allowed);
    res.statusCode = 204;
    res.end();
    return false;
  }
  if (!req.method || !methods.includes(req.method)) {
    res.setHeader('Allow', allowed);
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: `Method not allowed. Use ${methods.join(' or ')}.` }));
    return false;
  }
  return true;
}

export function isAdminEmailMatch(email: string): boolean {
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!configured) return false;
  return configured
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)
    .includes(email.trim().toLowerCase());
}

export async function ensureSystemConfig() {
  const prisma = getPrisma();
  return prisma.systemConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      maintenanceMode: false,
      announcementBanner: '',
      defaultFreeCredits: 5,
      activeAiProvider: process.env.AI_PROVIDER?.trim() || 'gemini',
      dailyAiSpendCapInr: 500,
      referralBonusCredits: 10,
    },
    update: {},
  });
}

export async function logAdminAction(
  adminEmail: string,
  action: string,
  target: string,
  details: string
): Promise<void> {
  const prisma = getPrisma();
  await prisma.adminAuditLog.create({
    data: { adminEmail, action, target, details },
  });
}

export function getClientIpAddress(req: ApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name || user.email.split('@')[0],
    role: user.role,
    plan: user.plan,
    isBanned: user.isBanned,
    creditsRemaining: user.creditsRemaining,
    creditsResetAt: user.creditsResetAt.toISOString(),
    referralCode: user.referralCode,
    referredBy: user.referredBy ?? undefined,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
