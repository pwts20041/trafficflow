/** Workflow labels aligned with Ontario consultant + municipal practice. */

export const VIDEO_STATUS_LABELS: Record<string, string> = {
  UPLOADING: 'Uploading',
  UPLOADED: 'Ready to Process',
  PROCESSING: 'AI Processing',
  PROCESSED: 'TMC Counts Ready',
  FAILED: 'Processing Failed',
};

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending Technician QA',
  IN_REVIEW: 'Under QA Review',
  APPROVED: 'P.Eng. Verified',
  REJECTED: 'Returned for Correction',
  LOCKED: 'Locked for Submission',
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft — Internal',
  IN_REVIEW: 'Awaiting P.Eng. Review',
  APPROVED: 'P.Eng. Approved',
  LOCKED: 'Locked — Municipal File',
};

export type WorkflowStepId =
  | 'scope'
  | 'field'
  | 'processing'
  | 'qa'
  | 'peng'
  | 'deliverables'
  | 'report';

export const WORKFLOW_STEPS: { id: WorkflowStepId; label: string; description: string }[] = [
  { id: 'scope', label: 'Scope & ToR', description: 'Municipality, study type, intersection list' },
  { id: 'field', label: 'Field Upload', description: 'Video + OTM metadata (weather, bearing, times)' },
  { id: 'processing', label: 'AI TMC', description: '15-minute turning movement counts' },
  { id: 'qa', label: 'Technician QA', description: 'Flags, corrections, audit trail' },
  { id: 'peng', label: 'P.Eng. Sign-off', description: 'Professional verification of counts' },
  { id: 'deliverables', label: 'Deliverables', description: 'TMC Excel, PDF summary, diagrams' },
  { id: 'report', label: 'Study Report', description: 'TIS/TIA draft and municipal response' },
];

export type VideoWorkflowInput = {
  status: string;
  reviewStatus: string;
  engineerApproved: boolean;
};

export function getVideoWorkflowStep(video: VideoWorkflowInput): WorkflowStepId {
  if (video.status === 'UPLOADING' || video.status === 'UPLOADED') return 'field';
  if (video.status === 'PROCESSING' || video.status === 'FAILED') return 'processing';
  if (!video.engineerApproved) return 'qa';
  return 'deliverables';
}

export function getVideoStepIndex(step: WorkflowStepId): number {
  return WORKFLOW_STEPS.findIndex((s) => s.id === step);
}

export type NextAction = {
  label: string;
  href?: string;
  action?: 'process' | 'approve' | 'review';
  variant: 'primary' | 'secondary' | 'success' | 'warning';
  description: string;
  forRoles?: ('analyst' | 'engineer' | 'all')[];
};

export function getVideoNextActions(
  video: VideoWorkflowInput & { id: string },
  _role: string,
  canApproveRole: boolean,
  canReviewRole: boolean,
  canUploadRole: boolean
): NextAction[] {
  const actions: NextAction[] = [];

  if (video.status === 'UPLOADED' && canUploadRole) {
    actions.push({
      label: 'Run AI Counting',
      action: 'process',
      variant: 'primary',
      description: 'Generate 15-minute TMC per OTM Book 12 practice',
      forRoles: ['all'],
    });
  }

  if (video.status === 'FAILED') {
    actions.push({
      label: 'Re-process Video',
      action: 'process',
      variant: 'warning',
      description: 'Processing failed — retry or check video quality',
      forRoles: ['all'],
    });
  }

  if (video.status === 'PROCESSED' && !video.engineerApproved && canReviewRole) {
    actions.push({
      label: 'Technician QA Review',
      href: `/review/${video.id}`,
      variant: 'primary',
      description: 'Resolve QA flags and document count corrections',
      forRoles: ['analyst', 'engineer'],
    });
  }

  if (video.status === 'PROCESSED' && !video.engineerApproved && canApproveRole) {
    actions.push({
      label: 'P.Eng. Verify Counts',
      href: `/review/${video.id}`,
      action: 'approve',
      variant: 'primary',
      description: 'Professional sign-off for municipal study use',
      forRoles: ['engineer'],
    });
  }

  if (video.status === 'PROCESSED' && video.engineerApproved) {
    actions.push({
      label: 'Municipal Deliverables',
      href: '/exports',
      variant: 'success',
      description: 'Export TMC Excel (UTDF), count summary PDF, movement diagram',
      forRoles: ['all'],
    });
  }

  return actions;
}

export function filterActionsForRole(actions: NextAction[], role: string, canApproveRole: boolean): NextAction[] {
  const persona = canApproveRole ? 'engineer' : 'analyst';
  return actions.filter((a) => !a.forRoles || a.forRoles.includes('all') || a.forRoles.includes(persona));
}
