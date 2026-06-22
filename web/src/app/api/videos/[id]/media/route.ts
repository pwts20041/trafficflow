import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { getFileMetadata, getFileStream } from '@/lib/storage';

async function resolveVideoMedia(sessionOrgId: string, videoId: string) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, project: { organizationId: sessionOrgId } },
    select: {
      originalKey: true,
      reviewKey: true,
      mimeType: true,
      filename: true,
      fileSize: true,
    },
  });
  if (!video) return null;

  const key = video.reviewKey || video.originalKey;
  let size = Number(video.fileSize);
  let contentType = video.mimeType || 'video/mp4';

  try {
    const meta = await getFileMetadata(key);
    size = meta.size;
    contentType = meta.contentType.startsWith('video/') ? meta.contentType : (video.mimeType || 'video/mp4');
  } catch {
    return null;
  }

  return { key, size, contentType, filename: video.filename };
}

function parseRange(rangeHeader: string | null, size: number): { start: number; end: number } | null {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const [startStr, endStr] = rangeHeader.replace(/bytes=/, '').split('-');
  const start = parseInt(startStr, 10);
  const end = endStr ? parseInt(endStr, 10) : size - 1;
  if (Number.isNaN(start) || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

export async function HEAD(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return new NextResponse(null, { status: 401 });
  }

  const { id } = await params;
  const media = await resolveVideoMedia(session.organizationId, id);
  if (!media) return new NextResponse(null, { status: 404 });

  return new NextResponse(null, {
    status: 200,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': media.contentType,
      'Content-Length': String(media.size),
    },
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const media = await resolveVideoMedia(session.organizationId, id);
  if (!media) return NextResponse.json({ error: 'Video file not found in storage' }, { status: 404 });

  const { key, size, contentType, filename } = media;
  const range = parseRange(req.headers.get('range'), size);

  try {
    const response = await getFileStream(key, range ?? undefined);
    const body = response.Body;
    if (!body) return NextResponse.json({ error: 'Empty file' }, { status: 404 });

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `inline; filename="${filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, max-age=3600',
    };

    if (range) {
      const chunkSize = range.end - range.start + 1;
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
      headers['Content-Length'] = String(chunkSize);
      return new NextResponse(body as unknown as BodyInit, { status: 206, headers });
    }

    headers['Content-Length'] = String(size);
    return new NextResponse(body as unknown as BodyInit, { status: 200, headers });
  } catch (err) {
    console.error('Video stream failed:', key, err);
    return NextResponse.json({ error: 'Video stream failed' }, { status: 500 });
  }
}
