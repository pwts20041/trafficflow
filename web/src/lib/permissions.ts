import type { UserRole } from '@prisma/client';

/** Client-safe role checks — no server imports. */

export function canManageOrg(role: UserRole) {
  return role === 'OWNER' || role === 'ADMIN';
}

export function canApprove(role: UserRole) {
  return role === 'OWNER' || role === 'ADMIN' || role === 'ENGINEER';
}

export function canReview(role: UserRole) {
  return ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER'].includes(role);
}

export function canUpload(role: UserRole) {
  return ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST'].includes(role);
}

export function canAccessNav(href: string, role: UserRole): boolean {
  if (href === '/team' || href === '/audit') return canManageOrg(role);
  if (href === '/benchmark') return role !== 'CLIENT_VIEWER';
  if (href === '/videos/upload') return canUpload(role);
  if (href === '/field/capture') return canUpload(role);
  if (href === '/review') return canReview(role);
  if (href === '/reports') return role !== 'CLIENT_VIEWER';
  if (href === '/comments') return role !== 'CLIENT_VIEWER';
  return true;
}
