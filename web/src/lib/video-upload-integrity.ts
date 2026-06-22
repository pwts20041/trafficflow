import { prisma } from '@/lib/db';
import {
  buildIntegrityWarnings,
  extractMediaCreatedAt,
  hashFileBuffer,
  type IntegrityWarning,
} from '@/lib/media-integrity';
import { uploadFile } from '@/lib/storage';
import { v4 as uuid } from 'uuid';
import exifr from 'exifr';

export type UploadIntegrityContext = {
  organizationId: string;
  projectId: string;
  sourceType: string;
  countDate: Date;
  recordingStart: Date;
  recordingEnd: Date;
  gpsLat?: number | null;
  gpsLng?: number | null;
  setupPhoto?: File | null;
  videoId?: string;
  mimeType: string;
};

export type UploadIntegrityResult = {
  fileContentHash: string;
  mediaCreatedAt: Date | null;
  setupPhotoKey: string | null;
  setupAttestedAt: Date | null;
  setupGpsLat: number | null;
  setupGpsLng: number | null;
  integrityWarnings: IntegrityWarning[];
};

async function findDuplicateVideo(
  organizationId: string,
  hash: string,
  excludeVideoId?: string
): Promise<{ id: string; filename: string; projectName: string } | null> {
  const dup = await prisma.video.findFirst({
    where: {
      fileContentHash: hash,
      project: { organizationId },
      ...(excludeVideoId ? { id: { not: excludeVideoId } } : {}),
    },
    select: {
      id: true,
      filename: true,
      project: { select: { name: true } },
    },
  });
  if (!dup) return null;
  return { id: dup.id, filename: dup.filename, projectName: dup.project.name };
}

async function extractSetupGps(buffer: Buffer): Promise<{ lat: number; lng: number } | null> {
  try {
    const gps = await exifr.gps(buffer);
    if (gps?.latitude != null && gps?.longitude != null) {
      return { lat: gps.latitude, lng: gps.longitude };
    }
  } catch {
    /* no GPS in photo */
  }
  return null;
}

export async function analyzeUploadIntegrity(
  buffer: Buffer,
  ctx: UploadIntegrityContext
): Promise<UploadIntegrityResult> {
  const fileContentHash = hashFileBuffer(buffer);
  const mediaCreatedAt = await extractMediaCreatedAt(buffer, ctx.mimeType);

  let setupPhotoKey: string | null = null;
  let setupAttestedAt: Date | null = null;
  let setupGpsLat: number | null = null;
  let setupGpsLng: number | null = null;

  if (ctx.setupPhoto && ctx.setupPhoto.size > 0) {
    const photoBuffer = Buffer.from(await ctx.setupPhoto.arrayBuffer());
    setupPhotoKey = `setup/${ctx.projectId}/${uuid()}-${ctx.setupPhoto.name || 'setup.jpg'}`;
    await uploadFile(setupPhotoKey, photoBuffer, ctx.setupPhoto.type || 'image/jpeg');
    setupAttestedAt = new Date();
    const gps = await extractSetupGps(photoBuffer);
    if (gps) {
      setupGpsLat = gps.lat;
      setupGpsLng = gps.lng;
    }
  }

  const duplicateVideo = await findDuplicateVideo(ctx.organizationId, fileContentHash, ctx.videoId);

  const integrityWarnings = buildIntegrityWarnings({
    organizationId: ctx.organizationId,
    projectId: ctx.projectId,
    videoId: ctx.videoId,
    sourceType: ctx.sourceType,
    countDate: ctx.countDate,
    recordingStart: ctx.recordingStart,
    recordingEnd: ctx.recordingEnd,
    gpsLat: ctx.gpsLat,
    gpsLng: ctx.gpsLng,
    setupPhotoProvided: !!setupPhotoKey,
    setupGpsLat,
    setupGpsLng,
    mediaCreatedAt,
    fileContentHash,
    duplicateVideo,
  });

  return {
    fileContentHash,
    mediaCreatedAt,
    setupPhotoKey,
    setupAttestedAt,
    setupGpsLat,
    setupGpsLng,
    integrityWarnings,
  };
}
