import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { AuditClient } from './audit-client';

export default async function AuditPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><AuditClient /></AppShell>;
}
