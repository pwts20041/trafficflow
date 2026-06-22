import { prisma } from '@/lib/db';
import { TMC_ALL_MOVEMENTS } from '@/lib/utils';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const AI_TIMEOUT_MS = parseInt(process.env.AI_PROCESS_TIMEOUT_MS || '600000', 10);
const ALLOW_SIMULATION =
  process.env.ALLOW_SIMULATION_COUNTS === 'true' || process.env.NODE_ENV !== 'production';

interface ProcessResult {
  intervals: Array<{
    intervalMinutes: number;
    startTimeSec: number;
    endTimeSec: number;
    isPeakHour: boolean;
    peakType: string | null;
    confidence: number;
    movementCounts: Array<{
      movement: string;
      vehicleClass: string;
      aiCount: number;
      finalCount: number;
      confidence: number;
    }>;
  }>;
  tracks: Array<{
    trackId: number;
    vehicleClass: string;
    entryZone: string | null;
    exitZone: string | null;
    movement: string | null;
    startFrame: number;
    endFrame: number;
    confidence: number;
  }>;
  qaFlags: Array<{
    flagType: string;
    startTime: number;
    endTime: number;
    movement?: string;
    confidence: number;
    reason: string;
    action: string;
  }>;
  overallConfidence: number;
  detectionModel?: string;
  modelPreset?: string;
  modelRequested?: string;
  modelFallbackReason?: string | null;
  inferenceDevice?: string;
  countsFromSimulation?: boolean;
}

const VEHICLE_CLASSES = ['PASSENGER_CAR', 'SUV_PICKUP', 'VAN', 'SINGLE_UNIT_TRUCK', 'BUS', 'MOTORCYCLE'];

function simulateProcessing(durationSeconds: number, recordingStart: Date, intervalMinutes = 15): ProcessResult {
  const intervalSeconds = intervalMinutes * 60;
  const numIntervals = Math.max(1, Math.ceil(durationSeconds / intervalSeconds));
  const intervals: ProcessResult['intervals'] = [];
  const tracks: ProcessResult['tracks'] = [];
  const qaFlags: ProcessResult['qaFlags'] = [];
  let trackId = 1;

  const vehicleMovements = TMC_ALL_MOVEMENTS.slice(0, 12);
  const baseHour =
    recordingStart.getHours() + recordingStart.getMinutes() / 60 + recordingStart.getSeconds() / 3600;

  for (let i = 0; i < numIntervals; i++) {
    const startSec = i * intervalSeconds;
    const endSec = Math.min((i + 1) * intervalSeconds, durationSeconds);
    const hour = (baseHour + startSec / 3600) % 24;
    const isPeak = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 18);
    const baseVolume = isPeak ? 55 : 28;
    const confidence = isPeak ? 0.86 + Math.random() * 0.08 : 0.9 + Math.random() * 0.07;

    const movementCounts: ProcessResult['intervals'][0]['movementCounts'] = [];

    for (const movement of vehicleMovements) {
      const count = Math.max(0, Math.round(baseVolume / vehicleMovements.length + (Math.random() - 0.5) * 4));
      const vehicleClass = VEHICLE_CLASSES[Math.floor(Math.random() * VEHICLE_CLASSES.length)];
      for (let t = 0; t < Math.min(count, 3); t++) {
        tracks.push({
          trackId: trackId++,
          vehicleClass,
          entryZone: null,
          exitZone: null,
          movement,
          startFrame: Math.floor(startSec * 2),
          endFrame: Math.floor(endSec * 2),
          confidence,
        });
      }
      movementCounts.push({
        movement,
        vehicleClass,
        aiCount: count,
        finalCount: count,
        confidence: Math.round(confidence * 1000) / 1000,
      });
    }

    const pedCount = Math.max(0, Math.round((isPeak ? 8 : 3) + (Math.random() - 0.5) * 3));
    const bikeCount = Math.max(0, Math.round((isPeak ? 4 : 1) + (Math.random() - 0.5) * 2));
    const uturnCount = Math.max(0, Math.round((isPeak ? 3 : 1) + (Math.random() - 0.5) * 2));

    for (const [movement, vehicleClass, count] of [
      ['PED_CROSSING', 'PEDESTRIAN', pedCount],
      ['BIKE_CROSSING', 'BICYCLE', bikeCount],
      ['U_TURN', 'PASSENGER_CAR', uturnCount],
    ] as const) {
      movementCounts.push({
        movement,
        vehicleClass,
        aiCount: count,
        finalCount: count,
        confidence: Math.round(confidence * 1000) / 1000,
      });
      for (let t = 0; t < Math.min(count, 3); t++) {
        tracks.push({
          trackId: trackId++,
          vehicleClass,
          entryZone: null,
          exitZone: null,
          movement,
          startFrame: Math.floor(startSec * 2),
          endFrame: Math.floor(endSec * 2),
          confidence,
        });
      }
    }

    if (confidence < 0.88) {
      qaFlags.push({
        flagType: 'OCCLUSION',
        startTime: startSec,
        endTime: endSec,
        confidence,
        reason: 'Simulated low-confidence interval — manual review recommended',
        action: 'Manual review required',
      });
    }

    intervals.push({
      intervalMinutes,
      startTimeSec: startSec,
      endTimeSec: endSec,
      isPeakHour: isPeak,
      peakType: hour >= 7 && hour <= 9 ? 'AM' : hour >= 16 && hour <= 18 ? 'PM' : null,
      confidence: Math.round(confidence * 1000) / 1000,
      movementCounts,
    });
  }

  const overallConfidence = intervals.reduce((s, i) => s + i.confidence, 0) / intervals.length;

  return {
    intervals,
    tracks: tracks.slice(0, 200),
    qaFlags,
    overallConfidence: Math.round(overallConfidence * 1000) / 1000,
  };
}

