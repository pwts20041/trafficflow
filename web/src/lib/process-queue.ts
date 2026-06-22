/** Queue video for async worker processing after validating preconditions. */
import { prisma } from '@/lib/db';
import { enqueueJob } from '@/lib/queue';
import { hasConfiguredZones, zonesConfiguredMessage } from '@/lib/zones';

export class ProcessingPreconditionError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ProcessingPreconditionError';
  }
}

export async function queueVideoProcessing(videoId: string): Promise<'queued'> {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: { intersection: true },
  });
  if (!video) throw new ProcessingPreconditionError('Video not found');
  if (video.engineerApproved) {
    throw new ProcessingPreconditionError('Cannot re-process engineer-approved video');
  }
  if (
    !hasConfiguredZones(video.intersection.entryZones, video.intersection.exitZones)
  ) {
    throw new ProcessingPreconditionError(zonesConfiguredMessage());
  }

  const activeJob = await prisma.processingJob.findFirst({
    where: {
      videoId,
      jobType: 'process_video',
      status: { in: ['QUEUED', 'RUNNING'] },
    },
  });
  if (activeJob) {
    throw new ProcessingPreconditionError('Video is already queued or processing');
  }

  const job = await prisma.processingJob.create({
    data: { videoId, jobType: 'process_video', status: 'QUEUED', progress: 0 },
  });
  await prisma.video.update({ where: { id: videoId }, data: { status: 'UPLOADED' } });
  await enqueueJob({ type: 'process_video', videoId, jobId: job.id });
  return 'queued';
}
