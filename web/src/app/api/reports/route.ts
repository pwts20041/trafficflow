import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canApprove, canReview, logAudit } from '@/lib/auth';
import { requireNonViewer } from '@/lib/api-auth';
import { generateReportSections } from '@/lib/exports/word-reports';
import type { ReportStatus } from '@prisma/client';

export async function GET() {
  const session = await requireSession();
  const reports = await prisma.report.findMany({
    where: { project: { organizationId: session.organizationId } },
    include: {
      project: { select: { name: true } },
      user: { select: { name: true } },
      sections: { orderBy: { orderIndex: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(reports);
}

export async function POST(req: NextRequest) {
  const session = await requireSession();
  if (!canReview(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { projectId } = await req.json();

  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId: session.organizationId },
    include: { municipality: true },
  });
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const report = await prisma.report.create({
    data: {
      projectId,
      userId: session.id,
      title: `${project.name} - Traffic Study Draft`,
      reportType: project.reportType,
      status: 'DRAFT',
    },
  });

  const sections = generateReportSections(project);
  for (const s of sections) {
    await prisma.reportSection.create({
      data: { reportId: report.id, ...s },
    });
  }

  await logAudit('CREATE', 'Report', report.id, session.id, projectId);
  const full = await prisma.report.findUnique({
    where: { id: report.id },
    include: { sections: { orderBy: { orderIndex: 'asc' } }, project: { include: { municipality: true } } },
  });
  return NextResponse.json(full);
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const { reportId, status, sections } = await req.json();

    const existing = await prisma.report.findFirst({
      where: { id: reportId, project: { organizationId: session.organizationId } },
      include: { sections: { select: { id: true } } },
    });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (status === 'IN_REVIEW' && !canReview(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if ((status === 'APPROVED' || status === 'LOCKED') && !canApprove(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (sections) {
      const allowedIds = new Set(existing.sections.map((s) => s.id));
      for (const s of sections) {
        if (!allowedIds.has(s.id)) {
          return NextResponse.json({ error: 'Invalid report section' }, { status: 403 });
        }
        await prisma.reportSection.update({
          where: { id: s.id },
          data: { content: s.content },
        });
      }
    }

    const updateData: { status?: ReportStatus } = {};
    if (status) updateData.status = status as ReportStatus;

    const report = await prisma.report.update({
      where: { id: reportId },
      data: updateData,
      include: { sections: { orderBy: { orderIndex: 'asc' } } },
    });

    await logAudit('UPDATE', 'Report', reportId, session.id, report.projectId, { status: status ?? 'sections' });
    return NextResponse.json(report);
  } catch (err) {
    if (err instanceof Error && err.message === 'Forbidden') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    throw err;
  }
}
