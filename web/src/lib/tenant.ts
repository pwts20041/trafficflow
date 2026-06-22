import { prisma } from '@/lib/db';
import type { SessionUser } from '@/lib/auth';

export class TenantAccessError extends Error {
  status = 403;
  constructor(message = 'Forbidden') {
    super(message);
    this.name = 'TenantAccessError';
  }
}

export class NotFoundError extends Error {
  status = 404;
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** Verify project belongs to the user's organization. */
export async function assertProjectAccess(projectId: string, session: SessionUser) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId: session.organizationId },
    select: { id: true, organizationId: true },
  });
  if (!project) throw new NotFoundError('Project not found');
  return project;
}

/** Verify intersection exists and belongs to an org-scoped project. */
export async function assertIntersectionAccess(intersectionId: string, session: SessionUser) {
  const intersection = await prisma.intersection.findFirst({
    where: { id: intersectionId, project: { organizationId: session.organizationId } },
    select: { id: true, projectId: true },
  });
  if (!intersection) throw new NotFoundError('Intersection not found');
  return intersection;
}

/** Verify intersection belongs to the given project (both org-scoped). */
export async function assertIntersectionInProject(
  intersectionId: string,
  projectId: string,
  session: SessionUser
) {
  const intersection = await prisma.intersection.findFirst({
    where: {
      id: intersectionId,
      projectId,
      project: { organizationId: session.organizationId },
    },
    select: { id: true, projectId: true },
  });
  if (!intersection) throw new NotFoundError('Intersection not found for this project');
  return intersection;
}

/** Verify video belongs to the user's organization. */
export async function assertVideoAccess(videoId: string, session: SessionUser) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, project: { organizationId: session.organizationId } },
    select: { id: true, projectId: true, engineerApproved: true },
  });
  if (!video) throw new NotFoundError('Video not found');
  return video;
}

/** Verify user ID belongs to the same organization (for assignments). */
export async function assertOrgUser(userId: string, session: SessionUser) {
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId: session.organizationId },
    select: { id: true },
  });
  if (!user) throw new NotFoundError('User not found in organization');
  return user;
}

export function handleApiError(err: unknown) {
  if (err instanceof TenantAccessError || err instanceof NotFoundError) {
    return { message: err.message, status: err.status };
  }
  if (err instanceof Error && err.name === 'QuotaExceededError') {
    return { message: err.message, status: 402 };
  }
  if (err instanceof Error && err.name === 'ProcessingPreconditionError') {
    return { message: err.message, status: 400 };
  }
  if (err instanceof Error && err.message === 'Unauthorized') {
    return { message: 'Unauthorized', status: 401 };
  }
  return null;
}
