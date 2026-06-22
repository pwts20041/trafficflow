'use client';

import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Label, Select } from '@/components/ui/card';

interface Point { x: number; y: number }
interface Zone { id: string; direction: string; points: Point[]; color: string }

export type ReferenceVideo = {
  id: string;
  filename: string;
  mediaStartOffsetSeconds?: number;
};

const DIRECTIONS = ['north', 'south', 'east', 'west'];
const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899'];
const MAX_CANVAS_WIDTH = 960;

function captureVideoFrame(videoEl: HTMLVideoElement, onReady: () => void) {
  if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    onReady();
    return;
  }
  videoEl.addEventListener('loadeddata', onReady, { once: true });
}

function seekVideoToTime(videoEl: HTMLVideoElement, seekTarget: number, onReady: () => void) {
  const maxTime = Number.isFinite(videoEl.duration) ? Math.max(0, videoEl.duration - 0.25) : seekTarget;
  const seekTime = Math.min(Math.max(0, seekTarget), maxTime);

  const finish = () => captureVideoFrame(videoEl, onReady);

  videoEl.addEventListener('seeked', finish, { once: true });
  if (Math.abs(videoEl.currentTime - seekTime) < 0.05) {
    videoEl.currentTime = seekTime === 0 ? 0.01 : seekTime;
  } else {
    videoEl.currentTime = seekTime;
  }
}

function parseStoredZones(raw: unknown[], width: number, height: number): Zone[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, i) => {
    const zone = item as { id?: string; direction?: string; points?: unknown[]; color?: string };
    const points = (zone.points || []).map((p) => {
      if (Array.isArray(p) && p.length >= 2) {
        const [nx, ny] = p as number[];
        const normalized = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1;
        return normalized ? { x: nx * width, y: ny * height } : { x: nx, y: ny };
      }
      const pt = p as { x: number; y: number };
      return { x: pt.x, y: pt.y };
    });
    return {
      id: zone.id || `zone_${i}`,
      direction: zone.direction || 'north',
      points,
      color: zone.color || COLORS[i % COLORS.length],
    };
  });
}

function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface ZoneEditorProps {
  intersectionId?: string;
  referenceVideos?: ReferenceVideo[];
  initialEntryZones?: unknown[];
  initialExitZones?: unknown[];
  onSave: (entryZones: unknown[], exitZones: unknown[]) => void;
}

