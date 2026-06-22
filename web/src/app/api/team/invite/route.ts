import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';
import { logAudit } from '@/lib/auth';
import { v4 as uuid } from 'uuid';
import { sendEmail } from '@/lib/email';
import type { UserRole } from '@prisma/client';
import { INVITE_ROLES } from '@/lib/team-guards';

const VALID_ROLES: UserRole[] = INVITE_ROLES;

export async function POST(req: NextRequest) {
  try {
    const session = await requireManageOrg();
    const { email, role } = await req.json();
    if (!email?.trim()) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }
    const inviteRole = (VALID_ROLES.includes(role) ? role : 'ANALYST') as UserRole;

    const existingUser = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (existingUser) {
      return NextResponse.json({ error: 'User already has an account' }, { status: 409 });
    }

    const token = uuid();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await prisma.userInvite.upsert({
      where: {
        organizationId_email: {
          organizationId: session.organizationId,
          email: email.trim().toLowerCase(),
        },
      },
      create: {
        email: email.trim().toLowerCase(),
        role: inviteRole,
        token,
        organizationId: session.organizationId,
        invitedById: session.id,
        expiresAt,
      },
      update: {
        role: inviteRole,
        token,
        invitedById: session.id,
        expiresAt,
        acceptedAt: null,
      },
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const inviteUrl = `${baseUrl}/accept-invite?token=${invite.token}`;

    await sendEmail({
      to: invite.email,
      subject: 'You are invited to TrafficFlow AI',
      text: `You have been invited to join TrafficFlow AI.\n\nCreate your account:\n${inviteUrl}\n\nThis invite expires in 7 days.`,
    });

    await logAudit('INVITE', 'UserInvite', invite.id, session.id, null, { email: invite.email, role: inviteRole });
    return NextResponse.json({ inviteUrl, email: invite.email, expiresAt: invite.expiresAt });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to create invite' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await requireManageOrg();
    const invites = await prisma.userInvite.findMany({
      where: { organizationId: session.organizationId, acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    });
    return NextResponse.json(invites);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to list invites' }, { status: 500 });
  }
}
