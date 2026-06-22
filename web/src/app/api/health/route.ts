import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getRedis } from '@/lib/queue';
import { countQueuedVideoJobs } from '@/lib/job-queue';
import { pingStorage } from '@/lib/storage';
import { isProduction } from '@/lib/env';

export async function GET() {
  const checks: Record<string, string> = { app: 'ok' };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
  }

  try {
    const redis = getRedis();
    await redis.ping();
    checks.redis = 'ok';
  } catch {
    checks.redis = 'error';
  }

  try {
    checks.storage = (await pingStorage()) ? 'ok' : 'error';
  } catch {
    checks.storage = 'error';
  }

  if (process.env.AI_SERVICE_URL) {
    try {
      const headers: Record<string, string> = {};
      if (process.env.AI_SERVICE_API_KEY) {
        headers['X-API-Key'] = process.env.AI_SERVICE_API_KEY;
      }
      const res = await fetch(`${process.env.AI_SERVICE_URL}/health`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });
      checks.ai = res.ok ? 'ok' : 'error';
    } catch {
      checks.ai = 'error';
    }
  }

  let queueDepth = 0;
  try {
    queueDepth = await countQueuedVideoJobs();
  } catch {
    // ignore
  }

  const healthy = Object.values(checks).every((v) => v === 'ok');
  const body: Record<string, unknown> = {
    status: healthy ? 'healthy' : 'degraded',
    checks,
    queueDepth,
  };
  if (!isProduction()) {
    body.version = process.env.npm_package_version || '1.0.0';
  }

  return NextResponse.json(body, { status: healthy ? 200 : 503 });
}
