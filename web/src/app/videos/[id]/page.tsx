import { redirect, notFound } from 'next/navigation';
import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { VideoDetailClient } from './video-detail-client';

export default async function VideoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePageSession();

  const { id } = await params;
  return (
    <AppShell user={session}>
      <VideoDetailClient videoId={id} userRole={session.role} />
    </AppShell>
  );
}
