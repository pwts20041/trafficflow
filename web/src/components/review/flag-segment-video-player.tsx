'use client';

import { useEffect, useRef, useState } from 'react';
import { formatFlagTimestamp } from '@/lib/qa-flags';
import { mediaSeekSeconds } from '@/lib/video-ingest';
import { AlertCircle, Film } from 'lucide-react';

export type ActiveFlagSegment = {
  id: string;
  title: string;
  startTime: number;
  endTime: number | null;
};

type Props = {
  videoId: string;
  recordingStart: string;
  activeFlag: ActiveFlagSegment | null;
  mediaAvailable: boolean;
  mediaStartOffsetSeconds?: number;
};

function formatVideoClock(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function UnavailableMessage() {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
      <div className="flex items-start gap-2 text-amber-900">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium">Source video not available</p>
          <p className="text-xs text-amber-800 mt-1">
            The count file is not in storage (common for demo samples). Upload a real count video to verify
            flagged segments on camera, or use <strong>View counts</strong> to review TMC data.
          </p>
        </div>
      </div>
    </div>
  );
}

export function FlagSegmentVideoPlayer({ videoId, recordingStart, activeFlag, mediaAvailable, mediaStartOffsetSeconds = 0 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [streamError, setStreamError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const mediaUrl = `/api/videos/${videoId}/media`;

  useEffect(() => {
    setStreamError(false);
    setCurrentTime(0);
  }, [videoId, mediaAvailable]);

  useEffect(() => {
    if (!activeFlag || !mediaAvailable || streamError) return;
    const el = videoRef.current;
    if (!el) return;

    const seekAndPlay = () => {
      const target = mediaSeekSeconds(mediaStartOffsetSeconds, activeFlag.startTime);
      const maxTime = Number.isFinite(el.duration) ? Math.max(0, el.duration - 0.1) : target;
      const seekTo = Math.min(target, maxTime);
      el.currentTime = seekTo;
      setCurrentTime(activeFlag.startTime);
      void el.play().catch(() => {});
    };

    if (el.readyState >= 1) seekAndPlay();
    else el.addEventListener('loadedmetadata', seekAndPlay, { once: true });

    return () => el.removeEventListener('loadedmetadata', seekAndPlay);
  }, [activeFlag, mediaAvailable, streamError, mediaStartOffsetSeconds]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeFlag?.endTime) return;

    const onTimeUpdate = () => {
      const studySeconds = Math.max(0, el.currentTime - mediaStartOffsetSeconds);
      setCurrentTime(studySeconds);
      if (el.currentTime >= mediaStartOffsetSeconds + activeFlag.endTime! - 0.25) {
        el.pause();
      }
    };
    el.addEventListener('timeupdate', onTimeUpdate);
    return () => el.removeEventListener('timeupdate', onTimeUpdate);
  }, [activeFlag, mediaStartOffsetSeconds]);

  if (!mediaAvailable || streamError) {
    return <UnavailableMessage />;
  }

  const segmentEnd = activeFlag?.endTime ?? null;
  const inSegment = activeFlag && segmentEnd != null && currentTime >= activeFlag.startTime && currentTime < segmentEnd;

  return (
    <div className="space-y-2">
      <div className="relative rounded-lg overflow-hidden border border-slate-700 bg-black aspect-video">
        <video
          ref={videoRef}
          src={mediaUrl}
          controls
          preload="none"
          className="w-full h-full object-contain"
          onTimeUpdate={(e) => setCurrentTime(Math.max(0, e.currentTarget.currentTime - mediaStartOffsetSeconds))}
          onError={() => setStreamError(true)}
        />
        {activeFlag && (
          <div className="absolute top-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <span className="text-xs font-medium text-white bg-black/70 px-2 py-1 rounded">
              {activeFlag.title}
            </span>
            <span className={`text-xs font-mono px-2 py-1 rounded ${inSegment ? 'bg-amber-500/90 text-white' : 'bg-black/70 text-white'}`}>
              {formatVideoClock(currentTime)}
              {segmentEnd != null && ` / ${formatFlagTimestamp(segmentEnd, recordingStart)}`}
            </span>
          </div>
        )}
      </div>

      {activeFlag ? (
        <p className="text-xs text-slate-500">
          Playing flagged segment from{' '}
          <strong>{formatFlagTimestamp(activeFlag.startTime, recordingStart)}</strong>
          {segmentEnd != null && (
            <> to <strong>{formatFlagTimestamp(segmentEnd, recordingStart)}</strong></>
          )}
          . Compare what you see to the counts below.
        </p>
      ) : (
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5" />
          Select <strong>Watch segment</strong> on a flag to jump to that time in the count video.
        </p>
      )}
    </div>
  );
}
