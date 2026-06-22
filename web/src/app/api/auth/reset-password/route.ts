import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, createSession, sessionFromUser, logAudit } from '@/lib/auth';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { apiErrorResponse } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    await rateLimitOrThrow(`reset:${ip}`, 10, 3600);

    const { token, password } = await req.json();
    if (!token || !password || password.length < 8) {
      return NextResponse.json({ error: 'Token and password (min 8 characters) are required' }, { status: 400 });
    }

    const reset = await prisma.passwordResetToken.findUnique({
      where: { token },
      include: { user: { select: { id: true, status: true } } },
    });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Reset link expired or invalid' }, { status: 404 });
    }
    if (reset.user.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Account is not active. Contact your organization admin.' }, { status: 403 });
    }

    const user = await prisma.user.update({
      where: { id: reset.userId },
      data: {
        passwordHash: await hashPassword(password),
        sessionVersion: { increment: 1 },
      },
    });

    await prisma.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: new Date() },
    });

    await createSession(sessionFromUser(user));
    await logAudit('PASSWORD_RESET', 'User', user.id, user.id, null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Could not reset password' }, { status: 500 });
  }
}
