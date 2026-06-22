import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { getFileMetadata, getFileStream } from '@/lib/storage';

async function resolveSetupPhoto(sessionOrgId: string, videoId: string) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, project: { organizationId: sessionOrgId } },
    select: { setupPhotoKey: true },
  });
  if (!video?.setupPhotoKey) return null;

  try {
    const meta = await getFileMetadata(video.setupPhotoKey);
    return {
      key: video.setupPhotoKey,
      size: meta.size,
      contentType: meta.contentType.startsWith('image/') ? meta.contentType : 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const photo = await resolveSetupPhoto(session.organizationId, id);
  if (!photo) return NextResponse.json({ error: 'Setup photo not found' }, { status: 404 });

  try {
    const response = await getFileStream(photo.key);
    const body = response.Body;
    if (!body) return NextResponse.json({ error: 'Empty file' }, { status: 404 });

    return new NextResponse(body as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': photo.contentType,
        'Content-Length': String(photo.size),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (err) {
    console.error('Setup photo stream failed:', photo.key, err);
    return NextResponse.json({ error: 'Failed to load setup photo' }, { status: 500 });
  }
}
