import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { computeBenchmark } from '@/lib/benchmark';
import { requireNonViewer, apiErrorResponse } from '@/lib/api-auth';
import type { MovementType } from '@prisma/client';

export async function POST(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const { aiCounts, humanCounts, videoId, weather, cameraAngle, intersectionType } = await req.json();

    if (videoId) {
      const video = await prisma.video.findFirst({
        where: { id: videoId, project: { organizationId: session.organizationId } },
      });
      if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    let result = computeBenchmark({ aiCounts, humanCounts, weather, cameraAngle, intersectionType });

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.AI_SERVICE_API_KEY) {
        headers['X-API-Key'] = process.env.AI_SERVICE_API_KEY;
      }
      const response = await fetch(`${AI_SERVICE_URL}/benchmark`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ aiCounts, humanCounts, weather, cameraAngle, intersectionType }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        result = { ...(await response.json()), source: 'ai-service' };
      }
    } catch {
      /* local fallback */
    }

    if (videoId) {
      for (const r of result.results) {
        await prisma.accuracyBenchmark.create({
          data: {
            videoId,
            movement: r.movement as MovementType,
            intervalStart: new Date(),
            aiCount: r.aiCount,
            humanCount: r.humanCount,
            accuracy: r.accuracy,
            weather,
            cameraAngle,
            intersectionType,
          },
        });
      }
    }

    return NextResponse.json(result);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Benchmark failed' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await requireNonViewer();
    const benchmarks = await prisma.accuracyBenchmark.findMany({
      where: {
        videoId: {
          in: (
            await prisma.video.findMany({
              where: { project: { organizationId: session.organizationId } },
              select: { id: true },
            })
          ).map((v) => v.id),
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json(benchmarks);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load benchmarks' }, { status: 500 });
  }
}
