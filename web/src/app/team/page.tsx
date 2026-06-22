import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { TeamClient } from './team-client';

export default async function TeamPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><TeamClient userRole={session.role} /></AppShell>;
}
