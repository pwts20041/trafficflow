import { prisma } from '@/lib/db';
import { processVideoInline } from '@/lib/process-video';
import { SAMPLE_QA_FLAGS } from '@/lib/qa-flags';
import { ensureDemoVideoInStorage, DEMO_VIDEO_KEY } from '@/lib/demo-video';
import { getFileMetadata } from '@/lib/storage';

const DEMO_PROJECT_NAME = 'Sample Workflow (Demo — Richmond Hill TIS)';

export async function ensureSampleWorkflow(organizationId: string) {
  const municipality = await prisma.municipality.findFirst({ where: { name: 'Richmond Hill' } });
  if (!municipality) throw new Error('Run npm run db:seed first');

  await ensureDemoVideoInStorage();
  let demoFileSize = BigInt(1024 * 1024 * 5);
  try {
    const meta = await getFileMetadata(DEMO_VIDEO_KEY);
    demoFileSize = BigInt(meta.size);
  } catch {
    // keep default size if metadata unavailable
  }

  const engineer = await prisma.user.findFirst({
    where: { organizationId, role: 'ENGINEER' },
  });
  const analyst = await prisma.user.findFirst({
    where: { organizationId, role: 'ANALYST' },
  });

  let project = await prisma.project.findFirst({
    where: { organizationId, name: DEMO_PROJECT_NAME },
    include: { intersections: true, videos: true },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        name: DEMO_PROJECT_NAME,
        clientName: 'Demo Developer Ltd.',
        siteAddress: '100 King St, Richmond Hill, ON L4C 1A1',
        municipalityId: municipality.id,
        organizationId,
        region: 'York',
        developmentType: 'MIXED_USE',
        reportType: 'TRAFFIC_IMPACT_STUDY',
        residentialUnits: 220,
        commercialGfa: 1500,
        assignedEngineerId: engineer?.id,
        assignedAnalystId: analyst?.id,
        reviewStatus: 'PENDING',
      },
      include: { intersections: true, videos: true },
    });
  }

  let intersection = project.intersections[0];
  if (!intersection) {
    intersection = await prisma.intersection.create({
      data: {
        projectId: project.id,
        name: 'King St & Yonge St (Demo)',
        intersectionType: 'SIGNALIZED',
      },
    });
  }

  const countDate = new Date();
  countDate.setHours(0, 0, 0, 0);
  const recordingStart = new Date(countDate);
  recordingStart.setHours(7, 0, 0, 0);
  const recordingEnd = new Date(countDate);
  recordingEnd.setHours(9, 0, 0, 0);

  let video = project.videos[0];
  if (!video) {
    video = await prisma.video.create({
      data: {
        projectId: project.id,
        intersectionId: intersection.id,
        originalKey: DEMO_VIDEO_KEY,
        filename: 'sample-king-yonge-am-peak.mp4',
        mimeType: 'video/mp4',
        fileSize: demoFileSize,
        durationSeconds: 7200,
        cameraDirection: 'Northbound approach',
        recordingStart,
        recordingEnd,
        countDate,
        weather: 'Clear',
        roadCondition: 'Dry',
        schoolZoneNearby: true,
        constructionNearby: false,
        status: 'UPLOADED',
      },
    });
  } else {
    await prisma.video.update({
      where: { id: video.id },
      data: { originalKey: DEMO_VIDEO_KEY, fileSize: demoFileSize },
    });
  }

  await prisma.qaFlag.deleteMany({ where: { videoId: video.id } });
  await prisma.video.update({
    where: { id: video.id },
    data: {
      status: 'UPLOADED',
      engineerApproved: false,
      reviewStatus: 'PENDING',
      aiConfidence: null,
      approvedAt: null,
      approvedById: null,
    },
  });

  await processVideoInline(video.id);

  for (const flag of SAMPLE_QA_FLAGS) {
    await prisma.qaFlag.create({
      data: {
        videoId: video.id,
        flagType: flag.flagType,
        startTime: flag.startTime,
        endTime: flag.endTime,
        reason: flag.reason,
        action: flag.action,
        confidence: 0.72,
        resolved: false,
      },
    });
  }

  await prisma.video.update({
    where: { id: video.id },
    data: { reviewStatus: 'IN_REVIEW', aiConfidence: 0.91 },
  });

  return {
    projectId: project.id,
    videoId: video.id,
    reviewUrl: `/review/${video.id}`,
    projectUrl: `/projects/${project.id}`,
  };
}
