import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/auth';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';
import { v4 as uuid } from 'uuid';
import type { UserRole } from '@prisma/client';

const VALID_ROLES: UserRole[] = ['ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER'];

export async function GET(_: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.userInvite.findUnique({
    where: { token },
    include: { organization: { select: { name: true } } },
  });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Invite expired or invalid' }, { status: 404 });
  }
  return NextResponse.json({
    email: invite.email,
    role: invite.role,
    organizationName: invite.organization.name,
  });
}
