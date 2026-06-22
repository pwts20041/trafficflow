import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from './db';
import type { Prisma } from '@prisma/client';
import type { UserRole } from '@prisma/client';
import { getJwtSecret } from './env';
export {
  canManageOrg,
  canApprove,
  canReview,
  canUpload,
  canAccessNav,
} from './permissions';

export type { UserRole };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId: string;
  termsAccepted: boolean;
  sessionVersion: number;
}

export function sessionFromUser(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId: string;
  termsAcceptedAt: Date | null;
  sessionVersion: number;
}): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
    termsAccepted: Boolean(user.termsAcceptedAt),
    sessionVersion: user.sessionVersion,
  };
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(user: SessionUser) {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .sign(getJwtSecret());

  const cookieStore = await cookies();
  cookieStore.set('session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  });
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('session')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const user = payload as unknown as SessionUser;
    return {
      ...user,
      termsAccepted: user.termsAccepted === true,
      sessionVersion: typeof user.sessionVersion === 'number' ? user.sessionVersion : 0,
    };
  } catch {
    return null;
  }
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete('session');
}

const userSessionSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  organizationId: true,
  termsAcceptedAt: true,
  sessionVersion: true,
} as const;

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');

  const user = await prisma.user.findFirst({
    where: { id: session.id, organizationId: session.organizationId, status: 'ACTIVE' },
    select: userSessionSelect,
  });
  if (!user) throw new Error('Unauthorized');
  if (user.sessionVersion !== session.sessionVersion) throw new Error('Unauthorized');
  return sessionFromUser(user);
}

/** For server pages — redirects to login when session invalid or user suspended. */
export async function requirePageSession(): Promise<SessionUser> {
  try {
    return await requireSession();
  } catch {
    redirect('/login');
  }
}

export async function invalidateUserSessions(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
}

export async function logAudit(
  action: string,
  entityType: string,
  entityId: string | null,
  userId: string | null,
  projectId: string | null,
  details?: Prisma.InputJsonValue
) {
  await prisma.auditLog.create({
    data: { action, entityType, entityId, userId, projectId, details: details ?? {} },
  });
}
