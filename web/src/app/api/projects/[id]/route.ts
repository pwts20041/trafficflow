import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, logAudit, canManageOrg } from '@/lib/auth';
import { requireNonViewer } from '@/lib/api-auth';
import { serializeForJson } from '@/lib/utils';
import { deleteProjectRecord } from '@/lib/delete-resources';
import { assertOrgUser, handleApiError } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const PROJECT_PATCH_FIELDS = [
  'name',
  'clientName',
  'siteAddress',
  'region',
  'developmentType',
  'reportType',
  'residentialUnits',
  'commercialGfa',
  'officeGfa',
  'industrialGfa',
  'countDates',
  'assignedEngineerId',
  'assignedAnalystId',
  'status',
] as const;

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const project = await prisma.project.findFirst({
    where: { id, organizationId: session.organizationId },
    include: {
      municipality: true,
      assignedEngineer: { select: { id: true, name: true, email: true } },
      assignedAnalyst: { select: { id: true, name: true, email: true } },
      intersections: { include: { _count: { select: { videos: true } } } },
      videos: { orderBy: { createdAt: 'desc' }, take: 10 },
      reports: { orderBy: { createdAt: 'desc' } },
      municipalComments: { orderBy: { createdAt: 'desc' } },
      exports: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(serializeForJson(project));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireNonViewer();
    const { id } = await params;
    const body = await req.json();

    const existing = await prisma.project.findFirst({
      where: { id, organizationId: session.organizationId },
    });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const data: Record<string, unknown> = {};
    for (const key of PROJECT_PATCH_FIELDS) {
      if (body[key] !== undefined) data[key] = body[key];
    }
    if (Array.isArray(body.countDates)) {
      data.countDates = body.countDates.map((d: string) => new Date(d));
    }
    if (body.assignedEngineerId) await assertOrgUser(body.assignedEngineerId, session);
    if (body.assignedAnalystId) await assertOrgUser(body.assignedAnalystId, session);
    if (body.assignedEngineerId === null) data.assignedEngineerId = null;
    if (body.assignedAnalystId === null) data.assignedAnalystId = null;

    const project = await prisma.project.update({
      where: { id },
      data,
      include: { municipality: true, assignedEngineer: { select: { id: true, name: true } }, assignedAnalyst: { select: { id: true, name: true } } },
    });
    await logAudit('UPDATE', 'Project', id, session.id, id, data as Record<string, string | number | boolean | null>);
    return NextResponse.json(project);
  } catch (err) {
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    throw err;
  }
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!canManageOrg(session.role)) {
    return NextResponse.json({ error: 'Forbidden — admin or owner role required' }, { status: 403 });
  }

  const { id } = await params;
  const project = await deleteProjectRecord(id, session.organizationId);
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await logAudit('DELETE', 'Project', id, session.id, id, {
    name: project.name,
    videoCount: project.videos.length,
  });
  return NextResponse.json({ ok: true });
}
