import { requirePageSession } from '@/lib/auth';
import { canUpload } from '@/lib/permissions';
import { AppShell } from '@/components/layout/sidebar';
import { FieldCaptureClient } from './field-capture-client';

export default async function FieldCapturePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  const session = await requirePageSession();
  if (!canUpload(session.role)) redirect('/dashboard');

  const { projectId } = await searchParams;

  return (
    <AppShell user={session}>
      <FieldCaptureClient defaultProjectId={projectId} />
    </AppShell>
  );
}
