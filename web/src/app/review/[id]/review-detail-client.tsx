'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Badge, Input, Label, Select } from '@/components/ui/card';
import { VideoWorkflowBanner } from '@/components/workflow/video-workflow-banner';
import { IntervalCorrectionTable, type MovementCountRow } from '@/components/review/interval-correction-table';
import { FlagSegmentVideoPlayer, type ActiveFlagSegment } from '@/components/review/flag-segment-video-player';
import { QA_FLAG_LABELS, formatFlagTimestamp } from '@/lib/qa-flags';
import { MOVEMENT_LABELS } from '@/lib/utils';
import { CheckCircle2, PlayCircle } from 'lucide-react';

const SAMPLE_STEPS = [
  { step: 1, title: 'Watch flagged segments', body: 'Play the count video at each flagged time and check what happened on camera.' },
  { step: 2, title: 'Fix counts only if needed', body: 'Compare video to the TMC grid — click a number to change it.' },
  { step: 3, title: 'Mark flags resolved', body: 'When the segment looks correct, mark the flag resolved.' },
  { step: 4, title: 'P.Eng. sign-off', body: 'Engineer approves when QA is complete.' },
];

type Interval = {
  id: string;
  startTime: string;
  endTime: string;
  confidence: number | null;
  movementCounts: MovementCountRow[];
};

