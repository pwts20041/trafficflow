import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { BenchmarkClient } from './benchmark-client';

export default async function BenchmarkPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><BenchmarkClient /></AppShell>;
}
