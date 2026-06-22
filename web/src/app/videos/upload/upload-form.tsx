'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ONTARIO_CAMERA_BEARINGS, ONTARIO_ROAD_CONDITIONS, ONTARIO_WEATHER_OPTIONS } from '@/lib/canada-municipal';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from '@/lib/video-ingest';
import { VendorBatchUploadPanel } from '@/components/video/vendor-batch-upload-panel';

export function UploadVideoForm({ defaultProjectId }: { defaultProjectId?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<'single' | 'vendor'>('vendor');
  const [projects, setProjects] = useState<Array<{ id: string; name: string; intersections: Array<{ id: string; name: string }> }>>([]);
  const [projectId, setProjectId] = useState(defaultProjectId || '');
  const [intersectionId, setIntersectionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [newIntersectionName, setNewIntersectionName] = useState('');
  const [addingIntersection, setAddingIntersection] = useState(false);

  const loadProjects = useCallback(async () => {
    const projs = await fetch('/api/projects').then((r) => r.json());
    const withIntersections = await Promise.all(
      projs.map(async (p: { id: string; name: string }) => {
        const detail = await fetch(`/api/projects/${p.id}`).then((r) => r.json());
        return { id: p.id, name: p.name, intersections: detail.intersections || [] };
      })
    );
    setProjects(withIntersections);
    return withIntersections;
  }, []);

  useEffect(() => {
    loadProjects().then((data) => {
      const initialProjectId = defaultProjectId || data[0]?.id || '';
      if (initialProjectId) setProjectId(initialProjectId);
    });
  }, [defaultProjectId, loadProjects]);

  const selectedProject = projects.find((p) => p.id === projectId);

  useEffect(() => {
    const first = selectedProject?.intersections[0]?.id || '';
    setIntersectionId(first);
  }, [selectedProject]);

  async function addIntersection() {
    if (!projectId || !newIntersectionName.trim()) return;
    setAddingIntersection(true);
    const res = await fetch('/api/intersections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        name: newIntersectionName.trim(),
        intersectionType: 'FOUR_LEG',
      }),
    });
    const intersection = await res.json();
    if (intersection.id) {
      await loadProjects();
      setIntersectionId(intersection.id);
      setNewIntersectionName('');
    }
    setAddingIntersection(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!intersectionId) return;
    setLoading(true);
    setError('');

    try {
      const form = new FormData(e.currentTarget);
      form.set('projectId', projectId);
      form.set('intersectionId', intersectionId);
      form.set('sourceType', 'UPLOAD');

      setStatus('Uploading video...');
      const res = await fetch('/api/videos', { method: 'POST', body: form });
      const video = await res.json();

      if (!res.ok || !video.id) {
        setError(video.error || 'Upload failed. Large videos may need the dev server restarted.');
        return;
      }

      setStatus('Upload complete. Configure intersection zones on the project page, then run AI counting.');
      router.push(`/projects/${projectId}?uploaded=${video.id}`);
      router.refresh();
    } catch {
      setError('Upload failed. Check your connection and try again.');
    } finally {
      setLoading(false);
      setStatus('');
    }
  }

  const now = new Date();
  const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const hasIntersections = (selectedProject?.intersections.length ?? 0) > 0;

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Upload Field Count Video</CardTitle>
        <p className="text-sm text-slate-500 mt-1">
          Single file or batch from a count vendor — peak clips, full-day, or multi-week packages
        </p>
        <div className="flex gap-2 mt-3">
          <Button type="button" size="sm" variant={mode === 'vendor' ? 'primary' : 'secondary'} onClick={() => setMode('vendor')}>
            Vendor batch
          </Button>
          <Button type="button" size="sm" variant={mode === 'single' ? 'primary' : 'secondary'} onClick={() => setMode('single')}>
            Single file
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Project</Label>
            <Select name="projectId" value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
              <option value="">Select project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>

          <div>
            <Label>Intersection</Label>
            {hasIntersections ? (
              <Select
                name="intersectionId"
                value={intersectionId}
                onChange={(e) => setIntersectionId(e.target.value)}
                required
              >
                {selectedProject!.intersections.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </Select>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                <p className="text-sm text-amber-800">
                  This project has no intersections yet. Add one below to upload video.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={newIntersectionName}
                    onChange={(e) => setNewIntersectionName(e.target.value)}
                    placeholder="e.g. Main St & King Ave"
                    required
                  />
                  <Button type="button" onClick={addIntersection} disabled={addingIntersection || !newIntersectionName.trim()}>
                    {addingIntersection ? 'Adding...' : 'Add'}
                  </Button>
                </div>
                {projectId && (
                  <Link href={`/projects/${projectId}`} className="text-xs text-primary-800 underline">
                    Or configure zones on project page
                  </Link>
                )}
              </div>
            )}
          </div>

          {hasIntersections && mode === 'vendor' && (
            <VendorBatchUploadPanel
              projectId={projectId}
              intersectionId={intersectionId}
              intersections={selectedProject!.intersections}
              disabled={loading}
            />
          )}

          {hasIntersections && mode === 'single' && (
            <>
              <div><Label>Video File (MP4, MOV, AVI)</Label><Input name="file" type="file" accept="video/*" required /></div>
              <div>
                <Label>Setup attestation photo (optional)</Label>
                <Input name="setupPhoto" type="file" accept="image/*" />
                <p className="text-xs text-slate-500 mt-1">Site photo of camera setup — improves integrity checks.</p>
              </div>
              <div>
                <Label>Study period</Label>
                <Select name="studyPeriodType" defaultValue="AM_PEAK">
                  {(Object.keys(STUDY_PERIOD_LABELS) as StudyPeriodType[]).map((k) => (
                    <option key={k} value={k}>{STUDY_PERIOD_LABELS[k]}</option>
                  ))}
                </Select>
                <p className="text-xs text-slate-500 mt-1">For full-day vendor files, set recording times to the peak window you need counted.</p>
              </div>
              <div>
                <Label>Camera Bearing / Approach</Label>
                <Select name="cameraDirection" required defaultValue="">
                  <option value="" disabled>Select bearing</option>
                  {ONTARIO_CAMERA_BEARINGS.map((b) => <option key={b} value={b}>{b}</option>)}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Recording Start</Label><Input name="recordingStart" type="datetime-local" defaultValue={now.toISOString().slice(0, 16)} required /></div>
                <div><Label>Recording End</Label><Input name="recordingEnd" type="datetime-local" defaultValue={twoHoursLater.toISOString().slice(0, 16)} required /></div>
              </div>
              <div><Label>Count Date</Label><Input name="countDate" type="date" defaultValue={now.toISOString().slice(0, 10)} required /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Weather (OTM field record)</Label>
                  <Select name="weather" required defaultValue="">
                    <option value="" disabled>Select</option>
                    {ONTARIO_WEATHER_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                  </Select>
                </div>
                <div>
                  <Label>Road Condition</Label>
                  <Select name="roadCondition" required defaultValue="">
                    <option value="" disabled>Select</option>
                    {ONTARIO_ROAD_CONDITIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Duration (seconds)</Label><Input name="durationSeconds" type="number" defaultValue="7200" /></div>
                <div>
                  <Label>Video seek offset (sec)</Label>
                  <Input name="mediaStartOffsetSeconds" type="number" min={0} defaultValue="0" title="For full-day files: seconds into file where recording start begins" />
                </div>
              </div>
              <div className="flex gap-4 items-end">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="schoolZoneNearby" value="true" /> School zone</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="constructionNearby" value="true" /> Construction</label>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {status && <p className="text-sm text-primary-800">{status}</p>}
              <Button type="submit" disabled={loading || !intersectionId}>
                {loading ? (status || 'Uploading…') : 'Upload video'}
              </Button>
              <p className="text-xs text-slate-500">After upload, draw zones on the intersection, then run AI counting from the video page.</p>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