function intervalLabel(interval: Interval) {
  const fmt = (d: string) => new Date(d).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${fmt(interval.startTime)} – ${fmt(interval.endTime)}`;
}

export function ReviewDetailClient({ videoId, userRole }: { videoId: string; userRole: string }) {
  const router = useRouter();
  const [video, setVideo] = useState<{
    id: string;
    filename: string;
    status: string;
    reviewStatus: string;
    aiConfidence: number | null;
    engineerApproved: boolean;
    approvedAt: string | null;
    recordingStart: string;
    hasMediaFile?: boolean;
    mediaStartOffsetSeconds?: number;
    qaFlags: Array<{ id: string; flagType: string; reason: string; action: string | null; startTime: number | null; endTime: number | null; resolved: boolean }>;
    countIntervals: Interval[];
  } | null>(null);
  const [correction, setCorrection] = useState<(MovementCountRow & { reason: string }) | null>(null);
  const [message, setMessage] = useState('');
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [selectedIntervalId, setSelectedIntervalId] = useState<string>('');
  const [loadingSample, setLoadingSample] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [activeFlag, setActiveFlag] = useState<ActiveFlagSegment | null>(null);

  const canApprove = ['OWNER', 'ADMIN', 'ENGINEER'].includes(userRole);
  const canReview = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER'].includes(userRole);
  const canUpload = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST'].includes(userRole);

  function refresh() {
    fetch(`/api/videos/${videoId}`).then((r) => r.json()).then(setVideo);
  }

  useEffect(() => { refresh(); }, [videoId]);

  const flaggedIntervalIds = useMemo(() => {
    if (!video) return new Set<string>();
    const ids = new Set<string>();
    for (const flag of video.qaFlags.filter((f) => !f.resolved)) {
      if (flag.startTime == null) continue;
      for (const interval of video.countIntervals) {
        const start = new Date(interval.startTime).getTime();
        const end = new Date(interval.endTime).getTime();
        const flagMs = new Date(video.recordingStart).getTime() + flag.startTime * 1000;
        if (flagMs >= start && flagMs < end) ids.add(interval.id);
      }
    }
    return ids;
  }, [video]);

  const priorityIntervals = useMemo(() => {
    if (!video) return [];
    return video.countIntervals.filter(
      (i) => flaggedIntervalIds.has(i.id) || (i.confidence != null && i.confidence < 0.88)
    );
  }, [video, flaggedIntervalIds]);

  useEffect(() => {
    if (!video || selectedIntervalId) return;
    const first = priorityIntervals[0]?.id ?? video.countIntervals[0]?.id ?? '';
    if (first) setSelectedIntervalId(first);
  }, [video, priorityIntervals, selectedIntervalId]);

  const selectedInterval = video?.countIntervals.find((i) => i.id === selectedIntervalId);

  async function submitCorrection() {
    if (!correction || !correction.reason.trim()) {
      setMessage('Please provide a reason for the correction (required for audit trail).');
      return;
    }
    setMessage('');
    const res = await fetch(`/api/videos/${videoId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ movementCountId: correction.id, newCount: correction.finalCount, reason: correction.reason }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMessage(data.error || 'Correction failed');
      return;
    }
    setCorrection(null);
    refresh();
  }

  async function resolveFlag(flagId: string) {
    setMessage('');
    const res = await fetch(`/api/videos/${videoId}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flagId, resolved: true }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMessage(data.error || 'Could not resolve flag');
      return;
    }
    refresh();
  }

  async function approve() {
    setMessage('');
    const res = await fetch(`/api/videos/${videoId}/review`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMessage(data.error || 'Approval failed — engineer role required');
      return;
    }
    setConfirmApprove(false);
    refresh();
  }

  async function loadSampleWorkflow() {
    setLoadingSample(true);
    try {
      const res = await fetch('/api/demo/sample-workflow', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      router.push(data.reviewUrl);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to load sample');
    } finally {
      setLoadingSample(false);
    }
  }

  function watchFlagSegment(flag: {
    id: string;
    flagType: string;
    startTime: number | null;
    endTime: number | null;
  }) {
    if (flag.startTime == null) return;
    const info = QA_FLAG_LABELS[flag.flagType] ?? { title: flag.flagType };
    setActiveFlag({
      id: flag.id,
      title: info.title,
      startTime: flag.startTime,
      endTime: flag.endTime,
    });
    jumpToFlagInterval(flag.startTime);
    requestAnimationFrame(() => {
      document.getElementById('verify-video')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function jumpToFlagInterval(startTime: number | null) {
    if (!video || startTime == null) return;
    const flagMs = new Date(video.recordingStart).getTime() + startTime * 1000;
    const match = video.countIntervals.find((interval) => {
      const start = new Date(interval.startTime).getTime();
      const end = new Date(interval.endTime).getTime();
      return flagMs >= start && flagMs < end;
    });
    if (match) {
      setSelectedIntervalId(match.id);
      setCorrection(null);
      requestAnimationFrame(() => {
        document.getElementById('adjust-counts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  if (!video) return <div>Loading...</div>;

  const unresolvedFlags = video.qaFlags.filter((f) => !f.resolved);
  const locked = video.engineerApproved;
  const isSample = video.filename.includes('sample-king-yonge');
  const needsReview = priorityIntervals.length > 0;
  const intervalOptions = showAdvanced ? video.countIntervals : (priorityIntervals.length ? priorityIntervals : video.countIntervals.slice(0, 1));

  return (
    <div className="space-y-6">
      <div className="text-sm text-slate-500">
        <Link href="/review" className="hover:underline">QA Review</Link>
        {' · '}
        <Link href={`/videos/${videoId}`} className="hover:underline">{video.filename}</Link>
      </div>

      <div className="flex justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Technician QA: {video.filename}</h1>
          {video.aiConfidence != null && (
            <p className="text-slate-500">Overall AI confidence: {Math.round(video.aiConfidence * 100)}%</p>
          )}
        </div>
        {canApprove && !locked && !confirmApprove && (
          <Button onClick={() => setConfirmApprove(true)}>P.Eng. Approve & Lock</Button>
        )}
      </div>

      <VideoWorkflowBanner video={video} userRole={userRole} canApprove={canApprove} canReview={canReview} canUpload={canUpload} compact />

      {message && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{message}</div>
      )}

      <Card className="border-blue-200 bg-blue-50/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-blue-700" />
            QA steps
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_STEPS.map((s) => (
              <li key={s.step} className="text-sm bg-white rounded-lg border border-blue-100 p-3">
                <span className="font-semibold text-blue-900">{s.step}. {s.title}</span>
                <p className="text-slate-600 mt-1 text-xs">{s.body}</p>
              </li>
            ))}
          </ol>
          {process.env.NEXT_PUBLIC_ENABLE_DEMO_FEATURES === 'true' && !isSample && canReview && (
            <Button size="sm" variant="secondary" onClick={loadSampleWorkflow} disabled={loadingSample}>
              {loadingSample ? 'Creating demo...' : 'Load sample with flagged segments'}
            </Button>
          )}
        </CardContent>
      </Card>

      {confirmApprove && (
        <Card className="border-primary-200">
          <CardHeader><CardTitle>Confirm P.Eng. Approval</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-600">Professional sign-off for municipal study use.</p>
            {unresolvedFlags.length > 0 && (
              <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">
                {unresolvedFlags.length} flagged segment(s) still open.
              </p>
            )}
            <div className="flex gap-2">
              <Button onClick={approve}>Confirm Approval</Button>
              <Button variant="secondary" onClick={() => setConfirmApprove(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {locked && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Counts are P.Eng. approved and locked.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Flagged segments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {video.qaFlags.length === 0 ? (
            <div className="flex items-start gap-3 rounded-lg bg-emerald-50 border border-emerald-200 p-4">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-emerald-900">No flags — counts look clean</p>
                <p className="text-xs text-emerald-800 mt-1">You usually do not need manual corrections. Send to engineer for sign-off.</p>
              </div>
            </div>
          ) : (
            video.qaFlags.map((f) => {
              const info = QA_FLAG_LABELS[f.flagType] ?? { title: f.flagType, explanation: '' };
              return (
                <div
                  key={f.id}
                  className={`rounded-lg border p-4 ${f.resolved ? 'border-slate-200 bg-slate-50/80' : activeFlag?.id === f.id ? 'border-primary-300 bg-primary-50/30 ring-1 ring-primary-200' : 'border-amber-200 bg-amber-50'}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={f.resolved ? 'success' : 'warning'}>{info.title}</Badge>
                        {f.resolved && <Badge variant="success">Done</Badge>}
                      </div>
                      <p className="mt-2 text-sm text-slate-800">{f.reason}</p>
                      {f.startTime != null && (
                        <p className="text-xs text-slate-500 mt-1">
                          {formatFlagTimestamp(f.startTime, video.recordingStart)}
                          {f.endTime != null && ` – ${formatFlagTimestamp(f.endTime, video.recordingStart)}`}
                        </p>
                      )}
                    </div>
                    {!f.resolved && canReview && !locked && (
                      <div className="flex flex-col gap-2 shrink-0">
                        {f.startTime != null && (
                          <Button size="sm" onClick={() => watchFlagSegment(f)}>
                            Watch segment
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => jumpToFlagInterval(f.startTime)}>
                          View counts
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => resolveFlag(f.id)}>Mark resolved</Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card id="verify-video">
        <CardHeader>
          <CardTitle>Verify on video</CardTitle>
          <p className="text-sm text-slate-500 mt-1 font-normal">
            Watch the source count footage at flagged times, then compare to the TMC counts below.
          </p>
        </CardHeader>
        <CardContent>
          <FlagSegmentVideoPlayer
            videoId={videoId}
            recordingStart={video.recordingStart}
            activeFlag={activeFlag}
            mediaAvailable={video.hasMediaFile === true}
            mediaStartOffsetSeconds={video.mediaStartOffsetSeconds ?? 0}
          />
        </CardContent>
      </Card>

      <Card id="adjust-counts">
        <CardHeader>
          <CardTitle>Adjust counts</CardTitle>
          <p className="text-sm text-slate-500 mt-1 font-normal">
            {needsReview
              ? `${priorityIntervals.length} period(s) linked to flags — pick one, click a number to edit.`
              : 'Optional — only change counts if field notes differ from AI.'}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {locked ? (
            <p className="text-sm text-slate-500">Locked after P.Eng. approval.</p>
          ) : (
            <>
              {video.countIntervals.length > 1 && (
                <div className="max-w-md">
                  <Label className="text-xs text-slate-500">15-minute period</Label>
                  <Select
                    value={selectedIntervalId}
                    onChange={(e) => {
                      setSelectedIntervalId(e.target.value);
                      setCorrection(null);
                    }}
                    className="mt-1"
                  >
                    {intervalOptions.map((interval) => (
                      <option key={interval.id} value={interval.id}>
                        {intervalLabel(interval)}
                        {flaggedIntervalIds.has(interval.id) ? ' · needs review' : ''}
                      </option>
                    ))}
                  </Select>
                  {!showAdvanced && video.countIntervals.length > intervalOptions.length && (
                    <button
                      type="button"
                      className="text-xs text-primary-800 hover:underline mt-2 block"
                      onClick={() => setShowAdvanced(true)}
                    >
                      Show all {video.countIntervals.length} intervals
                    </button>
                  )}
                </div>
              )}

              {selectedInterval ? (
                <IntervalCorrectionTable
                  intervalLabel={intervalLabel(selectedInterval)}
                  movementCounts={selectedInterval.movementCounts}
                  flagged={flaggedIntervalIds.has(selectedInterval.id)}
                  editingId={correction?.id}
                  readOnly={!canReview}
                  onEdit={(row) => setCorrection({ ...row, reason: '' })}
                />
              ) : (
                <p className="text-sm text-slate-500">No count data yet.</p>
              )}

              {correction && (
                <div className="rounded-lg border border-primary-200 bg-primary-50/40 p-4 space-y-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Edit {MOVEMENT_LABELS[correction.movement] ?? correction.movement}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      AI count: {correction.aiCount} — change only if your field review differs.
                    </p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <Label>Corrected count</Label>
                      <Input
                        type="number"
                        min={0}
                        value={correction.finalCount}
                        onChange={(e) => setCorrection({ ...correction, finalCount: parseInt(e.target.value) || 0 })}
                      />
                    </div>
                    <div>
                      <Label>Reason (audit trail)</Label>
                      <Input
                        value={correction.reason}
                        onChange={(e) => setCorrection({ ...correction, reason: e.target.value })}
                        placeholder="Truck blocked view — matched manual count"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={submitCorrection}>Save correction</Button>
                    <Button variant="secondary" onClick={() => setCorrection(null)}>Cancel</Button>
                  </div>
                </div>
              )}

              {!needsReview && !correction && (
                <p className="text-xs text-slate-500 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Most users skip edits and proceed to engineer approval.
                </p>
              )}

              <Link href={`/videos/${videoId}`} className="text-xs text-primary-800 hover:underline inline-block">
                Full TMC table on video page →
              </Link>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
