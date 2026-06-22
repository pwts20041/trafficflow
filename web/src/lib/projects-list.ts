import { prisma } from '@/lib/db';

export async function listOrganizationProjects(organizationId: string) {
  return prisma.project.findMany({
    where: { organizationId },
    include: {
      municipality: true,
      assignedEngineer: { select: { name: true } },
      assignedAnalyst: { select: { name: true } },
      _count: { select: { videos: true, intersections: true, reports: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
}
