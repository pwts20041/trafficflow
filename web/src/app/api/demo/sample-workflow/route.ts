import { NextResponse } from 'next/server';
import { requireSession, canReview } from '@/lib/auth';
import { ensureSampleWorkflow } from '@/lib/sample-workflow';
import { isDemoEnabled } from '@/lib/env';
import { demoDisabledResponse } from '@/lib/demo-guard';

export async function POST() {
  if (!isDemoEnabled()) return demoDisabledResponse();
  const session = await requireSession();
  if (!canReview(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const result = await ensureSampleWorkflow(session.organizationId);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create sample workflow';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
