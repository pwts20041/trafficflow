import { prisma } from '@/lib/db';
import { deleteFile } from '@/lib/storage';

type VideoKeys = { originalKey: string; reviewKey: string | null };

export async function deleteVideoStorage(video: VideoKeys) {
  const keys = [video.originalKey, video.reviewKey].filter(Boolean) as string[];
  for (const key of keys) {
    try {
      await deleteFile(key);
    } catch (err) {
      console.warn('Storage delete failed (continuing):', key, err);
    }
  }
}

export async function deleteVideoRecord(videoId: string, organizationId: string) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, project: { organizationId } },
    select: { id: true, originalKey: true, reviewKey: true, projectId: true, filename: true, engineerApproved: true },
  });
  if (!video) return null;

  await deleteVideoStorage(video);
  await prisma.video.delete({ where: { id: videoId } });
  return video;
}

export async function deleteProjectRecord(projectId: string, organizationId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    include: {
      videos: { select: { originalKey: true, reviewKey: true } },
      exports: { select: { storageKey: true } },
    },
  });
  if (!project) return null;

  for (const video of project.videos) {
    await deleteVideoStorage(video);
  }
  for (const exp of project.exports) {
    try {
      await deleteFile(exp.storageKey);
    } catch (err) {
      console.warn('Export storage delete failed:', exp.storageKey, err);
    }
  }

  await prisma.project.delete({ where: { id: projectId } });
  return project;
}
