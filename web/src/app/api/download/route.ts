import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { getFileBuffer } from '@/lib/storage';

function contentTypeForFilename(filename: string): string {
  if (filename.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (filename.endsWith('.pdf')) return 'application/pdf';
  if (filename.endsWith('.svg')) return 'image/svg+xml';
  if (filename.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (filename.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

async function assertDownloadAccess(key: string, organizationId: string) {
  const exportRecord = await prisma.export.findFirst({
    where: { storageKey: key, project: { organizationId } },
    select: { id: true },
  });
  if (exportRecord) return;

  const video = await prisma.video.findFirst({
    where: {
      project: { organizationId },
      OR: [{ originalKey: key }, { reviewKey: key }],
    },
    select: { id: true },
  });
  if (video) return;

  throw new Error('Forbidden');
}

export async function GET(req: Request) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const key = searchParams.get('key');
  if (!key) return NextResponse.json({ error: 'Missing key' }, { status: 400 });

  try {
    await assertDownloadAccess(key, session.organizationId);
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const filename = searchParams.get('filename') || key.split('/').pop() || 'download';

  try {
    const buffer = await getFileBuffer(key);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': contentTypeForFilename(filename),
        'Content-Disposition': `attachment; filename="${filename.replace(/"/g, '')}"`,
        'Content-Length': String(buffer.length),
      },
    });
  } catch (err) {
    console.error('Download failed:', key, err);
    return NextResponse.json({ error: 'File not found in storage' }, { status: 404 });
  }
}
