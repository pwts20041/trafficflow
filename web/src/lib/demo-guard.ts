import { isDemoEnabled } from '@/lib/env';
import { NextResponse } from 'next/server';

export function demoDisabledResponse() {
  return NextResponse.json({ error: 'Demo features are disabled in production' }, { status: 404 });
}

export function assertDemoEnabled() {
  if (!isDemoEnabled()) {
    throw new Error('DEMO_DISABLED');
  }
}
