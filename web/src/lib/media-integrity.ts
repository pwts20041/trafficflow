import { createHash } from 'crypto';
import exifr from 'exifr';

export type IntegrityWarning = {
  code: string;
  severity: 'warn' | 'fail';
  message: string;
  detail?: string;
};

export type IntegrityInput = {
  organizationId: string;
  projectId: string;
  videoId?: string;
  sourceType: string;
  countDate: Date;
  recordingStart: Date;
  recordingEnd: Date;
  gpsLat?: number | null;
  gpsLng?: number | null;
  setupPhotoProvided: boolean;
  setupGpsLat?: number | null;
  setupGpsLng?: number | null;
  mediaCreatedAt?: Date | null;
  fileContentHash?: string | null;
  duplicateVideo?: { id: string; filename: string; projectName: string } | null;
};

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_HOUR = 60 * 60 * 1000;

export function hashFileBuffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Best-effort embedded creation timestamp from photo or video container metadata. */
export async function extractMediaCreatedAt(buffer: Buffer, mimeType: string): Promise<Date | null> {
  try {
    const tags = await exifr.parse(buffer, {
      reviveValues: true,
      tiff: true,
      xmp: true,
      iptc: false,
      icc: false,
    });
    if (!tags || typeof tags !== 'object') return null;

    const candidate =
      (tags as Record<string, unknown>).CreateDate ??
      (tags as Record<string, unknown>).DateTimeOriginal ??
      (tags as Record<string, unknown>).MediaCreateDate ??
      (tags as Record<string, unknown>).creation_time;

    if (candidate instanceof Date && !Number.isNaN(candidate.getTime())) {
      return candidate;
    }
    if (typeof candidate === 'string') {
      const d = new Date(candidate);
      if (!Number.isNaN(d.getTime())) return d;
    }
  } catch {
    /* many MP4s lack readable EXIF — not an error */
  }

  if (mimeType.startsWith('video/') || mimeType.includes('mp4')) {
    return extractMp4CreationIso(buffer);
  }
  return null;
}

/** Parse mvhd or minimal creation hint from ISO BMFF (ftyp/moov). */
function extractMp4CreationIso(buffer: Buffer): Date | null {
  const text = buffer.subarray(0, Math.min(buffer.length, 512 * 1024)).toString('latin1');
  const isoMatch = text.match(/(20\d{2})[-:]?(0[1-9]|1[0-2])[-:]?(0[1-9]|[12]\d|3[01])[T\s]([01]\d|2[0-3]):([0-5]\d)/);
  if (!isoMatch) return null;
  const normalized = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T${isoMatch[4]}:${isoMatch[5]}:00`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function sameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function buildIntegrityWarnings(input: IntegrityInput): IntegrityWarning[] {
  const warnings: IntegrityWarning[] = [];

  if (input.sourceType === 'MOBILE' && !input.setupPhotoProvided) {
    warnings.push({
      code: 'NO_SETUP_ATTESTATION',
      severity: 'fail',
      message: 'Mobile field capture requires a setup photo showing the camera at the intersection.',
    });
  }

  if (input.sourceType === 'MOBILE' && (input.gpsLat == null || input.gpsLng == null)) {
    warnings.push({
      code: 'MISSING_GPS',
      severity: 'warn',
      message: 'No GPS captured at upload — site location cannot be verified automatically.',
    });
  }

  if (
    input.setupGpsLat != null &&
    input.setupGpsLng != null &&
    input.gpsLat != null &&
    input.gpsLng != null
  ) {
    const dist = haversineMeters(input.setupGpsLat, input.setupGpsLng, input.gpsLat, input.gpsLng);
    if (dist > 500) {
      warnings.push({
        code: 'GPS_MISMATCH',
        severity: 'warn',
        message: 'Setup photo GPS and upload GPS differ by more than 500 m.',
        detail: `Distance ≈ ${Math.round(dist)} m`,
      });
    }
  }

  if (input.mediaCreatedAt) {
    const media = input.mediaCreatedAt;
    if (!sameCalendarDay(media, input.countDate)) {
      const diffDays = Math.round(Math.abs(media.getTime() - input.countDate.getTime()) / MS_DAY);
      warnings.push({
        code: 'COUNT_DATE_MISMATCH',
        severity: diffDays > 1 ? 'fail' : 'warn',
        message: 'Embedded file date does not match claimed count date.',
        detail: `File metadata: ${media.toLocaleDateString('en-CA')} · Claimed: ${input.countDate.toLocaleDateString('en-CA')}`,
      });
    }

    const startDiff = Math.abs(media.getTime() - input.recordingStart.getTime());
    if (startDiff > 3 * MS_HOUR) {
      warnings.push({
        code: 'RECORDING_START_MISMATCH',
        severity: startDiff > 24 * MS_HOUR ? 'fail' : 'warn',
        message: 'Embedded file timestamp differs from claimed recording start by more than 3 hours.',
        detail: `File metadata: ${media.toLocaleString('en-CA')} · Claimed start: ${input.recordingStart.toLocaleString('en-CA')}`,
      });
    }
  } else if (input.sourceType !== 'VENDOR') {
    warnings.push({
      code: 'NO_EMBEDDED_TIMESTAMP',
      severity: 'warn',
      message: 'Could not read creation time from file — verify count date manually on video.',
    });
  }

  if (input.duplicateVideo) {
    warnings.push({
      code: 'DUPLICATE_FILE',
      severity: 'fail',
      message: 'Identical file already uploaded in this organization.',
      detail: `${input.duplicateVideo.filename} (${input.duplicateVideo.projectName})`,
    });
  }

  return warnings;
}

export function integritySummary(warnings: IntegrityWarning[]): 'pass' | 'review' | 'blocked' {
  if (warnings.some((w) => w.severity === 'fail')) return 'blocked';
  if (warnings.length) return 'review';
  return 'pass';
}

export const INTEGRITY_CODE_LABELS: Record<string, string> = {
  NO_SETUP_ATTESTATION: 'Missing setup photo',
  MISSING_GPS: 'Missing GPS',
  GPS_MISMATCH: 'GPS mismatch',
  COUNT_DATE_MISMATCH: 'Count date mismatch',
  RECORDING_START_MISMATCH: 'Recording time mismatch',
  NO_EMBEDDED_TIMESTAMP: 'No embedded timestamp',
  DUPLICATE_FILE: 'Duplicate file',
};
