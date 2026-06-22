/** Third-party field video intake — common Ontario count vendor delivery patterns. */

export type DeliveryPattern =
  | 'PEAK_CLIP'
  | 'FULL_DAY'
  | 'MULTI_DAY_PEAKS'
  | 'MULTI_WEEK_PACKAGE';

export type StudyPeriodType = 'AM_PEAK' | 'PM_PEAK' | 'SATURDAY_PEAK' | 'FULL_DAY' | 'OFF_PEAK' | 'CUSTOM';

export const DELIVERY_PATTERN_LABELS: Record<DeliveryPattern, { title: string; description: string }> = {
  PEAK_CLIP: {
    title: 'Peak clip (2–3 hours)',
    description: 'One file per peak period — most common from count vendors. File start = count start.',
  },
  FULL_DAY: {
    title: 'Full-day recording (8–16 hours)',
    description: 'Single large file covering the whole day. Tag the AM/PM peak window — AI counts that window only.',
  },
  MULTI_DAY_PEAKS: {
    title: 'Multi-day peak clips',
    description: 'Separate files per day (e.g. Mon AM, Tue AM, Wed PM). Upload all at once; dates parsed from filenames.',
  },
  MULTI_WEEK_PACKAGE: {
    title: 'Multi-week / month package',
    description: 'Many peak-hour files across weeks. Grouped by batch; review and export roll up at project level.',
  },
};

export const STUDY_PERIOD_LABELS: Record<StudyPeriodType, string> = {
  AM_PEAK: 'AM peak',
  PM_PEAK: 'PM peak',
  SATURDAY_PEAK: 'Saturday peak',
  FULL_DAY: 'Full day (peak window tagged)',
  OFF_PEAK: 'Off-peak',
  CUSTOM: 'Custom period',
};

const DEFAULT_WINDOWS: Record<StudyPeriodType, { startHour: number; endHour: number }> = {
  AM_PEAK: { startHour: 7, endHour: 9 },
  PM_PEAK: { startHour: 16, endHour: 18 },
  SATURDAY_PEAK: { startHour: 12, endHour: 14 },
  FULL_DAY: { startHour: 7, endHour: 9 },
  OFF_PEAK: { startHour: 10, endHour: 15 },
  CUSTOM: { startHour: 7, endHour: 9 },
};

export type ParsedVendorFile = {
  filename: string;
  studyPeriodType: StudyPeriodType;
  countDate: string;
  recordingStart: string;
  recordingEnd: string;
  durationSeconds: number;
  mediaStartOffsetSeconds: number;
  parseHint: string;
};

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toDatetimeLocal(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseDateFromFilename(name: string): Date | null {
  const base = name.replace(/\.[^.]+$/, '');
  const iso = base.match(/(20\d{2})[-_./]?(\d{2})[-_./]?(\d{2})/);
  if (iso) return new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
  const dmy = base.match(/(\d{2})[-_./](\d{2})[-_./](20\d{2})/);
  if (dmy) return new Date(parseInt(dmy[3], 10), parseInt(dmy[1], 10) - 1, parseInt(dmy[2], 10));
  const compact = base.match(/\b(\d{8})\b/);
  if (compact) {
    const s = compact[1];
    return new Date(parseInt(s.slice(0, 4), 10), parseInt(s.slice(4, 6), 10) - 1, parseInt(s.slice(6, 8), 10));
  }
  return null;
}

function detectPeriodType(name: string, pattern: DeliveryPattern): StudyPeriodType {
  const lower = name.toLowerCase();
  if (/\b(sat|saturday|wknd|weekend)\b/.test(lower)) return 'SATURDAY_PEAK';
  if (/\b(pm|p\.m|pmpeak|pm_peak|pm-peak|afternoon|evening)\b/.test(lower)) return 'PM_PEAK';
  if (/\b(am|a\.m|ampeak|am_peak|am-peak|morning)\b/.test(lower)) return 'AM_PEAK';
  if (/\b(off[\s-]?peak|midday|mid-day)\b/.test(lower)) return 'OFF_PEAK';
  if (/\b(full[\s-]?day|fullday|all[\s-]?day|continuous|24hr)\b/.test(lower)) return 'FULL_DAY';
  if (pattern === 'FULL_DAY') return 'FULL_DAY';
  if (pattern === 'MULTI_WEEK_PACKAGE' || pattern === 'MULTI_DAY_PEAKS') return 'AM_PEAK';
  return 'AM_PEAK';
}

function parseTimeRangeFromFilename(name: string): { startHour: number; startMin: number; endHour: number; endMin: number } | null {
  const m = name.match(/(\d{1,2})[:.]?(\d{2})\s*[-–to]+\s*(\d{1,2})[:.]?(\d{2})/i);
  if (!m) return null;
  return {
    startHour: parseInt(m[1], 10),
    startMin: parseInt(m[2], 10),
    endHour: parseInt(m[3], 10),
    endMin: parseInt(m[4], 10),
  };
}

export function parseVendorFilename(filename: string, pattern: DeliveryPattern): ParsedVendorFile {
  const studyPeriodType = detectPeriodType(filename, pattern);
  const countDateObj = parseDateFromFilename(filename) ?? new Date();
  countDateObj.setHours(0, 0, 0, 0);

  const timeRange = parseTimeRangeFromFilename(filename);
  const window = timeRange
    ? {
        startHour: timeRange.startHour,
        startMin: timeRange.startMin,
        endHour: timeRange.endHour,
        endMin: timeRange.endMin,
      }
    : { ...DEFAULT_WINDOWS[studyPeriodType], startMin: 0, endMin: 0 };

  const recordingStart = new Date(countDateObj);
  recordingStart.setHours(window.startHour, timeRange ? timeRange.startMin : 0, 0, 0);
  const recordingEnd = new Date(countDateObj);
  recordingEnd.setHours(window.endHour, timeRange ? timeRange.endMin : 0, 0, 0);

  let mediaStartOffsetSeconds = 0;
  if (pattern === 'FULL_DAY' || studyPeriodType === 'FULL_DAY') {
    // Full-day file typically starts at midnight; peak window is offset into the file.
    mediaStartOffsetSeconds = recordingStart.getHours() * 3600 + recordingStart.getMinutes() * 60;
  }

  const durationSeconds = Math.max(60, Math.round((recordingEnd.getTime() - recordingStart.getTime()) / 1000));

  const hints: string[] = [];
  if (parseDateFromFilename(filename)) hints.push('date from filename');
  if (timeRange) hints.push('time range from filename');
  else hints.push(`${STUDY_PERIOD_LABELS[studyPeriodType]} default window`);
  if (mediaStartOffsetSeconds > 0) hints.push(`video seek offset ${Math.round(mediaStartOffsetSeconds / 60)} min`);

  return {
    filename,
    studyPeriodType,
    countDate: countDateObj.toISOString().slice(0, 10),
    recordingStart: toDatetimeLocal(recordingStart),
    recordingEnd: toDatetimeLocal(recordingEnd),
    durationSeconds,
    mediaStartOffsetSeconds,
    parseHint: hints.join(' · '),
  };
}

export function parseVendorFileBatch(filenames: string[], pattern: DeliveryPattern): ParsedVendorFile[] {
  return filenames.map((filename) => parseVendorFilename(filename, pattern));
}

/** Seek position in media file for a flag timestamp (seconds from recordingStart). */
export function mediaSeekSeconds(recordingOffsetSeconds: number, flagSecondsFromStart: number) {
  return recordingOffsetSeconds + flagSecondsFromStart;
}
