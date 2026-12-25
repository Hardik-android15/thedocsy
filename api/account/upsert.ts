import {
  checkAllowedMethods,
  createSessionToken,
  ensureSystemConfig,
  generateReferralCode,
  getClientIpAddress,
  getNextResetDate,
  isAdminEmailMatch,
  serializeUser,
  setSessionCookie,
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

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!checkAllowedMethods(req, res, ['POST'])) return;

  try {
    if (!isDatabaseConfigured()) {
      throw new HttpError(503, 'DATABASE_URL is not configured on the server.');
    }

    const prisma = getPrisma();
    const ip = getClientIpAddress(req);
    const blocked = await prisma.blockedIp.findUnique({ where: { ip } });
    if (blocked) {
      throw new HttpError(403, 'Access from this IP address is blocked.');
    }

    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const nameInput = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const referralInput =
      typeof body.referralCode === 'string' ? body.referralCode.trim().toUpperCase() : '';

    if (!email || !email.includes('@') || email.length > 160) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }

    const shouldBeAdmin = isAdminEmailMatch(email);
    const config = await ensureSystemConfig();

    const existing = await prisma.user.findUnique({ where: { email } });
    let user = existing;
    let referralBonusAwarded = 0;

    if (existing) {
      if (existing.isBanned && !shouldBeAdmin) {
        throw new HttpError(403, 'This account has been suspended. Contact support for help.');
      }

      // Promote to ADMIN if email matches process.env.ADMIN_EMAIL, or update empty name.
      if ((shouldBeAdmin && existing.role !== 'ADMIN') || (!existing.name && nameInput)) {
        user = await prisma.user.update({
          where: { id: existing.id },
          data: {
            role: shouldBeAdmin ? 'ADMIN' : existing.role,
            name: existing.name || nameInput || undefined,
          },
        });
      }
    } else {
      const displayName =
        nameInput ||
        email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase()) ||
        'Workspace Member';

      // Generate a unique referral code
      let referralCode = generateReferralCode(displayName);
      for (let attempt = 0; attempt < 5; attempt++) {
        const collision = await prisma.user.findUnique({ where: { referralCode } });
        if (!collision) break;
        referralCode = generateReferralCode(displayName);
      }

      const referrer = referralInput
        ? await prisma.user.findUnique({ where: { referralCode: referralInput } })
        : null;

      const bonus = referrer && config.referralBonusCredits > 0 ? config.referralBonusCredits : 0;
      const baseCredits = Math.max(0, config.defaultFreeCredits);

      user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            name: displayName,
            role: shouldBeAdmin ? 'ADMIN' : 'USER',
            plan: 'FREE',
            creditsRemaining: baseCredits + bonus,
            creditsResetAt: getNextResetDate('FREE'),
            referralCode,
            referredBy: referrer?.referralCode ?? null,
          },
        });

        if (referrer && bonus > 0) {
          await tx.user.update({
            where: { id: referrer.id },
            data: { creditsRemaining: { increment: bonus } },
          });
        }

        return created;
      });

      referralBonusAwarded = bonus;
    }

    if (!user) {
      throw new HttpError(500, 'Could not load or create user account.');
    }

    const token = createSessionToken(user);
    setSessionCookie(res, token);

    const [usageRecords, savedDocuments] = await Promise.all([
      prisma.usageRecord.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.savedDocument.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      }),
    ]);

    sendJson(res, existing ? 200 : 201, {
      user: serializeUser(user),
      isNewUser: !existing,
      referralBonusAwarded,
      usageRecords: usageRecords.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      savedDocuments: savedDocuments.map((d) => ({
        ...d,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    handleEndpointError(res, error);
  }
}
