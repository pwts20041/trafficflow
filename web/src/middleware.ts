import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { getJwtSecret } from '@/lib/env';

const publicPaths = [
  '/login',
  '/accept-invite',
  '/accept-terms',
  '/forgot-password',
  '/reset-password',
  '/api/auth/login',
  '/api/auth/accept-invite',
  '/api/auth/accept-terms',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const response = NextResponse.next();
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (publicPaths.some((p) => pathname.startsWith(p))) {
    return response;
  }
  if (pathname.startsWith('/api/auth/invite/')) {
    return response;
  }
  if (pathname === '/api/health') {
    return response;
  }

  const token = request.cookies.get('session')?.value;
  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const termsAccepted = payload.termsAccepted === true;
    if (!termsAccepted && !pathname.startsWith('/accept-terms') && !pathname.startsWith('/api/auth/accept-terms')) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Terms not accepted' }, { status: 403 });
      }
      return NextResponse.redirect(new URL('/accept-terms', request.url));
    }
    return response;
  } catch {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
