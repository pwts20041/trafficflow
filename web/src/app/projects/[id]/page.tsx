import { redirect, notFound } from 'next/navigation';
import { requirePageSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { AppShell } from '@/components/layout/sidebar';
import { ProjectDetailClient } from './project-detail-client';

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePageSession();

  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: { id, organizationId: session.organizationId },
    include: {
      municipality: true,
      assignedEngineer: { select: { id: true, name: true } },
      assignedAnalyst: { select: { id: true, name: true } },
      intersections: true,
      videos: { include: { intersection: true }, orderBy: { createdAt: 'desc' } },
      reports: true,
      municipalComments: true,
      exports: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
  });
  if (!project) notFound();

  return (
    <AppShell user={session}>
      <ProjectDetailClient
        userRole={session.role}
        project={JSON.parse(JSON.stringify(project, (_, v) => typeof v === 'bigint' ? v.toString() : v))}
      />
    </AppShell>
  );
}
