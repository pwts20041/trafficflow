'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import {
  WORKFLOW_STEPS,
  VIDEO_STATUS_LABELS,
  REVIEW_STATUS_LABELS,
  getVideoWorkflowStep,
  getVideoStepIndex,
  getVideoNextActions,
  filterActionsForRole,
  type VideoWorkflowInput,
} from '@/lib/workflow';
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  video: VideoWorkflowInput & { id: string; filename?: string; approvedAt?: string | null };
  userRole: string;
  canApprove: boolean;
  canReview: boolean;
  canUpload: boolean;
  onProcess?: () => void;
  compact?: boolean;
};

export function VideoWorkflowBanner({
  video,
  userRole,
  canApprove,
  canReview,
  canUpload,
  onProcess,
  compact = false,
}: Props) {
  const currentStep = getVideoWorkflowStep(video);
  const currentIndex = getVideoStepIndex(currentStep);
  const actions = filterActionsForRole(
    getVideoNextActions(video, userRole, canApprove, canReview, canUpload),
    userRole,
    canApprove
  );
  const primaryAction = actions[0];

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={video.engineerApproved ? 'success' : video.status === 'PROCESSED' ? 'warning' : 'default'}>
          {VIDEO_STATUS_LABELS[video.status] ?? video.status}
        </Badge>
        <Badge variant={video.engineerApproved ? 'success' : 'warning'}>
          {video.engineerApproved ? 'Engineer Approved' : (REVIEW_STATUS_LABELS[video.reviewStatus] ?? video.reviewStatus)}
        </Badge>
        {primaryAction?.href && (
          <Link href={primaryAction.href} className="text-primary-800 hover:underline text-xs font-medium">
            {primaryAction.label} →
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-900">Workflow Progress</p>
            <p className="text-xs text-slate-500">
              Scope → Field Counts → AI TMC → QA → P.Eng. → Deliverables → Study Report → Municipal Submission
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{VIDEO_STATUS_LABELS[video.status] ?? video.status}</Badge>
            <Badge variant={video.engineerApproved ? 'success' : 'warning'}>
              {video.engineerApproved ? 'Engineer Signed Off' : (REVIEW_STATUS_LABELS[video.reviewStatus] ?? video.reviewStatus)}
            </Badge>
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="hidden md:flex items-center gap-1 mb-4 overflow-x-auto pb-1">
          {WORKFLOW_STEPS.map((step, i) => {
            const done = i < currentIndex || (step.id === 'peng' && video.engineerApproved);
            const active = i === currentIndex && !video.engineerApproved;
            const Icon = done ? CheckCircle2 : Circle;
            return (
              <div key={step.id} className="flex items-center shrink-0">
                <div
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                    done && 'bg-emerald-50 text-emerald-800',
                    active && 'bg-primary-100 text-primary-900 ring-1 ring-primary-300',
                    !done && !active && 'bg-slate-100 text-slate-500'
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5', done && 'text-emerald-600', active && 'text-primary-700')} />
                  {step.label}
                </div>
                {i < WORKFLOW_STEPS.length - 1 && <ArrowRight className="h-3.5 w-3.5 mx-1 text-slate-300 shrink-0" />}
              </div>
            );
          })}
        </div>

        {video.engineerApproved && video.approvedAt && (
          <p className="mb-3 text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">
            Counts engineer-approved and locked. You can export municipal deliverables.
          </p>
        )}

        {video.status === 'PROCESSED' && !video.engineerApproved && !canApprove && canReview && (
          <p className="mb-3 text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
            QA review complete? An <strong>Engineer</strong> (P.Eng.) must approve counts before municipal submission.
          </p>
        )}

        {primaryAction && (
          <div className="flex flex-wrap items-center gap-3">
            {primaryAction.action === 'process' && onProcess ? (
              <Button onClick={onProcess}>{primaryAction.label}</Button>
            ) : primaryAction.href ? (
              <Link href={primaryAction.href}>
                <Button variant={primaryAction.variant === 'warning' ? 'secondary' : 'primary'}>
                  {primaryAction.label}
                </Button>
              </Link>
            ) : null}
            <p className="text-sm text-slate-600">{primaryAction.description}</p>
          </div>
        )}

        {video.status === 'PROCESSING' && (
          <p className="text-sm text-slate-600">AI processing in progress — counts will appear when complete.</p>
        )}
      </div>
    </div>
  );
}
