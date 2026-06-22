import type { VideoSourceType } from '@prisma/client';

export const SOURCE_TYPE_LABELS: Record<VideoSourceType, string> = {
  UPLOAD: 'File upload',
  VENDOR: 'Count vendor',
  MOBILE: 'Mobile field capture',
  CCTV: 'CCTV / live camera',
};

export function parseSourceType(value: string | null | undefined): VideoSourceType {
  if (value === 'VENDOR' || value === 'MOBILE' || value === 'CCTV' || value === 'UPLOAD') {
    return value;
  }
  return 'UPLOAD';
}
