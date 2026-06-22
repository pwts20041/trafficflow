import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { assessProjectSubmissionReadiness } from '@/lib/canada-municipal';
import { serializeForJson } from '@/lib/utils';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: { id, organizationId: session.organizationId },
    include: {
      municipality: true,
      intersections: true,
      videos: {
        include: {
          countIntervals: { include: { movementCounts: true }, orderBy: { startTime: 'asc' } },
        },
      },
      reports: true,
    },
  });
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const unresolvedQaFlags = await prisma.qaFlag.count({
    where: { video: { projectId: id }, resolved: false },
  });

  const readiness = assessProjectSubmissionReadiness({
    project,
    intersections: project.intersections,
    videos: project.videos,
    reports: project.reports,
    unresolvedQaFlags,
  });

  return NextResponse.json(serializeForJson({ projectId: id, ...readiness }));
}
