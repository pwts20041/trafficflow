import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { UploadVideoForm } from './upload-form';

export default async function UploadVideoPage({ searchParams }: { searchParams: Promise<{ projectId?: string }> }) {
  const session = await requirePageSession();
  const { projectId } = await searchParams;
  return <AppShell user={session}><UploadVideoForm defaultProjectId={projectId} /></AppShell>;
}