async function callAiService(
  videoKey: string,
  entryZones: unknown[],
  exitZones: unknown[],
  durationSeconds: number,
  weather: string | null,
  modelPreset: string
): Promise<ProcessResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(`${AI_SERVICE_URL}/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.AI_SERVICE_API_KEY
          ? { 'X-API-Key': process.env.AI_SERVICE_API_KEY }
          : {}),
      },
      body: JSON.stringify({
        videoKey,
        entryZones,
        exitZones,
        durationSeconds,
        weather,
        intervalMinutes: 15,
        modelPreset,
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`AI service error: ${response.statusText}`);
    return response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function markProcessingFailed(videoId: string, error: string) {
  await prisma.video.update({ where: { id: videoId }, data: { status: 'FAILED' } });
  await prisma.processingJob.updateMany({
    where: { videoId, jobType: 'process_video', status: 'RUNNING' },
    data: { status: 'FAILED', error, completedAt: new Date() },
  });
}

async function saveProcessingResult(
  videoId: string,
  intersectionId: string,
  recordingStart: Date,
  result: ProcessResult,
  countsFromSimulation: boolean
) {
  for (const interval of result.intervals) {
    const startTime = new Date(recordingStart.getTime() + interval.startTimeSec * 1000);
    const endTime = new Date(recordingStart.getTime() + interval.endTimeSec * 1000);

    const countInterval = await prisma.countInterval.create({
      data: {
        videoId,
        intersectionId,
        intervalMinutes: interval.intervalMinutes,
        startTime,
        endTime,
        isPeakHour: interval.isPeakHour,
        peakType: interval.peakType,
        confidence: interval.confidence,
      },
    });

    for (const mc of interval.movementCounts) {
      await prisma.movementCount.create({
        data: {
          videoId,
          intersectionId,
          countIntervalId: countInterval.id,
          movement: mc.movement as never,
          vehicleClass: mc.vehicleClass as never,
          aiCount: mc.aiCount,
          finalCount: mc.finalCount,
          confidence: mc.confidence,
        },
      });
    }
  }

  for (const track of result.tracks || []) {
    await prisma.objectTrack.create({
      data: {
        videoId,
        trackId: track.trackId,
        vehicleClass: track.vehicleClass as never,
        entryZone: track.entryZone,
        exitZone: track.exitZone,
        movement: track.movement as never,
        startFrame: track.startFrame,
        endFrame: track.endFrame,
        confidence: track.confidence,
      },
    });
  }

  for (const flag of result.qaFlags || []) {
    await prisma.qaFlag.create({
      data: {
        videoId,
        flagType: flag.flagType as never,
        startTime: flag.startTime,
        endTime: flag.endTime,
        movement: flag.movement as never,
        confidence: flag.confidence,
        reason: flag.reason,
        action: flag.action || 'Manual review required',
      },
    });
  }

  await prisma.video.update({
    where: { id: videoId },
    data: {
      status: 'PROCESSED',
      aiConfidence: result.overallConfidence,
      reviewStatus: 'PENDING',
      countsFromSimulation,
    },
  });

  await prisma.processingJob.updateMany({
    where: { videoId, jobType: 'process_video', status: 'RUNNING' },
    data: { status: 'COMPLETED', progress: 100, completedAt: new Date(), result: result as object },
  });
}

export async function processVideoInline(videoId: string, expectedJobId?: string) {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: {
      intersection: true,
      project: { select: { organizationId: true } },
    },
  });
  if (!video) throw new Error('Video not found');
  if (video.engineerApproved) throw new Error('Cannot re-process engineer-approved video');

  const runningJob = await prisma.processingJob.findFirst({
    where: { videoId, jobType: 'process_video', status: 'RUNNING' },
    orderBy: { startedAt: 'desc' },
  });
  if (runningJob && expectedJobId && runningJob.id !== expectedJobId) {
    throw new Error('Another worker is already processing this video');
  }

  const existingJob = expectedJobId
    ? await prisma.processingJob.findUnique({ where: { id: expectedJobId } })
    : await prisma.processingJob.findFirst({
        where: { videoId, jobType: 'process_video', status: { in: ['QUEUED', 'RUNNING'] } },
        orderBy: { createdAt: 'desc' },
      });

  if (existingJob?.status === 'QUEUED') {
    const claimed = await prisma.processingJob.updateMany({
      where: { id: existingJob.id, status: 'QUEUED' },
      data: { status: 'RUNNING', startedAt: new Date(), progress: 10 },
    });
    if (claimed.count === 0) throw new Error('Job already claimed by another worker');
  } else if (!existingJob) {
    await prisma.processingJob.create({
      data: { videoId, jobType: 'process_video', status: 'RUNNING', startedAt: new Date(), progress: 10 },
    });
  } else if (existingJob.status === 'RUNNING' && !existingJob.startedAt) {
    await prisma.processingJob.update({
      where: { id: existingJob.id },
      data: { startedAt: new Date(), progress: 10 },
    });
  }
  await prisma.video.update({ where: { id: videoId }, data: { status: 'PROCESSING' } });

  await prisma.movementCount.deleteMany({ where: { videoId } });
  await prisma.countInterval.deleteMany({ where: { videoId } });
  await prisma.qaFlag.deleteMany({ where: { videoId } });
  await prisma.objectTrack.deleteMany({ where: { videoId } });

  const entryZones = (video.intersection.entryZones as unknown[]) || [];
  const exitZones = (video.intersection.exitZones as unknown[]) || [];
  const recordingStart = new Date(video.recordingStart);
  const recordingEnd = new Date(video.recordingEnd);
  const durationSeconds = Math.max(
    60,
    recordingEnd.getTime() > recordingStart.getTime()
      ? (recordingEnd.getTime() - recordingStart.getTime()) / 1000
      : video.durationSeconds || 7200
  );

  const org = await prisma.organization.findUnique({
    where: { id: video.project.organizationId },
    select: { aiModelPreset: true },
  });
  const modelPreset = org?.aiModelPreset ?? 'auto';

  let result: ProcessResult;
  let countsFromSimulation = false;
  try {
    result = await callAiService(
      video.originalKey,
      entryZones,
      exitZones,
      durationSeconds,
      video.weather,
      modelPreset
    );
    if (result.countsFromSimulation) {
      countsFromSimulation = true;
      if (!ALLOW_SIMULATION) {
        await markProcessingFailed(videoId, 'AI returned simulated counts — real video processing required');
        throw new Error('Simulated counts are not allowed in production');
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI processing failed';
    if (!ALLOW_SIMULATION) {
      await markProcessingFailed(videoId, message);
      throw new Error(message);
    }
    console.warn('AI service unavailable, using simulation fallback:', err);
    result = simulateProcessing(durationSeconds, recordingStart);
    countsFromSimulation = true;
  }

  try {
    await saveProcessingResult(videoId, video.intersectionId, recordingStart, result, countsFromSimulation);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save processing results';
    await markProcessingFailed(videoId, message);
    throw err;
  }
  return result;
}
