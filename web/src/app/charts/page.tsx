import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { ChartsClient } from './charts-client';

export default async function ChartsPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><ChartsClient /></AppShell>;
}
