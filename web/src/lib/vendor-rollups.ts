import { intervalHour, type TmcInterval } from './exports/ontario-standards';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from './video-ingest';

/** Minimal video fields needed for vendor rollups (UI + API). */
export type VendorVideo = {
  id: string;
  filename?: string;
  status: string;
  engineerApproved: boolean;
  intersectionId: string;
  uploadBatchId?: string | null;
  vendorName?: string | null;
  studyPeriodType?: string | null;
  countDate?: Date | string;
  createdAt?: Date | string;
  countIntervals?: TmcInterval[];
  intersection?: { id?: string; name: string };
};

export type VendorBatchGroup = {
  batchId: string;
  vendorName: string | null;
  videos: VendorVideo[];
  intersectionIds: string[];
  studyPeriods: StudyPeriodType[];
  processedCount: number;
  approvedCount: number;
  openFlags: number;
};

function hasIntervalPeakCoverage(intervals: TmcInterval[], startHour: number, endHour: number): boolean {
  const inPeriod = intervals.filter((i) => {
    const h = intervalHour(i.startTime);
    return h >= startHour && h < endHour;
  });
  return inPeriod.length >= 4;
}

function videoCoversPeriod(video: VendorVideo, period: StudyPeriodType): boolean {
  const studyPeriod = video.studyPeriodType as StudyPeriodType | null | undefined;
  if (studyPeriod === period) return true;
  if (period === 'AM_PEAK' && studyPeriod === 'FULL_DAY') return true;
  if (period === 'PM_PEAK' && studyPeriod === 'FULL_DAY') return true;
  return false;
}

/** AM/PM coverage across all vendor clips at an intersection (not per file). */
export function intersectionPeakCoverage(
  videos: VendorVideo[],
  startHour: number,
  endHour: number,
  periodType: StudyPeriodType
): boolean {
  const processed = videos.filter((v) => v.status === 'PROCESSED');
  if (!processed.length) return false;

  if (processed.some((v) => videoCoversPeriod(v, periodType))) return true;

  return processed.some((v) => hasIntervalPeakCoverage(v.countIntervals || [], startHour, endHour));
}

export function mergeIntersectionIntervals(videos: VendorVideo[]): TmcInterval[] {
  const merged: TmcInterval[] = [];
  for (const video of videos) {
    if (video.status !== 'PROCESSED') continue;
    for (const interval of video.countIntervals || []) {
      merged.push(interval);
    }
  }
  return merged.sort((a, b) => +new Date(a.startTime) - +new Date(b.startTime));
}

export function groupVideosByBatch(videos: VendorVideo[]): { batches: VendorBatchGroup[]; unbatched: VendorVideo[] } {
  const map = new Map<string, VendorVideo[]>();
  const unbatched: VendorVideo[] = [];

  for (const video of videos) {
    if (video.uploadBatchId) {
      const list = map.get(video.uploadBatchId) || [];
      list.push(video);
      map.set(video.uploadBatchId, list);
    } else {
      unbatched.push(video);
    }
  }

  const batches: VendorBatchGroup[] = [...map.entries()].map(([batchId, batchVideos]) => {
    const studyPeriods = [...new Set(
      batchVideos.map((v) => v.studyPeriodType).filter(Boolean) as StudyPeriodType[]
    )];
    return {
      batchId,
      vendorName: batchVideos.find((v) => v.vendorName)?.vendorName ?? null,
      videos: batchVideos.sort((a, b) => +new Date(a.countDate ?? 0) - +new Date(b.countDate ?? 0)),
      intersectionIds: [...new Set(batchVideos.map((v) => v.intersectionId))],
      studyPeriods,
      processedCount: batchVideos.filter((v) => v.status === 'PROCESSED').length,
      approvedCount: batchVideos.filter((v) => v.engineerApproved).length,
      openFlags: 0,
    };
  });

  batches.sort((a, b) => +new Date(b.videos[0]?.createdAt ?? 0) - +new Date(a.videos[0]?.createdAt ?? 0));
  return { batches, unbatched };
}

export function groupVideosByIntersection(
  videos: VendorVideo[],
  intersections: Array<{ id: string; name: string }>
): Array<{ intersection: { id: string; name: string }; videos: VendorVideo[] }> {
  return intersections.map((intersection) => ({
    intersection,
    videos: videos.filter((v) => v.intersectionId === intersection.id),
  }));
}

export function formatBatchSummary(batch: VendorBatchGroup): string {
  const vendor = batch.vendorName ? `${batch.vendorName} · ` : '';
  const periods = batch.studyPeriods.map((p) => STUDY_PERIOD_LABELS[p]).join(', ') || 'Mixed periods';
  return `${vendor}${batch.videos.length} file(s) · ${periods}`;
}

export function pickPrimaryVideoForExport(videos: VendorVideo[]): VendorVideo | null {
  const processed = videos.filter((v) => v.status === 'PROCESSED');
  if (!processed.length) return null;
  return processed.find((v) => v.engineerApproved) ?? processed[0];
}

export function allVideosApproved(videos: VendorVideo[]): boolean {
  const processed = videos.filter((v) => v.status === 'PROCESSED');
  return processed.length > 0 && processed.every((v) => v.engineerApproved);
}

export function countOpenFlags(videos: VendorVideo[], flagCounts: Record<string, number>): number {
  return videos.reduce((sum, v) => sum + (flagCounts[v.id] ?? 0), 0);
}
