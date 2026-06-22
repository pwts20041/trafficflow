import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';

export async function GET() {
  try {
    const session = await requireSession();
    return NextResponse.json({ user: session });
  } catch {
    return NextResponse.json({ user: null });
  }
}
