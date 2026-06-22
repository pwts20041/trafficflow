'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ONTARIO_CAMERA_BEARINGS, ONTARIO_ROAD_CONDITIONS, ONTARIO_WEATHER_OPTIONS } from '@/lib/canada-municipal';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from '@/lib/video-ingest';
import { Camera, MapPin, Upload } from 'lucide-react';

export function FieldCaptureClient({ defaultProjectId }: { defaultProjectId?: string }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Array<{ id: string; name: string; intersections: Array<{ id: string; name: string }> }>>([]);
  const [projectId, setProjectId] = useState(defaultProjectId || '');
  const [intersectionId, setIntersectionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);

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
      const id = defaultProjectId || data[0]?.id || '';
      if (id) setProjectId(id);
    });
  }, [defaultProjectId, loadProjects]);

  const selectedProject = projects.find((p) => p.id === projectId);

  useEffect(() => {
    setIntersectionId(selectedProject?.intersections[0]?.id || '');
  }, [selectedProject]);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!intersectionId) return;
    setLoading(true);
    setError('');
    setStatus('Uploading...');

    try {
      const form = new FormData(e.currentTarget);
      form.set('projectId', projectId);
      form.set('intersectionId', intersectionId);
      form.set('sourceType', 'MOBILE');
      if (gps) {
        form.set('gpsLat', String(gps.lat));
        form.set('gpsLng', String(gps.lng));
      }

      const res = await fetch('/api/videos', { method: 'POST', body: form });
      const video = await res.json();
      if (!res.ok || !video.id) throw new Error(video.error || 'Upload failed');

      setStatus('Upload complete — configure zones on the project page, then run AI counting.');
      router.push(`/projects/${projectId}?uploaded=${video.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLoading(false);
    }
  }

  const now = new Date();
  const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Camera className="h-6 w-6 text-primary-800" />
          Field capture
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Record or pick video from your phone, tag OTM metadata, and upload to the study.
        </p>
      </div>

      {gps && (
        <p className="text-xs text-slate-500 flex items-center gap-1">
          <MapPin className="h-3 w-3" />
          GPS {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upload count video</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Project</Label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} required className="mt-1">
                <option value="">Select project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </div>

            <div>
              <Label>Intersection</Label>
              {selectedProject?.intersections.length ? (
                <Select name="intersectionId" value={intersectionId} onChange={(e) => setIntersectionId(e.target.value)} required className="mt-1">
                  {selectedProject.intersections.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </Select>
              ) : (
                <p className="text-sm text-amber-800 mt-1">
                  No intersections — <Link href={`/projects/${projectId}`} className="underline">add one on the project</Link>
                </p>
              )}
            </div>

            <div>
              <Label>Setup attestation photo</Label>
              <Input
                name="setupPhoto"
                type="file"
                accept="image/*"
                capture="environment"
                required
                className="mt-1"
              />
              <p className="text-xs text-slate-500 mt-1">
                Required — photograph the mounted phone/camera showing the intersection before you leave site.
              </p>
            </div>

            <div>
              <Label>Video from camera</Label>
              <Input
                name="file"
                type="file"
                accept="video/*"
                capture="environment"
                required
                className="mt-1"
              />
              <p className="text-xs text-slate-500 mt-1">Use rear camera; mount phone securely before peak hour.</p>
            </div>

            <div>
              <Label>Study period</Label>
              <Select name="studyPeriodType" defaultValue="AM_PEAK" className="mt-1">
                {(Object.keys(STUDY_PERIOD_LABELS) as StudyPeriodType[]).map((k) => (
                  <option key={k} value={k}>{STUDY_PERIOD_LABELS[k]}</option>
                ))}
              </Select>
            </div>

            <div>
              <Label>Camera bearing</Label>
              <Select name="cameraDirection" required defaultValue="" className="mt-1">
                <option value="" disabled>Select bearing</option>
                {ONTARIO_CAMERA_BEARINGS.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Recording start</Label>
                <Input name="recordingStart" type="datetime-local" defaultValue={now.toISOString().slice(0, 16)} required className="mt-1" />
              </div>
              <div>
                <Label>Recording end</Label>
                <Input name="recordingEnd" type="datetime-local" defaultValue={twoHoursLater.toISOString().slice(0, 16)} required className="mt-1" />
              </div>
            </div>

            <div>
              <Label>Count date</Label>
              <Input name="countDate" type="date" defaultValue={now.toISOString().slice(0, 10)} required className="mt-1" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Weather</Label>
                <Select name="weather" defaultValue="Clear" className="mt-1">
                  {ONTARIO_WEATHER_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                </Select>
              </div>
              <div>
                <Label>Road condition</Label>
                <Select name="roadCondition" defaultValue="Dry" className="mt-1">
                  {ONTARIO_ROAD_CONDITIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </Select>
              </div>
            </div>

            <input type="hidden" name="durationSeconds" value="7200" />

            {error && <p className="text-sm text-red-600">{error}</p>}
            {status && loading && <p className="text-sm text-primary-800">{status}</p>}

            <Button type="submit" disabled={loading || !intersectionId} className="w-full">
              <Upload className="h-4 w-4 mr-2" />
              {loading ? status || 'Uploading...' : 'Upload video'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <p className="text-xs text-slate-400 text-center">
        Scheduled live feed coming later — for now, record the peak window and upload when done.
      </p>
    </div>
  );
}
