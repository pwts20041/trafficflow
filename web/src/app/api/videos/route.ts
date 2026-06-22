import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canUpload, logAudit } from '@/lib/auth';
import { uploadFile } from '@/lib/storage';
import { parseSourceType } from '@/lib/video-source';
import { analyzeUploadIntegrity } from '@/lib/video-upload-integrity';
import { assertProjectAccess, assertIntersectionInProject, handleApiError } from '@/lib/tenant';
import { assertVideoUploadQuota, sanitizeFilename } from '@/lib/org-limits';
import { rateLimitOrThrow } from '@/lib/rate-limit';
import { v4 as uuid } from 'uuid';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();
  const videos = await prisma.video.findMany({
    where: { project: { organizationId: session.organizationId } },
    include: {
      project: { select: { name: true } },
      intersection: { select: { name: true } },
      _count: { select: { qaFlags: true, movementCounts: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(
    videos.map((v) => ({ ...v, fileSize: v.fileSize.toString() }))
  );
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!canUpload(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

    const setupPhoto = formData.get('setupPhoto') as File | null;
    const projectId = formData.get('projectId') as string;
    const intersectionId = formData.get('intersectionId') as string;
    if (!projectId || !intersectionId) {
      return NextResponse.json({ error: 'Project and intersection are required' }, { status: 400 });
    }

    await assertProjectAccess(projectId, session);
    await assertIntersectionInProject(intersectionId, projectId, session);
    await rateLimitOrThrow(`upload:${session.organizationId}`, 30, 3600);

    const sourceType = parseSourceType(formData.get('sourceType') as string);
    const recordingStart = new Date(formData.get('recordingStart') as string);
    const recordingEnd = new Date(formData.get('recordingEnd') as string);
    const countDate = new Date(formData.get('countDate') as string);
    const durationFromTimes = Math.max(60, (recordingEnd.getTime() - recordingStart.getTime()) / 1000);
    const durationSeconds = parseFloat(formData.get('durationSeconds') as string) || durationFromTimes;
    await assertVideoUploadQuota(session.organizationId, durationSeconds);
    const gpsLat = formData.get('gpsLat') ? parseFloat(formData.get('gpsLat') as string) : null;
    const gpsLng = formData.get('gpsLng') ? parseFloat(formData.get('gpsLng') as string) : null;

    const buffer = Buffer.from(await file.arrayBuffer());
    const integrity = await analyzeUploadIntegrity(buffer, {
      organizationId: session.organizationId,
      projectId,
      sourceType,
      countDate,
      recordingStart,
      recordingEnd,
      gpsLat,
      gpsLng,
      setupPhoto,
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
        cameraDirection: (formData.get('cameraDirection') as string) || null,
        recordingStart,
        recordingEnd,
        countDate,
        weather: (formData.get('weather') as string) || null,
        roadCondition: (formData.get('roadCondition') as string) || null,
        schoolZoneNearby: formData.get('schoolZoneNearby') === 'true',
        constructionNearby: formData.get('constructionNearby') === 'true',
        durationSeconds,
        mediaStartOffsetSeconds: parseFloat(formData.get('mediaStartOffsetSeconds') as string) || 0,
        studyPeriodType: (formData.get('studyPeriodType') as string) || null,
        vendorName: (formData.get('vendorName') as string) || null,
        sourceType,
        gpsLat,
        gpsLng,
        setupPhotoKey: integrity.setupPhotoKey,
        setupAttestedAt: integrity.setupAttestedAt,
        setupGpsLat: integrity.setupGpsLat,
        setupGpsLng: integrity.setupGpsLng,
        fileContentHash: integrity.fileContentHash,
        mediaCreatedAt: integrity.mediaCreatedAt,
        integrityWarnings: integrity.integrityWarnings,
        status: 'UPLOADED',
      },
    });

    await logAudit('UPLOAD', 'Video', video.id, session.id, projectId, { filename: safeName });
    return NextResponse.json({
      ...video,
      fileSize: video.fileSize.toString(),
      nextStep: 'Configure intersection zones on the project page, then run AI counting from the video detail page.',
    });
  } catch (err) {
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    console.error('Video upload error:', err);
    const message = err instanceof Error ? err.message : 'Upload failed';
    if (message.includes('FormData') || message.includes('body')) {
      return NextResponse.json(
        { error: 'Video file too large or upload interrupted. Restart the dev server after updating config, then try again.' },
        { status: 413 }
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
