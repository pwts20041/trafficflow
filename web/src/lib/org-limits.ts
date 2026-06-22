import { prisma } from '@/lib/db';

export class QuotaExceededError extends Error {
  status = 402;
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

/** Enforce organization video-hour quota before accepting uploads. */
export async function assertVideoUploadQuota(
  organizationId: string,
  additionalSeconds: number
): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { videoHourLimit: true, name: true },
  });
  if (!org?.videoHourLimit) return;

  const agg = await prisma.video.aggregate({
    where: { project: { organizationId } },
    _sum: { durationSeconds: true },
  });
  const usedHours = (agg._sum.durationSeconds ?? 0) / 3600;
  const addHours = additionalSeconds / 3600;
  if (usedHours + addHours > org.videoHourLimit) {
    throw new QuotaExceededError(
      `Video hour limit reached (${org.videoHourLimit} h). Contact support to increase your plan.`
    );
  }
}

export function sanitizeFilename(name: string): string {
  const base = name.replace(/[/\\<>:"|?*\x00-\x1f]/g, '_').replace(/\.\./g, '_').trim();
  return base.slice(0, 180) || 'upload.bin';
}
