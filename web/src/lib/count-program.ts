import type { VideoSourceType } from '@prisma/client';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from './video-ingest';
import { intersectionPeakCoverage } from './vendor-rollups';

export type ProgramVideo = {
  id: string;
  filename: string;
  intersectionId: string;
  countDate: string | Date;
  studyPeriodType: string | null;
  status: string;
  reviewStatus: string;
  engineerApproved: boolean;
  sourceType?: VideoSourceType | string | null;
};

export type ProgramCellStatus =
  | 'missing'
  | 'uploaded'
  | 'processing'
  | 'processed'
  | 'qa'
  | 'approved'
  | 'failed';

export type CountProgramRow = {
  intersectionId: string;
  intersectionName: string;
  period: StudyPeriodType;
  periodLabel: string;
  status: ProgramCellStatus;
  videoId?: string;
  filename?: string;
  countDate?: string;
  sourceType?: string;
};

function videoPipelineStatus(video: ProgramVideo): ProgramCellStatus {
  if (video.status === 'FAILED') return 'failed';
  if (video.engineerApproved) return 'approved';
  if (video.status === 'PROCESSED') {
    return video.reviewStatus === 'IN_REVIEW' || video.reviewStatus === 'PENDING' ? 'qa' : 'processed';
  }
  if (video.status === 'PROCESSING') return 'processing';
  return 'uploaded';
}

function formatDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('en-CA');
}

const DEFAULT_PERIODS: StudyPeriodType[] = ['AM_PEAK', 'PM_PEAK'];

/** Intersection × study period grid with pipeline status. */
export function buildCountProgram(
  intersections: Array<{ id: string; name: string }>,
  videos: ProgramVideo[],
  periods: StudyPeriodType[] = DEFAULT_PERIODS
): CountProgramRow[] {
  const rows: CountProgramRow[] = [];

  for (const intersection of intersections) {
    const ivVideos = videos.filter((v) => v.intersectionId === intersection.id);

    for (const period of periods) {
      const match =
        ivVideos.find((v) => v.studyPeriodType === period) ??
        (period === 'AM_PEAK' || period === 'PM_PEAK'
          ? ivVideos.find((v) => v.studyPeriodType === 'FULL_DAY')
          : undefined);

      if (match) {
        rows.push({
          intersectionId: intersection.id,
          intersectionName: intersection.name,
          period,
          periodLabel: STUDY_PERIOD_LABELS[period],
          status: videoPipelineStatus(match),
          videoId: match.id,
          filename: match.filename,
          countDate: formatDate(match.countDate),
          sourceType: match.sourceType ?? undefined,
        });
      } else {
        const anyProcessed = ivVideos.some((v) => v.status === 'PROCESSED');
        const coveredByOtherClip =
          anyProcessed &&
          intersectionPeakCoverage(
            ivVideos.map((v) => ({ ...v, engineerApproved: v.engineerApproved, status: v.status })),
            period === 'AM_PEAK' ? 7 : 16,
            period === 'AM_PEAK' ? 9 : 18,
            period
          );

        rows.push({
          intersectionId: intersection.id,
          intersectionName: intersection.name,
          period,
          periodLabel: STUDY_PERIOD_LABELS[period],
          status: coveredByOtherClip ? 'processed' : 'missing',
        });
      }
    }
  }

  return rows;
}

export const PROGRAM_STATUS_LABELS: Record<ProgramCellStatus, string> = {
  missing: 'Missing',
  uploaded: 'Uploaded',
  processing: 'Processing',
  processed: 'Processed',
  qa: 'QA review',
  approved: 'Approved',
  failed: 'Failed',
};
