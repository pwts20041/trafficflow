import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { ProjectsClient } from './projects-client';
import { listOrganizationProjects } from '@/lib/projects-list';
import { serializeForJson } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const session = await requirePageSession();

  const projects = await listOrganizationProjects(session.organizationId);

  return (
    <AppShell user={session}>
      <ProjectsClient
        userRole={session.role}
        initialProjects={serializeForJson(projects)}
      />
    </AppShell>
  );
}
