import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { MunicipalitiesClient } from './municipalities-client';

export default async function MunicipalitiesPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><MunicipalitiesClient /></AppShell>;
}
