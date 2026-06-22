import { Suspense } from 'react';
import { requirePageSession } from '@/lib/auth';
import { AppShell } from '@/components/layout/sidebar';
import { ReviewListClient } from './review-list-client';

export default async function ReviewPage() {
  const session = await requirePageSession();
  return (
    <AppShell user={session}>
      <Suspense fallback={<div className="text-slate-500">Loading review queue...</div>}>
        <ReviewListClient userRole={session.role} />
      </Suspense>
    </AppShell>
  );
}
