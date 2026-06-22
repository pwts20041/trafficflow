import { claimNextVideoJob, claimJobFromWake, recoverStaleRunningJobs, failVideoJob } from '@/lib/job-queue';
import { dequeueJob, ackJob, requeueProcessingJobs } from '@/lib/queue';
import { processVideoInline } from '@/lib/process-video';
import { logger } from '@/lib/logger';
import { runStartupChecks } from '@/lib/startup-checks';
import type { JobPayload } from '@/lib/queue';

async function main() {
  runStartupChecks();
  await requeueProcessingJobs();
  await recoverStaleRunningJobs();
  logger.info('worker_started');

  while (true) {
    let pendingAck: JobPayload | null = null;
    let videoId: string | undefined;
    let jobId: string | undefined;

    try {
      const claimed = await claimNextVideoJob();
      if (claimed) {
        videoId = claimed.videoId;
        jobId = claimed.jobId;
      } else {
        const job = await dequeueJob();
        if (!job) continue;
        if (job.type !== 'process_video' || !job.videoId) {
          await ackJob(job);
          continue;
        }
        pendingAck = job;
        const fromWake = await claimJobFromWake(job);
        if (!fromWake) {
          await ackJob(job);
          pendingAck = null;
          continue;
        }
        videoId = fromWake.videoId;
        jobId = fromWake.jobId;
      }

      logger.info('processing_video', { videoId, jobId });
      await processVideoInline(videoId, jobId);
      if (pendingAck) await ackJob(pendingAck);
      logger.info('completed_video', { videoId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('worker_error', { videoId, jobId, error: message });
      if (videoId) {
        await failVideoJob(videoId, jobId, message);
      }
      if (pendingAck) {
        try {
          await ackJob(pendingAck);
        } catch {
          // ignore ack failures
        }
      }
    }
  }
}

main().catch((err) => {
  logger.error('worker_fatal', { error: String(err) });
  process.exit(1);
});
