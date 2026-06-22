import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, createSession, logAudit, sessionFromUser } from '@/lib/auth';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { apiErrorResponse } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    await rateLimitOrThrow(`accept-invite:${req.headers.get('x-forwarded-for') || 'local'}`, 10, 3600);
    const { token, name, password } = await req.json();
    if (!token || !name?.trim() || !password || password.length < 8) {
      return NextResponse.json({ error: 'Name and password (min 8 characters) are required' }, { status: 400 });
    }

    const invite = await prisma.userInvite.findUnique({ where: { token } });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Invite expired or invalid' }, { status: 404 });
    }

    const existing = await prisma.user.findUnique({ where: { email: invite.email } });
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        email: invite.email,
        name: name.trim(),
        passwordHash: await hashPassword(password),
        role: invite.role,
        organizationId: invite.organizationId,
      },
    });

    await prisma.userInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });

    await createSession(sessionFromUser(user));
    await logAudit('REGISTER', 'User', user.id, user.id, null, { via: 'invite' });
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    console.error('Accept invite error:', err);
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
