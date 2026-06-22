import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';

export async function GET() {
  try {
    const session = await requireManageOrg();
    const users = await prisma.user.findMany({
      where: { organizationId: session.organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        suspendedAt: true,
        createdAt: true,
        _count: {
          select: {
            assignedProjects: true,
            analystProjects: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });

    return NextResponse.json(
      users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        suspendedAt: u.suspendedAt,
        createdAt: u.createdAt,
        projectCount: u._count.assignedProjects + u._count.analystProjects,
        isSelf: u.id === session.id,
      }))
    );
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load team' }, { status: 500 });
  }
}
