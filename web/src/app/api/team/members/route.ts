import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, apiErrorResponse } from '@/lib/api-auth';

/** Active org members for project assignment dropdowns. */
export async function GET() {
  try {
    const session = await requireSession();
    const users = await prisma.user.findMany({
      where: { organizationId: session.organizationId, status: 'ACTIVE' },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json(users);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load members' }, { status: 500 });
  }
}
