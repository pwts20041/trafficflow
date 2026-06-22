'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CONSULTANT_WORKFLOW, type ReadinessCheck, type SubmissionReadiness } from '@/lib/canada-municipal';
import { CheckCircle2, AlertTriangle, XCircle, Circle } from 'lucide-react';

const LEVEL_LABELS: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  submission_ready: { label: 'Ready for Municipal Submission', variant: 'success' },
  draft_ok: { label: 'Draft Deliverables OK', variant: 'info' },
  in_progress: { label: 'Study In Progress', variant: 'warning' },
  blocked: { label: 'Action Required', variant: 'danger' },
};

function StatusIcon({ status }: { status: ReadinessCheck['status'] }) {
  if (status === 'pass') return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
  if (status === 'warn') return <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />;
  if (status === 'fail') return <XCircle className="h-4 w-4 text-red-600 shrink-0" />;
  return <Circle className="h-4 w-4 text-slate-300 shrink-0" />;
}

export function SubmissionReadinessCard({ projectId }: { projectId: string }) {
  const [data, setData] = useState<(SubmissionReadiness & { projectId: string }) | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    fetch(`/api/projects/${projectId}/readiness`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, [projectId]);

  async function downloadSubmissionPackage() {
    setExporting(true);
    setExportError('');
    try {
      const res = await fetch('/api/exports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, exportType: 'APPENDIX_PACKAGE' }),
      });
      const exp = await res.json();
      if (!res.ok) throw new Error(exp.error || 'Export failed');
      window.location.href = `/api/exports/${exp.id}/download`;
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  }

  if (!data) return <Card><CardContent className="py-6 text-slate-500">Could not load municipal readiness.</CardContent></Card>;

  const levelInfo = LEVEL_LABELS[data.level] ?? LEVEL_LABELS.in_progress;
  const failed = data.checks.filter((c) => c.status === 'fail' && c.required);
  const warnings = data.checks.filter((c) => c.status === 'warn');

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Municipal Submission Readiness</CardTitle>
            <Badge variant={levelInfo.variant}>{levelInfo.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-3xl font-bold text-primary-900">{data.score}%</div>
            <p className="text-sm text-slate-600 flex-1 min-w-[200px]">{data.summary}</p>
          </div>

          <div className="hidden lg:flex flex-wrap gap-1 text-xs">
            {CONSULTANT_WORKFLOW.map((step, i) => (
              <span key={step.id} className="flex items-center gap-1">
                <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">{step.label}</span>
                {i < CONSULTANT_WORKFLOW.length - 1 && <span className="text-slate-300">→</span>}
              </span>
            ))}
          </div>

          {(failed.length > 0 || warnings.length > 0) && (
            <div className="space-y-2">
              {failed.slice(0, 3).map((c) => (
                <div key={c.id} className="flex gap-2 text-sm text-red-800 bg-red-50 rounded-lg px-3 py-2">
                  <StatusIcon status={c.status} />
                  <span><strong>{c.label}:</strong> {c.detail}</span>
                </div>
              ))}
              {warnings.slice(0, 2).map((c) => (
                <div key={c.id} className="flex gap-2 text-sm text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
                  <StatusIcon status={c.status} />
                  <span><strong>{c.label}:</strong> {c.detail}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!data.canExportForSubmission && data.canExportDraft && (
              <Link href="/exports"><Button size="sm" variant="secondary">Export Draft Package</Button></Link>
            )}
            {data.canExportForSubmission && (
              <>
                <Button size="sm" onClick={downloadSubmissionPackage} disabled={exporting}>
                  {exporting ? 'Building package...' : 'Download submission package (ZIP)'}
                </Button>
                <Link href="/exports"><Button size="sm" variant="secondary">Export library</Button></Link>
              </>
            )}
            {exportError && <p className="text-xs text-red-600 w-full">{exportError}</p>}
            <Link href={`/review?tab=approval`}><Button size="sm" variant="secondary">Engineer Approval</Button></Link>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Municipal ToR Checklist</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {data.municipalChecklist.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                {item.met ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                )}
                <span className={item.met ? 'text-slate-700' : 'text-slate-500'}>{item.item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
