import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, logAudit, canUpload } from '@/lib/auth';
import { getFileMetadata } from '@/lib/storage';
import { deleteVideoRecord } from '@/lib/delete-resources';
import { assertVideoAccess, handleApiError } from '@/lib/tenant';
import { apiErrorResponse, requireUploadRole } from '@/lib/api-auth';
import { queueVideoProcessing } from '@/lib/process-queue';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const video = await prisma.video.findFirst({
    where: { id, project: { organizationId: session.organizationId } },
    include: {
      project: { include: { municipality: true } },
      intersection: true,
      countIntervals: {
        include: { movementCounts: true },
        orderBy: { startTime: 'asc' },
      },
      qaFlags: { orderBy: { createdAt: 'asc' } },
      processingJobs: { orderBy: { createdAt: 'desc' }, take: 5 },
      movementCounts: true,
    },
  });
  if (!video) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const mediaKey = video.reviewKey || video.originalKey;
  let hasMediaFile = false;
  try {
    await getFileMetadata(mediaKey);
    hasMediaFile = true;
  } catch {
    hasMediaFile = false;
  }

  return NextResponse.json({
    ...video,
    hasMediaFile,
    fileSize: video.fileSize.toString(),
  });
}

export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUploadRole();
    const { id } = await params;
    await assertVideoAccess(id, session);

    await queueVideoProcessing(id);
    const video = await prisma.video.findUnique({ where: { id }, select: { projectId: true } });
    await logAudit('PROCESS', 'Video', id, session.id, video?.projectId ?? null, { queued: true });
    return NextResponse.json({ status: 'queued' });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    const message = err instanceof Error ? err.message : 'Processing failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!canUpload(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await params;
  const existing = await prisma.video.findFirst({
    where: { id, project: { organizationId: session.organizationId } },
    select: { id: true, engineerApproved: true, filename: true, projectId: true },
  });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const video = await deleteVideoRecord(id, session.organizationId);
  if (!video) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await logAudit('DELETE', 'Video', id, session.id, video.projectId, {
    filename: video.filename,
    engineerApproved: video.engineerApproved,
  });
  return NextResponse.json({ ok: true });
}
