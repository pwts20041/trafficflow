import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { VideosClient } from './videos-client';

export default async function VideosPage() {
  const session = await requirePageSession();
  return <AppShell user={session}><VideosClient userRole={session.role} /></AppShell>;
}
