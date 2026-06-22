import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireNonViewer } from '@/lib/api-auth';
import { logAudit } from '@/lib/auth';
import {
  assertProjectAccess,
  assertIntersectionAccess,
  assertIntersectionInProject,
  handleApiError,
} from '@/lib/tenant';

export async function POST(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const body = await req.json();
    await assertProjectAccess(body.projectId, session);

    const intersection = await prisma.intersection.create({
      data: {
        projectId: body.projectId,
        name: body.name,
        intersectionType: body.intersectionType || 'FOUR_LEG',
        latitude: body.latitude,
        longitude: body.longitude,
        configuration: body.configuration,
        entryZones: body.entryZones,
        exitZones: body.exitZones,
        laneConfig: body.laneConfig,
      },
    });
    await logAudit('CREATE', 'Intersection', intersection.id, session.id, body.projectId);
    return NextResponse.json(intersection);
  } catch (err) {
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    throw err;
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const body = await req.json();
    const existing = await assertIntersectionAccess(body.id, session);

    const intersection = await prisma.intersection.update({
      where: { id: body.id },
      data: {
        name: body.name,
        intersectionType: body.intersectionType,
        entryZones: body.entryZones,
        exitZones: body.exitZones,
        configuration: body.configuration,
        laneConfig: body.laneConfig,
        latitude: body.latitude,
        longitude: body.longitude,
      },
    });
    await logAudit('UPDATE', 'Intersection', intersection.id, session.id, existing.projectId, {
      entryZones: !!body.entryZones,
      exitZones: !!body.exitZones,
    });
    return NextResponse.json(intersection);
  } catch (err) {
    const handled = handleApiError(err);
    if (handled) return NextResponse.json({ error: handled.message }, { status: handled.status });
    throw err;
  }
}