export function ZoneEditor({
  intersectionId,
  referenceVideos = [],
  initialEntryZones = [],
  initialExitZones = [],
  onSave,
}: ZoneEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const zonesHydrated = useRef(false);
  const referenceVideosRef = useRef(referenceVideos);
  const frameOffsetRef = useRef(0);
  const seekGenerationRef = useRef(0);
  referenceVideosRef.current = referenceVideos;

  const [mode, setMode] = useState<'entry' | 'exit'>('entry');
  const [direction, setDirection] = useState('north');
  const [entryZones, setEntryZones] = useState<Zone[]>([]);
  const [exitZones, setExitZones] = useState<Zone[]>([]);
  const [currentPoints, setCurrentPoints] = useState<Point[]>([]);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameError, setFrameError] = useState(false);
  const [loadingFrame, setLoadingFrame] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  const storageKey = intersectionId ? `tf-zone-ref-${intersectionId}` : null;

  const [selectedVideoId, setSelectedVideoId] = useState(referenceVideos[0]?.id ?? '');
  const initialOffset = (referenceVideos[0]?.mediaStartOffsetSeconds ?? 0) + 2;
  const [frameOffsetSeconds, setFrameOffsetSeconds] = useState(initialOffset);
  const [videoDuration, setVideoDuration] = useState(0);

  frameOffsetRef.current = frameOffsetSeconds;

  const selectedVideoMeta = useMemo(
    () => referenceVideos.find((v) => v.id === selectedVideoId) ?? referenceVideos[0],
    [referenceVideos, selectedVideoId]
  );

  const zones = mode === 'entry' ? entryZones : exitZones;
  const setZones = mode === 'entry' ? setEntryZones : setExitZones;

  const resizeCanvasToVideo = useCallback((video: HTMLVideoElement) => {
    const canvas = canvasRef.current;
    if (!canvas || !video.videoWidth) return;
    const scale = Math.min(1, MAX_CANVAS_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
  }, []);

  const hydrateZonesFromStorage = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas?.width || zonesHydrated.current) return;
    setEntryZones(parseStoredZones(initialEntryZones, canvas.width, canvas.height));
    setExitZones(parseStoredZones(initialExitZones, canvas.width, canvas.height));
    zonesHydrated.current = true;
  }, [initialEntryZones, initialExitZones]);

  const applyFrame = useCallback((hydrate: boolean) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    resizeCanvasToVideo(videoEl);
    setVideoDuration(Number.isFinite(videoEl.duration) ? videoEl.duration : 0);
    setFrameLoaded(true);
    setLoadingFrame(false);
    setFrameError(false);
    if (hydrate) hydrateZonesFromStorage();
  }, [resizeCanvasToVideo, hydrateZonesFromStorage]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const video = videoRef.current;
    if (video && frameLoaded && video.videoWidth > 0) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    } else if (!referenceVideos.length) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(50, 50, canvas.width - 100, canvas.height - 100);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText('Upload a count video for this intersection first', 160, 30);
    } else if (frameError) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText('Could not load video frame — check storage or pick another file', 120, 30);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText(loadingFrame ? 'Loading camera frame...' : 'Select a reference video', 260, 30);
    }

    [...entryZones, ...exitZones].forEach((zone) => {
      if (zone.points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(zone.points[0].x, zone.points[0].y);
      zone.points.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = zone.color + '40';
      ctx.fill();
      ctx.strokeStyle = zone.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = zone.color;
      ctx.font = '12px sans-serif';
      ctx.fillText(`${zone.direction} (${zone.id.split('_')[0]})`, zone.points[0].x + 5, zone.points[0].y + 15);
    });

    if (currentPoints.length > 0) {
      ctx.beginPath();
      ctx.moveTo(currentPoints[0].x, currentPoints[0].y);
      currentPoints.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      currentPoints.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });
    }
  }, [entryZones, exitZones, currentPoints, frameLoaded, frameError, loadingFrame, referenceVideos.length]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    if (!storageKey || !referenceVideos.length) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && referenceVideos.some((v) => v.id === saved)) {
        setSelectedVideoId(saved);
      }
    } catch {
      /* ignore */
    }
  }, [storageKey, referenceVideos]);

  useEffect(() => {
    if (!storageKey || !selectedVideoId) return;
    try {
      localStorage.setItem(storageKey, selectedVideoId);
    } catch {
      /* ignore */
    }
  }, [storageKey, selectedVideoId]);

  useEffect(() => {
    if (referenceVideos.length && !selectedVideoId) {
      setSelectedVideoId(referenceVideos[0].id);
    }
  }, [referenceVideos, selectedVideoId]);

  useEffect(() => {
    zonesHydrated.current = false;
    setEntryZones([]);
    setExitZones([]);
    setCurrentPoints([]);
    setMediaReady(false);
    setFrameLoaded(false);
    setFrameError(false);

    if (!selectedVideoId) return;
    const meta = referenceVideosRef.current.find((v) => v.id === selectedVideoId);
    setFrameOffsetSeconds((meta?.mediaStartOffsetSeconds ?? 0) + 2);
  }, [selectedVideoId]);

  // Load video file once per selected clip
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !selectedVideoId) return;

    setLoadingFrame(true);
    setFrameError(false);
    setMediaReady(false);
    setFrameLoaded(false);

    const mediaUrl = `/api/videos/${selectedVideoId}/media`;
    let cancelled = false;

    const el = videoEl;
    const loadedRef = { done: false };

    function onError() {
      if (cancelled) return;
      setFrameError(true);
      setLoadingFrame(false);
      setMediaReady(false);
    }

    function onLoadedMetadata() {
      if (cancelled) return;
      loadedRef.done = true;
      setMediaReady(true);
      setVideoDuration(Number.isFinite(el.duration) ? el.duration : 0);
    }

    const loadTimeout = window.setTimeout(() => {
      if (cancelled || loadedRef.done) return;
      setFrameError(true);
      setLoadingFrame(false);
    }, 20000);

    videoEl.addEventListener('error', onError);
    videoEl.addEventListener('loadedmetadata', onLoadedMetadata);
    videoEl.pause();
    videoEl.removeAttribute('crossorigin');
    videoEl.preload = 'auto';
    videoEl.src = mediaUrl;
    videoEl.load();

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimeout);
      videoEl.removeEventListener('error', onError);
      videoEl.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [selectedVideoId]);

  // Seek to frame time without reloading the whole file
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !selectedVideoId || !mediaReady) return;

    const generation = ++seekGenerationRef.current;
    setLoadingFrame(true);
    setFrameLoaded(false);

    const seekTarget = Math.max(0, frameOffsetRef.current);
    let cancelled = false;

    const seekTimeout = window.setTimeout(() => {
      if (cancelled || generation !== seekGenerationRef.current) return;
      setFrameError(true);
      setLoadingFrame(false);
    }, 15000);

    seekVideoToTime(videoEl, seekTarget, () => {
      if (cancelled || generation !== seekGenerationRef.current) return;
      window.clearTimeout(seekTimeout);
      applyFrame(!zonesHydrated.current);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(seekTimeout);
    };
  }, [selectedVideoId, mediaReady, frameOffsetSeconds, applyFrame]);

  function seekToFrame(seconds: number) {
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration)) {
      setFrameOffsetSeconds(Math.min(Math.max(0, seconds), video.duration - 0.1));
      return;
    }
    setFrameOffsetSeconds(seconds);
  }

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!frameLoaded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    setCurrentPoints((prev) => [...prev, { x, y }]);
  }

  function finishZone() {
    if (currentPoints.length < 3) return;
    const color = COLORS[zones.length % COLORS.length];
    const newZone: Zone = {
      id: `${mode}_${direction}_${Date.now()}`,
      direction,
      points: currentPoints,
      color,
    };
    setZones([...zones, newZone]);
    setCurrentPoints([]);
  }

  function normalizeZones(zonesToSave: Zone[]) {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    return zonesToSave.map((z) => ({
      id: z.id,
      direction: z.direction,
      movement: 'through',
      points: z.points.map((p) => [p.x / canvas.width, p.y / canvas.height]),
    }));
  }

  const countRelativeSeconds = selectedVideoMeta
    ? Math.max(0, frameOffsetSeconds - (selectedVideoMeta.mediaStartOffsetSeconds ?? 0))
    : frameOffsetSeconds;

  return (
    <div className="space-y-4">
      {referenceVideos.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Reference count video</Label>
            <Select
              value={selectedVideoId}
              onChange={(e) => setSelectedVideoId(e.target.value)}
              className="mt-1"
            >
              {referenceVideos.map((v) => (
                <option key={v.id} value={v.id}>{v.filename}</option>
              ))}
            </Select>
            <p className="text-xs text-slate-500 mt-1">
              Draw zones on the camera frame from field video — standard count-vendor practice.
            </p>
          </div>
          <div>
            <Label>
              Frame time {selectedVideoMeta?.mediaStartOffsetSeconds ? `(count clock ${formatClock(countRelativeSeconds)})` : ''}
            </Label>
            <input
              type="range"
              min={0}
              max={Math.max(videoDuration - 0.1, 1)}
              step={0.5}
              value={Math.min(frameOffsetSeconds, Math.max(videoDuration - 0.1, 0))}
              onChange={(e) => seekToFrame(parseFloat(e.target.value))}
              disabled={!mediaReady && loadingFrame}
              className="mt-2 w-full"
            />
            <p className="text-xs text-slate-500 mt-1">
              Scrub to a clear frame showing all approaches, then draw entry and exit polygons.
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Upload at least one count video for this intersection before configuring detection zones.
        </p>
      )}

      <video ref={videoRef} className="hidden" playsInline muted preload="auto" />

      <div className="flex flex-wrap gap-2">
        <Button variant={mode === 'entry' ? 'primary' : 'secondary'} onClick={() => setMode('entry')}>Entry Zones</Button>
        <Button variant={mode === 'exit' ? 'primary' : 'secondary'} onClick={() => setMode('exit')}>Exit Zones</Button>
        <DirectionSelect direction={direction} onChange={setDirection} />
        <Button variant="secondary" onClick={finishZone} disabled={currentPoints.length < 3 || !frameLoaded}>Finish Zone</Button>
        <Button variant="secondary" onClick={() => setCurrentPoints([])}>Clear Current</Button>
        <Button
          onClick={() => onSave(normalizeZones(entryZones), normalizeZones(exitZones))}
          disabled={!frameLoaded}
        >
          Save Zones
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        width={800}
        height={600}
        className="w-full cursor-crosshair rounded-lg border border-slate-200 bg-slate-900"
        onClick={handleClick}
      />
      <p className="text-sm text-slate-500">
        Click to add polygon points (min 3). Draw entry zones for each approach direction, then exit zones.
        Mode: <strong>{mode}</strong> | Direction: <strong>{direction}</strong> | Points: {currentPoints.length}
        {frameLoaded && selectedVideoMeta && (
          <> | Frame: <strong>{formatClock(frameOffsetSeconds)}</strong></>
        )}
      </p>
    </div>
  );
}

function DirectionSelect({ direction, onChange }: { direction: string; onChange: (d: string) => void }) {
  return (
    <select
      value={direction}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
    >
      {DIRECTIONS.map((d) => (
        <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
      ))}
    </select>
  );
}
