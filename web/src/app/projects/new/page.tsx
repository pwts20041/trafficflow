import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { NewProjectForm } from './new-project-form';

export default async function NewProjectPage() {
  const session = await requirePageSession();
  return (
    <AppShell user={session}>
      <NewProjectForm />
    </AppShell>
  );
}
