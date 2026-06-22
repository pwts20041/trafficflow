import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { serializeForJson } from '@/lib/utils';

export async function GET() {
  const session = await requireSession();
  const orgId = session.organizationId;

  const videoOrgFilter = { project: { organizationId: orgId } };

  const [projectCount, videoCount, pendingReview, awaitingApproval, approvedVideos, reports, qaFlags, reportsAwaitingApproval] = await Promise.all([
    prisma.project.count({ where: { organizationId: orgId } }),
    prisma.video.count({ where: videoOrgFilter }),
    prisma.video.count({
      where: {
        ...videoOrgFilter,
        status: 'PROCESSED',
        engineerApproved: false,
        reviewStatus: { in: ['PENDING', 'IN_REVIEW'] },
      },
    }),
    prisma.video.count({
      where: {
        ...videoOrgFilter,
        status: 'PROCESSED',
        engineerApproved: false,
      },
    }),
    prisma.video.count({ where: { ...videoOrgFilter, engineerApproved: true } }),
    prisma.report.count({ where: { project: { organizationId: orgId } } }),
    prisma.qaFlag.count({ where: { video: { project: { organizationId: orgId } }, resolved: false } }),
    prisma.report.count({ where: { project: { organizationId: orgId }, status: 'IN_REVIEW' } }),
  ]);

  const recentProjects = await prisma.project.findMany({
    where: { organizationId: orgId },
    include: { municipality: true, _count: { select: { videos: true } } },
    orderBy: { updatedAt: 'desc' },
    take: 5,
  });

  const queueSelect = {
    id: true,
    filename: true,
    status: true,
    reviewStatus: true,
    engineerApproved: true,
    aiConfidence: true,
    uploadBatchId: true,
    vendorName: true,
    studyPeriodType: true,
    project: { select: { name: true } },
    intersection: { select: { name: true } },
    qaFlags: { where: { resolved: false }, select: { id: true } },
  } as const;

  const reviewQueue = await prisma.video.findMany({
    where: {
      ...videoOrgFilter,
      status: 'PROCESSED',
      engineerApproved: false,
      reviewStatus: { in: ['PENDING', 'IN_REVIEW'] },
    },
    select: queueSelect,
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const engineerApprovalQueue = await prisma.video.findMany({
    where: {
      ...videoOrgFilter,
      status: 'PROCESSED',
      engineerApproved: false,
    },
    select: queueSelect,
    orderBy: [{ reviewStatus: 'asc' }, { createdAt: 'desc' }],
    take: 20,
  });

  return NextResponse.json(
    serializeForJson({
      stats: {
        projectCount,
        videoCount,
        pendingReview,
        awaitingApproval,
        approvedVideos,
        reports,
        qaFlags,
        reportsAwaitingApproval,
      },
      recentProjects,
      reviewQueue,
      engineerApprovalQueue,
    })
  );
}
