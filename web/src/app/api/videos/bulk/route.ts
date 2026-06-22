import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canUpload, logAudit } from '@/lib/auth';
import { uploadFile } from '@/lib/storage';
import type { StudyPeriodType } from '@/lib/video-ingest';
import { parseSourceType } from '@/lib/video-source';
import { analyzeUploadIntegrity } from '@/lib/video-upload-integrity';
import { queueVideoProcessing } from '@/lib/process-queue';
import { hasConfiguredZones } from '@/lib/zones';
import {
  assertProjectAccess,
  assertIntersectionInProject,
  handleApiError,
} from '@/lib/tenant';
import { assertVideoUploadQuota, sanitizeFilename } from '@/lib/org-limits';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { v4 as uuid } from 'uuid';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

type BulkItem = {
  filename: string;
  studyPeriodType?: StudyPeriodType;
  countDate?: string;
  recordingStart?: string;
  recordingEnd?: string;
  durationSeconds?: number;
  mediaStartOffsetSeconds?: number;
  intersectionId?: string;
};

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!canUpload(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const formData = await req.formData();
    const projectId = formData.get('projectId') as string;
    const defaultIntersectionId = formData.get('intersectionId') as string;
    const vendorName = (formData.get('vendorName') as string) || null;
    const itemsRaw = formData.get('items') as string;
    const autoProcess = formData.get('autoProcess') === 'true';
    const batchSetupPhoto = formData.get('setupPhoto') as File | null;

    if (!projectId || !defaultIntersectionId) {
      return NextResponse.json({ error: 'Project and intersection are required' }, { status: 400 });
    }

    await assertProjectAccess(projectId, session);
    await assertIntersectionInProject(defaultIntersectionId, projectId, session);
    await rateLimitOrThrow(`bulk-upload:${session.organizationId}`, 10, 3600);

    let items: BulkItem[] = [];
    try {
      items = JSON.parse(itemsRaw || '[]') as BulkItem[];
    } catch {
      return NextResponse.json({ error: 'Invalid batch metadata' }, { status: 400 });
    }

    const files = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 });
    }
    if (files.length > 50) {
      return NextResponse.json({ error: 'Maximum 50 files per batch' }, { status: 400 });
    }

    const totalSeconds = files.reduce((sum, file) => {
      const meta = items.find((i) => i.filename === file.name);
      return sum + (meta?.durationSeconds ?? 7200);
    }, 0);
    await assertVideoUploadQuota(session.organizationId, totalSeconds);

    const uploadBatchId = uuid();
    const sharedWeather = (formData.get('weather') as string) || null;
    const sharedRoad = (formData.get('roadCondition') as string) || null;
    const sharedCamera = (formData.get('cameraDirection') as string) || null;
    const schoolZoneNearby = formData.get('schoolZoneNearby') === 'true';
    const constructionNearby = formData.get('constructionNearby') === 'true';

    const created: Array<{ id: string; filename: string }> = [];

    for (const file of files) {
      const meta = items.find((i) => i.filename === file.name);
      const intersectionId = meta?.intersectionId || defaultIntersectionId;
      if (meta?.intersectionId) {
        await assertIntersectionInProject(intersectionId, projectId, session);
      }
      const recordingStart = meta?.recordingStart ? new Date(meta.recordingStart) : new Date();
      const recordingEnd = meta?.recordingEnd
        ? new Date(meta.recordingEnd)
        : new Date(recordingStart.getTime() + (meta?.durationSeconds ?? 7200) * 1000);
      const countDate = meta?.countDate ? new Date(meta.countDate) : recordingStart;

      const buffer = Buffer.from(await file.arrayBuffer());
      const integrity = await analyzeUploadIntegrity(buffer, {
        organizationId: session.organizationId,
        projectId,
        sourceType: 'VENDOR',
        countDate,
        recordingStart,
        recordingEnd,
        setupPhoto: batchSetupPhoto,
        mimeType: file.type || 'video/mp4',
      });

      const safeName = sanitizeFilename(file.name);
      const key = `videos/${projectId}/${uuid()}-${safeName}`;
      await uploadFile(key, buffer, file.type || 'video/mp4');

      const video = await prisma.video.create({
        data: {
          projectId,
          intersectionId,
          originalKey: key,
          filename: safeName,
          mimeType: file.type || 'video/mp4',
          fileSize: BigInt(buffer.length),
          cameraDirection: sharedCamera,
          recordingStart,
          recordingEnd,
          countDate,
          weather: sharedWeather,
          roadCondition: sharedRoad,
          schoolZoneNearby,
          constructionNearby,
          durationSeconds: meta?.durationSeconds ?? Math.max(60, (recordingEnd.getTime() - recordingStart.getTime()) / 1000),
          mediaStartOffsetSeconds: meta?.mediaStartOffsetSeconds ?? 0,
          studyPeriodType: meta?.studyPeriodType ?? null,
          uploadBatchId,
          vendorName,
          sourceType: parseSourceType('VENDOR'),
          fileContentHash: integrity.fileContentHash,
          mediaCreatedAt: integrity.mediaCreatedAt,
          integrityWarnings: integrity.integrityWarnings,
          setupPhotoKey: integrity.setupPhotoKey,
          setupAttestedAt: integrity.setupAttestedAt,
          setupGpsLat: integrity.setupGpsLat,
          setupGpsLng: integrity.setupGpsLng,
          status: 'UPLOADED',
        },
      });

      await logAudit('UPLOAD', 'Video', video.id, session.id, projectId, {
        filename: safeName,
        uploadBatchId,
        studyPeriodType: meta?.studyPeriodType,
      });

      created.push({ id: video.id, filename: safeName });

      if (autoProcess) {
        const intersection = await prisma.intersection.findUnique({ where: { id: intersectionId } });
        if (
          intersection &&
          hasConfiguredZones(intersection.entryZones, intersection.exitZones)
        ) {
          queueVideoProcessing(video.id).catch(console.error);
        }
      }
    }

    return NextResponse.json({
      uploadBatchId,
      count: created.length,
      videos: created,
      nextStep: autoProcess
        ? 'Processing queued for intersections with configured zones.'
        : 'Configure zones per intersection, then process videos from project or video detail pages.',
    });
  } catch (err) {
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    console.error('Bulk video upload error:', err);
    const message = err instanceof Error ? err.message : 'Bulk upload failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
