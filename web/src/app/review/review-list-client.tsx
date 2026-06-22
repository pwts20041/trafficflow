'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { CheckSquare, Stamp, Video, Package } from 'lucide-react';
import { REVIEW_STATUS_LABELS, VIDEO_STATUS_LABELS } from '@/lib/workflow';
import { ROLE_LABELS } from '@/lib/utils';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from '@/lib/video-ingest';

type QueueVideo = {
  id: string;
  filename: string;
  status: string;
  reviewStatus: string;
  engineerApproved: boolean;
  aiConfidence: number | null;
  uploadBatchId: string | null;
  vendorName: string | null;
  studyPeriodType: string | null;
  project: { name: string };
  intersection: { name: string };
  qaFlags: unknown[];
};

function SampleWorkflowButton() {
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO_FEATURES !== 'true') return null;
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/demo/sample-workflow', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(data.reviewUrl);
    } catch {
      toast('Could not load sample workflow. Ensure database is running.', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button size="sm" variant="secondary" onClick={load} disabled={loading}>
      {loading ? 'Loading...' : 'Try sample workflow (with flagged segments)'}
    </Button>
  );
}

function VideoQueueCard({ v, tab }: { v: QueueVideo; tab: 'qa' | 'approval' }) {
  return (
    <Link href={`/review/${v.id}`}>
      <Card className="hover:border-primary-300 cursor-pointer">
        <CardContent className="py-4 flex justify-between gap-4">
          <div className="min-w-0">
            <p className="font-medium">{v.intersection.name}</p>
            <p className="text-sm text-slate-500 truncate">{v.project.name} · {v.filename}</p>
            {v.studyPeriodType && (
              <p className="text-xs text-slate-400 mt-0.5">
                {STUDY_PERIOD_LABELS[v.studyPeriodType as StudyPeriodType] ?? v.studyPeriodType}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 items-center">
            <Badge>{VIDEO_STATUS_LABELS[v.status] ?? v.status}</Badge>
            <Badge variant={v.engineerApproved ? 'success' : 'warning'}>
              {v.engineerApproved ? 'Approved' : (REVIEW_STATUS_LABELS[v.reviewStatus] ?? v.reviewStatus)}
            </Badge>
            {v.aiConfidence != null && <Badge variant="info">{Math.round(v.aiConfidence * 100)}%</Badge>}
            {(v.qaFlags as unknown[]).length > 0 && (
              <Badge variant="danger">{(v.qaFlags as unknown[]).length} flags</Badge>
            )}
            <span className="text-xs text-primary-700 font-medium hidden sm:inline">
              {tab === 'approval' ? 'Approve →' : 'Review →'}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function groupQueueByBatch(queue: QueueVideo[]) {
  const batches = new Map<string, QueueVideo[]>();
  const standalone: QueueVideo[] = [];

  for (const v of queue) {
    if (v.uploadBatchId) {
      const list = batches.get(v.uploadBatchId) || [];
      list.push(v);
      batches.set(v.uploadBatchId, list);
    } else {
      standalone.push(v);
    }
  }

  const batchGroups = [...batches.entries()]
    .filter(([, videos]) => videos.length > 1)
    .map(([batchId, videos]) => ({
      batchId,
      vendorName: videos.find((v) => v.vendorName)?.vendorName ?? null,
      videos,
    }));

  const singleBatchItems = [...batches.values()].flat().filter((v) => {
    const group = batches.get(v.uploadBatchId!);
    return group && group.length === 1;
  });

  return { batchGroups, standalone: [...standalone, ...singleBatchItems] };
}

export function ReviewListClient({ userRole }: { userRole: string }) {
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') === 'approval' ? 'approval' : 'qa';
  const canApprove = ['OWNER', 'ADMIN', 'ENGINEER'].includes(userRole);
  const canReview = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER'].includes(userRole);

  const [reviewQueue, setReviewQueue] = useState<QueueVideo[]>([]);
  const [approvalQueue, setApprovalQueue] = useState<QueueVideo[]>([]);

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => {
        setReviewQueue(d.reviewQueue ?? []);
        setApprovalQueue(d.engineerApprovalQueue ?? []);
      });
  }, []);

  const queue = tab === 'approval' ? approvalQueue : reviewQueue;
  const { batchGroups, standalone } = useMemo(() => groupQueueByBatch(queue), [queue]);

  const subtitle = tab === 'approval'
    ? 'Processed videos awaiting professional sign-off before municipal export.'
    : 'Review QA flags, correct movement counts, then route to an engineer for approval.';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {tab === 'approval' ? 'Engineer Approval Queue' : 'QA Review Console'}
        </h1>
        <p className="text-slate-500">{subtitle}</p>
        <p className="text-xs text-slate-400 mt-1">Signed in as {ROLE_LABELS[userRole] ?? userRole}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/review">
          <Button variant={tab === 'qa' ? 'primary' : 'secondary'} size="sm">
            <CheckSquare className="mr-2 h-4 w-4" />
            QA Corrections ({reviewQueue.length})
          </Button>
        </Link>
        {canApprove && (
          <Link href="/review?tab=approval">
            <Button variant={tab === 'approval' ? 'primary' : 'secondary'} size="sm">
              <Stamp className="mr-2 h-4 w-4" />
              Engineer Approval ({approvalQueue.length})
            </Button>
          </Link>
        )}
      </div>

      {!canApprove && tab === 'qa' && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <strong>Flagged segments</strong> are video time windows where AI confidence was low (occlusion, congestion, etc.).
          Review each flag, correct counts if needed, then mark resolved. An engineer signs off when QA is complete.
        </div>
      )}

      {canReview && (
        <SampleWorkflowButton />
      )}

      <div className="grid gap-3">
        {batchGroups.map((batch) => (
          <div key={batch.batchId} className="space-y-2">
            <div className="flex items-center gap-2 px-1 text-sm text-slate-600">
              <Package className="h-4 w-4 shrink-0" />
              <span className="font-medium">
                {batch.vendorName ? `${batch.vendorName} batch` : 'Vendor batch'}
              </span>
              <span className="text-slate-400">·</span>
              <span>{batch.videos.length} file(s)</span>
            </div>
            {batch.videos.map((v) => (
              <VideoQueueCard key={v.id} v={v} tab={tab} />
            ))}
          </div>
        ))}

        {standalone.map((v) => (
          <VideoQueueCard key={v.id} v={v} tab={tab} />
        ))}

        {queue.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center">
              <Video className="mx-auto h-10 w-10 text-slate-300 mb-3" />
              <p className="text-slate-500">
                {tab === 'approval' ? 'No videos awaiting engineer approval' : 'Review queue empty'}
              </p>
              <Link href="/videos" className="text-sm text-primary-800 hover:underline mt-2 inline-block">
                Browse videos
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
