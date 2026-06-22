import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { ReviewDetailClient } from './review-detail-client';

export default async function ReviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePageSession();

  const { id } = await params;
  return <AppShell user={session}><ReviewDetailClient videoId={id} userRole={session.role} /></AppShell>;
}
