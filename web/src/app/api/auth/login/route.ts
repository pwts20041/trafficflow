import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyPassword, createSession, logAudit, sessionFromUser } from '@/lib/auth';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { apiErrorResponse } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    await rateLimitOrThrow(`login:${ip}`, 20, 900);

    const { email, password } = await req.json();
    const user = await prisma.user.findUnique({
      where: { email: email?.trim()?.toLowerCase() },
      include: { organization: true },
    });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    if (user.status === 'SUSPENDED') {
      return NextResponse.json({ error: 'Account suspended. Contact your organization admin.' }, { status: 403 });
    }
    await createSession(sessionFromUser(user));
    await logAudit('LOGIN', 'User', user.id, user.id, null);
    return NextResponse.json({ user: { id: user.id, name: user.name, role: user.role, email: user.email } });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
  }
}
