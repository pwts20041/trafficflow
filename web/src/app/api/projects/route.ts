import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, logAudit } from '@/lib/auth';
import { requireNonViewer, apiErrorResponse } from '@/lib/api-auth';
import { listOrganizationProjects } from '@/lib/projects-list';
import { assertOrgUser, handleApiError } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();
  const projects = await listOrganizationProjects(session.organizationId);
  return NextResponse.json(projects, {
    headers: { 'Cache-Control': 'no-store, must-revalidate' },
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const body = await req.json();
    if (body.assignedEngineerId) await assertOrgUser(body.assignedEngineerId, session);
    if (body.assignedAnalystId) await assertOrgUser(body.assignedAnalystId, session);
  const project = await prisma.project.create({
    data: {
      name: body.name,
      clientName: body.clientName,
      siteAddress: body.siteAddress,
      municipalityId: body.municipalityId,
      organizationId: session.organizationId,
      region: body.region,
      developmentType: body.developmentType,
      residentialUnits: body.residentialUnits,
      commercialGfa: body.commercialGfa,
      industrialGfa: body.industrialGfa,
      officeGfa: body.officeGfa,
      reportType: body.reportType,
      countDates: body.countDates?.map((d: string) => new Date(d)) || [],
      assignedEngineerId: body.assignedEngineerId,
      assignedAnalystId: body.assignedAnalystId,
      intersections: {
        create: {
          name: body.intersectionName || 'Main Study Intersection',
          intersectionType: 'FOUR_LEG',
        },
      },
    },
    include: { municipality: true, intersections: true },
  });
  await logAudit('CREATE', 'Project', project.id, session.id, project.id, { name: project.name });
  return NextResponse.json(project);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 });
  }
}
