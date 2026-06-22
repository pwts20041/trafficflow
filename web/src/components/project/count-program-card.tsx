'use client';

import Link from 'next/link';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  buildCountProgram,
  PROGRAM_STATUS_LABELS,
  type ProgramCellStatus,
  type ProgramVideo,
} from '@/lib/count-program';
import { SOURCE_TYPE_LABELS, parseSourceType } from '@/lib/video-source';

const STATUS_VARIANT: Record<ProgramCellStatus, 'default' | 'success' | 'warning' | 'danger' | 'info'> = {
  missing: 'danger',
  uploaded: 'warning',
  processing: 'info',
  processed: 'info',
  qa: 'warning',
  approved: 'success',
  failed: 'danger',
};

type Props = {
  intersections: Array<{ id: string; name: string }>;
  videos: ProgramVideo[];
};

export function CountProgramCard({ intersections, videos }: Props) {
  const rows = buildCountProgram(intersections, videos);
  const missing = rows.filter((r) => r.status === 'missing').length;
  const approved = rows.filter((r) => r.status === 'approved').length;

  if (!intersections.length) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Count program</CardTitle>
        <p className="text-sm text-slate-500">
          Intersection × peak period coverage — {approved}/{rows.length} approved
          {missing > 0 && ` · ${missing} gap(s)`}
        </p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              <th className="pb-2 pr-4 font-medium">Intersection</th>
              <th className="pb-2 pr-4 font-medium">Period</th>
              <th className="pb-2 pr-4 font-medium">Count date</th>
              <th className="pb-2 pr-4 font-medium">Source</th>
              <th className="pb-2 pr-4 font-medium">Status</th>
              <th className="pb-2 font-medium">File</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.intersectionId}-${row.period}`} className="border-b border-slate-50">
                <td className="py-2 pr-4">{row.intersectionName}</td>
                <td className="py-2 pr-4">{row.periodLabel}</td>
                <td className="py-2 pr-4 text-slate-600">{row.countDate ?? '—'}</td>
                <td className="py-2 pr-4 text-slate-600">
                  {row.sourceType ? SOURCE_TYPE_LABELS[parseSourceType(row.sourceType)] : '—'}
                </td>
                <td className="py-2 pr-4">
                  <Badge variant={STATUS_VARIANT[row.status]}>{PROGRAM_STATUS_LABELS[row.status]}</Badge>
                </td>
                <td className="py-2">
                  {row.videoId ? (
                    <Link href={`/videos/${row.videoId}`} className="text-primary-800 hover:underline truncate max-w-[160px] inline-block">
                      {row.filename}
                    </Link>
                  ) : (
                    <span className="text-slate-400">No clip</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
