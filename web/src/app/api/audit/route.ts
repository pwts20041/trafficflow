import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';

export async function GET() {
  try {
    const session = await requireManageOrg();
    const logs = await prisma.auditLog.findMany({
      where: {
        OR: [
          { project: { organizationId: session.organizationId } },
          { user: { organizationId: session.organizationId } },
        ],
      },
      include: {
        user: { select: { name: true, email: true } },
        project: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return NextResponse.json(logs);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load audit log' }, { status: 500 });
  }
}
