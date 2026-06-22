import { NextResponse } from 'next/server';
import type { UserRole } from '@prisma/client';
import {
  requireSession,
  canManageOrg,
  canUpload,
  canReview,
  canApprove,
} from '@/lib/auth';
import { QuotaExceededError } from '@/lib/org-limits';
import { handleApiError } from '@/lib/tenant';

export async function requireRole(check: (role: UserRole) => boolean, message = 'Forbidden') {
  const session = await requireSession();
  if (!check(session.role)) {
    const err = new Error(message);
    (err as Error & { status: number }).status = 403;
    throw err;
  }
  return session;
}

export const requireManageOrg = () => requireRole(canManageOrg, 'Admin or owner role required');
export const requireUploadRole = () => requireRole(canUpload, 'Upload role required');
export const requireReviewRole = () => requireRole(canReview, 'Review role required');
export const requireApproveRole = () => requireRole(canApprove, 'Engineer role required');
export const requireNonViewer = () =>
  requireRole((r) => r !== 'CLIENT_VIEWER', 'Client viewer cannot perform this action');

export function apiErrorResponse(err: unknown) {
  const handled = handleApiError(err);
  if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
  if (err instanceof QuotaExceededError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const status = (err as Error & { status?: number }).status;
  if (status) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Request failed' },
      { status }
    );
  }
  if (err instanceof Error && err.message === 'Unauthorized') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}
