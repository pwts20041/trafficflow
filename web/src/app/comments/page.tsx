import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { CommentsClient } from './comments-client';

export default async function CommentsPage({ searchParams }: { searchParams: Promise<{ projectId?: string }> }) {
  const session = await requirePageSession();
  const { projectId } = await searchParams;
  return <AppShell user={session}><CommentsClient defaultProjectId={projectId} /></AppShell>;
}
