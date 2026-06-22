import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { DashboardClient } from './dashboard-client';

export default async function DashboardPage() {
  const session = await requirePageSession();

  return (
    <AppShell user={session}>
      <DashboardClient userRole={session.role} />
    </AppShell>
  );
}
