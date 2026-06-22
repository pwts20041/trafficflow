import { prisma } from '@/lib/db';
import { enqueueJob } from '@/lib/queue';
import { logger } from '@/lib/logger';
import type { JobPayload } from '@/lib/queue';

/** Claim the oldest queued video job (DB source of truth — at-least-once safe). */
export async function claimNextVideoJob(): Promise<{ jobId: string; videoId: string } | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = await prisma.processingJob.findFirst({
      where: { jobType: 'process_video', status: 'QUEUED' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, videoId: true },
    });
    if (!candidate) return null;

    const updated = await prisma.processingJob.updateMany({
      where: { id: candidate.id, status: 'QUEUED' },
      data: { status: 'RUNNING', startedAt: new Date(), progress: 5 },
    });
    if (updated.count === 1) {
      return { jobId: candidate.id, videoId: candidate.videoId };
    }
  }
  return null;
}

/** Claim a specific job referenced by a Redis wake message. */
export async function claimJobFromWake(job: JobPayload): Promise<{ jobId: string; videoId: string } | null> {
  if (job.jobId && job.videoId) {
    const updated = await prisma.processingJob.updateMany({
      where: { id: job.jobId, videoId: job.videoId, status: 'QUEUED' },
      data: { status: 'RUNNING', startedAt: new Date(), progress: 5 },
    });
    if (updated.count === 1) return { jobId: job.jobId, videoId: job.videoId };
  }
  if (job.videoId) {
    const candidate = await prisma.processingJob.findFirst({
      where: { videoId: job.videoId, jobType: 'process_video', status: 'QUEUED' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, videoId: true },
    });
    if (candidate) {
      const updated = await prisma.processingJob.updateMany({
        where: { id: candidate.id, status: 'QUEUED' },
        data: { status: 'RUNNING', startedAt: new Date(), progress: 5 },
      });
      if (updated.count === 1) return { jobId: candidate.id, videoId: candidate.videoId };
    }
  }
  return null;
}

export async function failVideoJob(videoId: string, jobId: string | undefined, error: string) {
  await prisma.video.update({ where: { id: videoId }, data: { status: 'FAILED' } });
  if (jobId) {
    await prisma.processingJob.updateMany({
      where: { id: jobId, status: { in: ['QUEUED', 'RUNNING'] } },
      data: { status: 'FAILED', error, completedAt: new Date() },
    });
  } else {
    await prisma.processingJob.updateMany({
      where: { videoId, jobType: 'process_video', status: { in: ['QUEUED', 'RUNNING'] } },
      data: { status: 'FAILED', error, completedAt: new Date() },
    });
  }
}

/** Re-queue jobs stuck in RUNNING (worker crash recovery). */
export async function recoverStaleRunningJobs(maxAgeMinutes = 30) {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
  const stale = await prisma.processingJob.findMany({
    where: {
      jobType: 'process_video',
      status: 'RUNNING',
      startedAt: { lt: cutoff },
    },
    select: { id: true, videoId: true },
  });
  for (const job of stale) {
    await prisma.processingJob.update({
      where: { id: job.id },
      data: { status: 'QUEUED', progress: 0, startedAt: null, error: 'Recovered after worker timeout' },
    });
    await prisma.video.update({ where: { id: job.videoId }, data: { status: 'UPLOADED' } });
    await enqueueJob({ type: 'process_video', videoId: job.videoId, jobId: job.id });
    logger.warn('recovered_stale_job', { jobId: job.id, videoId: job.videoId });
  }
}

export async function countQueuedVideoJobs() {
  return prisma.processingJob.count({
    where: { jobType: 'process_video', status: { in: ['QUEUED', 'RUNNING'] } },
  });
}
