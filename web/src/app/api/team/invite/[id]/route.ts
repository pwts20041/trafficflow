import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';
import { logAudit } from '@/lib/auth';

export async function DELETE(
  _: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireManageOrg();
    const { id } = await params;

    const invite = await prisma.userInvite.findFirst({
      where: { id, organizationId: session.organizationId, acceptedAt: null },
    });
    if (!invite) {
      return NextResponse.json({ error: 'Invite not found' }, { status: 404 });
    }

    await prisma.userInvite.delete({ where: { id } });
    await logAudit('REVOKE', 'UserInvite', id, session.id, null, { email: invite.email });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to revoke invite' }, { status: 500 });
  }
}
