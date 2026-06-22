import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { sendEmail } from '@/lib/email';
import { v4 as uuid } from 'uuid';
import { apiErrorResponse } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    await rateLimitOrThrow(`forgot:${ip}`, 5, 3600);

    const { email } = await req.json();
    if (!email?.trim()) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase(), status: 'ACTIVE' },
    });

    // Always return success to prevent email enumeration
    if (!user) {
      return NextResponse.json({ ok: true, message: 'If that email exists, a reset link was sent.' });
    }

    const token = uuid();
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;

    await sendEmail({
      to: user.email,
      subject: 'Reset your TrafficFlow AI password',
      text: `Reset your password:\n\n${resetUrl}\n\nThis link expires in 1 hour.`,
    });

    return NextResponse.json({ ok: true, message: 'If that email exists, a reset link was sent.' });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Could not process request' }, { status: 500 });
  }
}
