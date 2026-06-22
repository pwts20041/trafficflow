import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/auth';
import { requireNonViewer, apiErrorResponse } from '@/lib/api-auth';
import { generateCommentResponseDraft, generateCommentResponseDocx } from '@/lib/exports/word-reports';
import { uploadFile } from '@/lib/storage';
import { v4 as uuid } from 'uuid';

export async function GET() {
  try {
    const session = await requireNonViewer();
    const comments = await prisma.municipalComment.findMany({
      where: { project: { organizationId: session.organizationId } },
      include: { project: { select: { name: true, municipality: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(comments);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to load comments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const { projectId, commentText, sourceDocument, generateResponse } = await req.json();

    const project = await prisma.project.findFirst({
      where: { id: projectId, organizationId: session.organizationId },
      include: { municipality: true },
    });
    if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    let draftResponse: string | undefined;
    let dataChecklist: string[] | undefined;
    let missingInfo: string[] | undefined;

    if (generateResponse) {
      const generated = generateCommentResponseDraft(commentText, project);
      draftResponse = generated.draftResponse;
      dataChecklist = generated.checklist;
      missingInfo = generated.missingInfo;
    }

    const comment = await prisma.municipalComment.create({
      data: {
        projectId,
        commentText,
        sourceDocument,
        draftResponse,
        dataChecklist: dataChecklist ?? [],
        missingInfo: missingInfo ?? [],
        status: draftResponse ? 'DRAFT_RESPONSE' : 'OPEN',
      },
    });

    await logAudit('CREATE', 'MunicipalComment', comment.id, session.id, projectId);
    return NextResponse.json(comment);
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to create comment' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireNonViewer();
    const { commentId, finalResponse, status, exportDocx } = await req.json();

    const comment = await prisma.municipalComment.findFirst({
      where: { id: commentId, project: { organizationId: session.organizationId } },
      include: { project: { include: { municipality: true } } },
    });
    if (!comment) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const updated = await prisma.municipalComment.update({
      where: { id: commentId },
      data: { finalResponse, status: status || 'RESPONDED' },
    });

    let exportFile: { id: string; storageKey: string; filename: string } | undefined;

    if (exportDocx) {
      const buffer = await generateCommentResponseDocx(
        comment.project,
        comment.commentText,
        finalResponse || comment.draftResponse || '',
        (comment.dataChecklist as string[]) || [],
        (comment.missingInfo as string[]) || []
      );
      const filename = `Comment_Response_${comment.project.name.replace(/\s+/g, '_')}.docx`;
      const key = `exports/${comment.projectId}/${uuid()}-${filename}`;
      await uploadFile(key, buffer, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      const exp = await prisma.export.create({
        data: {
          projectId: comment.projectId,
          userId: session.id,
          exportType: 'COMMENT_RESPONSE',
          format: 'WORD',
          storageKey: key,
          filename,
        },
      });
      exportFile = { id: exp.id, storageKey: key, filename };
    }

    await logAudit('UPDATE', 'MunicipalComment', commentId, session.id, comment.projectId);
    return NextResponse.json({ ...updated, exportFile });
  } catch (err) {
    const resp = apiErrorResponse(err);
    if (resp) return resp;
    return NextResponse.json({ error: 'Failed to update comment' }, { status: 500 });
  }
}
