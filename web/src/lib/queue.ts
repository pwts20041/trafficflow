import Redis from 'ioredis';

let redis: Redis | null = null;

export function getRedis() {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
  }
  return redis;
}

export const QUEUE_NAME = 'trafficflow:jobs';

export interface JobPayload {
  type: 'process_video' | 'generate_report' | 'generate_export' | 'generate_comment_response';
  videoId?: string;
  jobId?: string;
  projectId?: string;
  reportId?: string;
  commentId?: string;
  exportType?: string;
  userId?: string;
}

const PROCESSING_QUEUE = `${QUEUE_NAME}:processing`;

export async function enqueueJob(payload: JobPayload) {
  const client = getRedis();
  await client.lpush(QUEUE_NAME, JSON.stringify(payload));
}

/** Reliable dequeue: move to processing list until acked. */
export async function dequeueJob(): Promise<JobPayload | null> {
  const client = getRedis();
  const result = await client.brpoplpush(QUEUE_NAME, PROCESSING_QUEUE, 5);
  if (!result) return null;
  return JSON.parse(result) as JobPayload;
}

export async function ackJob(payload: JobPayload) {
  const client = getRedis();
  await client.lrem(PROCESSING_QUEUE, 1, JSON.stringify(payload));
}

export async function requeueProcessingJobs() {
  const client = getRedis();
  while (true) {
    const item = await client.rpoplpush(PROCESSING_QUEUE, QUEUE_NAME);
    if (!item) break;
  }
}
