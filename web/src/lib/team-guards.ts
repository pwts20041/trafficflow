import type { UserRole } from '@prisma/client';

/** Roles that can be assigned when inviting — never invite as Owner. */
export const INVITE_ROLES: UserRole[] = ['ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER'];

/** Roles an admin may assign (not Owner). */
export const ADMIN_ASSIGNABLE_ROLES: UserRole[] = ['ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER'];

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  OWNER: 'Full organization control, billing, and team management.',
  ADMIN: 'Manage team, projects, and organization settings.',
  ENGINEER: 'Sign off counts, approve videos, and lead studies.',
  ANALYST: 'Upload videos, run AI counts, and perform QA review.',
  REVIEWER: 'QA review and comment on counts (read-heavy).',
  CLIENT_VIEWER: 'View approved deliverables for a client developer.',
};

export function canActorManageTarget(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'OWNER') return true;
  if (actorRole === 'ADMIN') return targetRole !== 'OWNER';
  return false;
}

export function canActorAssignRole(actorRole: UserRole, newRole: UserRole): boolean {
  if (newRole === 'OWNER') return false;
  if (actorRole === 'OWNER') return true;
  if (actorRole === 'ADMIN') return ADMIN_ASSIGNABLE_ROLES.includes(newRole);
  return false;
}
