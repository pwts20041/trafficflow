import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';
import { logAudit } from '@/lib/auth';
import type { UserRole, UserStatus } from '@prisma/client';
import { canActorAssignRole, canActorManageTarget } from '@/lib/team-guards';

async function countActiveOwners(organizationId: string) {
  return prisma.user.count({
    where: { organizationId, role: 'OWNER', status: 'ACTIVE' },
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireManageOrg();
    const { id } = await params;
    const body = await req.json();

    const target = await prisma.user.findFirst({
      where: { id, organizationId: session.organizationId },
    });
    if (!target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const actor = await prisma.user.findUniqueOrThrow({ where: { id: session.id } });

    if (!canActorManageTarget(actor.role, target.role)) {
      return NextResponse.json({ error: 'You cannot manage this user' }, { status: 403 });
    }

    const data: { role?: UserRole; status?: UserStatus; suspendedAt?: Date | null } = {};

    if (body.role !== undefined) {
      const newRole = body.role as UserRole;
      if (!canActorAssignRole(actor.role, newRole)) {
        return NextResponse.json({ error: 'You cannot assign this role' }, { status: 403 });
      }
      if (target.id === session.id) {
        return NextResponse.json({ error: 'Change your own role from another owner account' }, { status: 400 });
      }
      if (target.role === 'OWNER' && newRole !== 'OWNER') {
        const owners = await countActiveOwners(session.organizationId);
        if (owners <= 1) {
          return NextResponse.json({ error: 'Organization must keep at least one owner' }, { status: 400 });
        }
      }
      data.role = newRole;
    }

    if (body.status !== undefined) {
      const newStatus = body.status as UserStatus;
      if (newStatus !== 'ACTIVE' && newStatus !== 'SUSPENDED') {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      }
      if (target.id === session.id) {
        return NextResponse.json({ error: 'You cannot suspend your own account' }, { status: 400 });
      }
      if (target.role === 'OWNER' && newStatus === 'SUSPENDED') {
        const owners = await countActiveOwners(session.organizationId);
        if (owners <= 1) {
          return NextResponse.json({ error: 'Cannot suspend the only owner' }, { status: 400 });
        }
      }
      data.status = newStatus;
      data.suspendedAt = newStatus === 'SUSPENDED' ? new Date() : null;
    }

    if (!data.role && !data.status) {
      return NextResponse.json({ error: 'No changes provided' }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...data,
        ...(data.role || data.status ? { sessionVersion: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        suspendedAt: true,
      },
    });

    if (data.status === 'SUSPENDED') {
      await prisma.passwordResetToken.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: new Date() },
      });
    }

    await logAudit(
      data.status === 'SUSPENDED' ? 'SUSPEND' : data.status === 'ACTIVE' ? 'REACTIVATE' : 'UPDATE',
      'User',
      id,
      session.id,
      null,
      { role: updated.role, status: updated.status, previousRole: target.role, previousStatus: target.status }
    );

    return NextResponse.json(updated);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}
