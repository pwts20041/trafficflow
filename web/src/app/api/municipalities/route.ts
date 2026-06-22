import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export async function GET() {
  const session = await requireSession();
  const municipalities = await prisma.municipality.findMany({
    orderBy: [{ region: 'asc' }, { name: 'asc' }],
  });
  return NextResponse.json(municipalities);
}
