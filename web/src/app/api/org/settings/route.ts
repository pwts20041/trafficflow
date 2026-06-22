import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { requireManageOrg, apiErrorResponse } from '@/lib/api-auth';
import { isAiModelPreset } from '@/lib/ai-model-presets';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export async function GET() {
  try {
    const session = await requireSession();
    const org = await prisma.organization.findUnique({
      where: { id: session.organizationId },
      select: { aiModelPreset: true },
    });

    let aiStatus: Record<string, unknown> | null = null;
    try {
      const headers: Record<string, string> = {};
      if (process.env.AI_SERVICE_API_KEY) {
        headers['X-API-Key'] = process.env.AI_SERVICE_API_KEY;
      }
      const res = await fetch(`${AI_SERVICE_URL}/health`, { headers, next: { revalidate: 30 } });
      if (res.ok) aiStatus = await res.json();
    } catch {
      aiStatus = null;
    }

    return NextResponse.json({
      aiModelPreset: org?.aiModelPreset ?? 'auto',
      aiStatus,
    });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireManageOrg();
    const body = await req.json();
    const preset = typeof body.aiModelPreset === 'string' ? body.aiModelPreset.trim().toLowerCase() : '';
    if (!isAiModelPreset(preset)) {
      return NextResponse.json({ error: 'Invalid counting quality setting' }, { status: 400 });
    }

    const org = await prisma.organization.update({
      where: { id: session.organizationId },
      data: { aiModelPreset: preset },
      select: { aiModelPreset: true },
    });

    return NextResponse.json({ aiModelPreset: org.aiModelPreset });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
