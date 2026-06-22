import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { ReportsClient } from './reports-client';

export default async function ReportsPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><ReportsClient userRole={session.role} /></AppShell>;
}
