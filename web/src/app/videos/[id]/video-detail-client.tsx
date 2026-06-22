'use client';



import { useEffect, useState } from 'react';

import Link from 'next/link';

import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';

import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';

import { VideoWorkflowBanner } from '@/components/workflow/video-workflow-banner';

import { MOVEMENT_LABELS, TMC_ALL_MOVEMENTS, TMC_TABLE_HEADERS } from '@/lib/utils';

import { downloadStoredFile } from '@/lib/download-client';

import { Trash2 } from 'lucide-react';
import { SOURCE_TYPE_LABELS, parseSourceType } from '@/lib/video-source';
import { IntegrityWarningsPanel } from '@/components/video/integrity-warnings-panel';
import type { IntegrityWarning } from '@/lib/media-integrity';



export function VideoDetailClient({ videoId, userRole }: { videoId: string; userRole: string }) {

  const router = useRouter();

  const [video, setVideo] = useState<{

    id: string; filename: string; status: string; reviewStatus: string;

    aiConfidence: number | null; weather: string | null; engineerApproved: boolean;
    countsFromSimulation?: boolean;
    sourceType?: string | null;
    setupPhotoKey?: string | null;
    integrityWarnings?: IntegrityWarning[] | null;
    mediaCreatedAt?: string | null;

    approvedAt: string | null;

    project: { id: string; name: string; municipality: { name: string } };

    intersection: { name: string };

    countIntervals: Array<{

      id: string; startTime: string; endTime: string; confidence: number | null; isPeakHour: boolean;

      movementCounts: Array<{ id: string; movement: string; aiCount: number; finalCount: number; confidence: number | null }>;

    }>;

    qaFlags: Array<{ id: string; flagType: string; reason: string; action: string | null; resolved: boolean }>;

    processingJobs: Array<{
      status: string;
      progress: number;
      error: string | null;
      result?: {
        modelFallbackReason?: string | null;
        detectionModel?: string;
        modelPreset?: string;
      } | null;
    }>;

  } | null>(null);

  const [exporting, setExporting] = useState('');

  const [message, setMessage] = useState('');

  const [deleting, setDeleting] = useState(false);



  const canApprove = ['OWNER', 'ADMIN', 'ENGINEER'].includes(userRole);

  const canReview = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER'].includes(userRole);

  const canUpload = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST'].includes(userRole);

  const canExport = video?.status === 'PROCESSED';



  function refresh() {

    fetch(`/api/videos/${videoId}`)

      .then((r) => {

        if (!r.ok) throw new Error(`Failed to load video (${r.status})`);

        return r.json();

      })

      .then(setVideo)

      .catch((err) => console.error('Video refresh error:', err));

  }



  useEffect(() => {

    refresh();

    const interval = setInterval(refresh, 5000);

    return () => clearInterval(interval);

  }, [videoId]);



  async function processVideo() {

    setMessage('');

    const res = await fetch(`/api/videos/${videoId}`, { method: 'POST' });

    if (!res.ok) {

      const data = await res.json().catch(() => ({}));

      setMessage(data.error || 'Processing failed to start');

    }

    refresh();

  }



  async function deleteVideo() {

    if (!video) return;

    const msg = video.engineerApproved

      ? `"${video.filename}" is P.Eng. approved. Delete anyway? This cannot be undone.`

      : `Delete "${video.filename}" and all counts? This cannot be undone.`;

    if (!window.confirm(msg)) return;

    setDeleting(true);

    const res = await fetch(`/api/videos/${videoId}`, { method: 'DELETE' });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {

      setMessage(data.error || 'Delete failed');

      setDeleting(false);

      return;

    }

    router.push(`/projects/${video.project.id}`);

    router.refresh();

  }



  async function exportFile(type: string) {

    if (!canExport) return;

    setExporting(type);

    setMessage('');

    try {

      let res = await fetch('/api/exports', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ videoId, exportType: type }),

      });

      let data = await res.json();

      if (res.status === 422 && data.requiresDraftAcknowledgment) {

        const ok = window.confirm(

          `${data.error}\n\nExport as DRAFT for internal use only? (Not for municipal submission)`

        );

        if (!ok) return;

        res = await fetch('/api/exports', {

          method: 'POST',

          headers: { 'Content-Type': 'application/json' },

          body: JSON.stringify({ videoId, exportType: type, forceDraft: true }),

        });

        data = await res.json();

      }

      if (!res.ok) throw new Error(data.error || 'Export failed');

      await downloadStoredFile(data.id, data.filename, { byId: true });

    } catch (err) {

      setMessage(err instanceof Error ? err.message : 'Export failed');

    } finally {

      setExporting('');

    }

  }



  if (!video) return <div>Loading...</div>;



  return (

    <div className="space-y-6">

      <div className="text-sm text-slate-500">

        <Link href="/videos" className="hover:underline">Videos</Link>

        {' · '}

        <Link href={`/projects/${video.project.id}`} className="hover:underline">{video.project.name}</Link>

      </div>



      <div className="flex justify-between items-start flex-wrap gap-3">

        <div>

          <h1 className="text-2xl font-bold">{video.filename}</h1>

          <p className="text-slate-500">{video.project.name} · {video.intersection.name}</p>

          <p className="text-sm text-slate-400">{video.project.municipality.name} · {video.weather || 'Weather N/A'}</p>

        </div>

        <div className="flex gap-2 flex-wrap items-start">

          {video.aiConfidence != null && <Badge variant="info">AI: {Math.round(video.aiConfidence * 100)}%</Badge>}
          {video.countsFromSimulation && (
            <Badge variant="warning">Simulated counts — not for submission</Badge>
          )}
          {video.processingJobs?.[0]?.result?.modelFallbackReason && (
            <Badge variant="warning" title={video.processingJobs[0].result.modelFallbackReason}>
              Reduced model ({video.processingJobs[0].result.detectionModel || 'smaller'}) — GPU memory
            </Badge>
          )}
          {video.sourceType && (
            <Badge>{SOURCE_TYPE_LABELS[parseSourceType(video.sourceType)]}</Badge>
          )}

          {canUpload && (

            <Button size="sm" variant="danger" disabled={deleting} onClick={deleteVideo}>

              <Trash2 className="h-4 w-4 mr-1" />

              {deleting ? 'Deleting...' : 'Delete video'}

            </Button>

          )}

        </div>

      </div>



      <VideoWorkflowBanner

        video={video}

        userRole={userRole}

        canApprove={canApprove}

        canReview={canReview}

        canUpload={canUpload}

        onProcess={processVideo}

      />

      <IntegrityWarningsPanel
        warnings={video.integrityWarnings}
        setupPhotoUrl={video.setupPhotoKey ? `/api/videos/${videoId}/setup-photo` : null}
      />



      {message && (

        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{message}</div>

      )}



      <div className="flex flex-wrap gap-2">

        {canReview && video.status === 'PROCESSED' && !video.engineerApproved && (

          <Link href={`/review/${videoId}`}><Button>QA Review Console</Button></Link>

        )}

        {canApprove && video.status === 'PROCESSED' && !video.engineerApproved && (

          <Link href={`/review/${videoId}`}><Button variant="secondary">Engineer Approve</Button></Link>

        )}

        <Button

          variant="secondary"

          onClick={() => exportFile('TMC_EXCEL')}

          disabled={!!exporting || !canExport}

          title={!canExport ? 'Process video first' : video.engineerApproved ? undefined : 'Draft export — engineer approval recommended before submission'}

        >

          Export TMC Excel

        </Button>

        <Button variant="secondary" onClick={() => exportFile('COUNT_SUMMARY_PDF')} disabled={!!exporting || !canExport}>Export PDF Summary</Button>

        <Button variant="secondary" onClick={() => exportFile('QA_REPORT')} disabled={!!exporting || !canExport}>Export QA Report</Button>

        <Button variant="secondary" onClick={() => exportFile('MOVEMENT_DIAGRAM')} disabled={!!exporting || !canExport}>Export Diagram</Button>

      </div>



      {!video.engineerApproved && canExport && (

        <p className="text-xs text-amber-700">

          Exports are available as drafts. Obtain engineer approval before submitting to a municipality.

        </p>

      )}



      {video.processingJobs?.[0]?.status === 'RUNNING' && (

        <Card><CardContent className="py-4">Processing... {video.processingJobs[0].progress}%</CardContent></Card>

      )}



      {video.status === 'FAILED' && video.processingJobs?.[0]?.error && (

        <Card className="border-red-200">

          <CardContent className="py-4 text-sm text-red-800">

            Processing error: {video.processingJobs[0].error}

          </CardContent>

        </Card>

      )}



      {video.qaFlags.length > 0 && (

        <Card>

          <CardHeader><CardTitle>QA Flags</CardTitle></CardHeader>

          <CardContent className="space-y-2">

            {video.qaFlags.map((f) => (

              <div key={f.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3">

                <p className="font-medium text-amber-800">{f.flagType}</p>

                <p className="text-sm">{f.reason}</p>

                {f.action && <p className="text-xs text-amber-600">{f.action}</p>}

              </div>

            ))}

            {!video.engineerApproved && canReview && (

              <Link href={`/review/${videoId}`}><Button size="sm" variant="secondary">Resolve in QA Console</Button></Link>

            )}

          </CardContent>

        </Card>

      )}



      <Card>

        <CardHeader><CardTitle>15-Minute TMC Table</CardTitle></CardHeader>

        <CardContent className="overflow-x-auto">

          {video.countIntervals.length === 0 ? (

            <p className="text-slate-500">No counts yet. Process the video to generate TMC data.</p>

          ) : (

            <>

            <table className="w-full text-sm">

              <thead>

                <tr className="border-b bg-slate-50">

                  <th className="p-2 text-left sticky left-0 bg-slate-50">Interval</th>

                  {TMC_ALL_MOVEMENTS.map((m) => (

                    <th key={m} className="p-2 text-center text-xs whitespace-nowrap" title={MOVEMENT_LABELS[m]}>

                      {TMC_TABLE_HEADERS[m]}

                    </th>

                  ))}

                  <th className="p-2 text-center">Total</th>

                  <th className="p-2 text-center">Conf</th>

                </tr>

              </thead>

              <tbody>

                {video.countIntervals.map((interval) => {

                  const total = interval.movementCounts.reduce((s, c) => s + c.finalCount, 0);

                  return (

                    <tr key={interval.id} className="border-b hover:bg-slate-50">

                      <td className="p-2 whitespace-nowrap sticky left-0 bg-white">

                        {new Date(interval.startTime).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit' })}

                        {interval.isPeakHour && <Badge variant="info" className="ml-1">Peak</Badge>}

                      </td>

                      {TMC_ALL_MOVEMENTS.map((k) => {

                        const count = interval.movementCounts.filter((c) => c.movement === k).reduce((s, c) => s + c.finalCount, 0);

                        const isActive = ['PED_CROSSING', 'BIKE_CROSSING', 'U_TURN'].includes(k);

                        return (

                          <td key={k} className={`p-2 text-center ${isActive ? 'bg-blue-50/50' : ''}`}>

                            {count || '-'}

                          </td>

                        );

                      })}

                      <td className="p-2 text-center font-medium">{total}</td>

                      <td className="p-2 text-center">{interval.confidence ? `${Math.round(interval.confidence * 100)}%` : '-'}</td>

                    </tr>

                  );

                })}

              </tbody>

            </table>

            <p className="mt-3 text-xs text-slate-500">

              Ontario UTDF movement codes (NBL/NBT/NBR etc.). PED = Pedestrians · BIKE = Bicycles · UT = U-Turns.

            </p>

            </>

          )}

        </CardContent>

      </Card>

    </div>

  );

}

