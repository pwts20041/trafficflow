import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { createSession, requireSession, logAudit, sessionFromUser } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const { accepted } = await req.json();
    if (!accepted) {
      return NextResponse.json({ error: 'You must accept the terms to continue' }, { status: 400 });
    }

    const user = await prisma.user.update({
      where: { id: session.id },
      data: { termsAcceptedAt: new Date() },
    });

    await createSession(sessionFromUser(user));
    await logAudit('TERMS_ACCEPTED', 'User', user.id, user.id, null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    console.error('Accept terms error:', err);
    return NextResponse.json({ error: 'Could not save acceptance' }, { status: 500 });
  }
}
