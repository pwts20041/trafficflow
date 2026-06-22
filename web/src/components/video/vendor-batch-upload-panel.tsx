'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/card';
import {
  DELIVERY_PATTERN_LABELS,
  STUDY_PERIOD_LABELS,
  parseVendorFileBatch,
  type DeliveryPattern,
  type ParsedVendorFile,
  type StudyPeriodType,
} from '@/lib/video-ingest';
import { ONTARIO_CAMERA_BEARINGS, ONTARIO_ROAD_CONDITIONS, ONTARIO_WEATHER_OPTIONS } from '@/lib/canada-municipal';

type IntersectionOption = { id: string; name: string };

type VendorRow = ParsedVendorFile & { intersectionId: string };

type Props = {
  projectId: string;
  intersectionId: string;
  intersections: IntersectionOption[];
  disabled?: boolean;
};

export function VendorBatchUploadPanel({ projectId, intersectionId, intersections, disabled }: Props) {
  const router = useRouter();
  const [pattern, setPattern] = useState<DeliveryPattern>('MULTI_DAY_PEAKS');
  const [vendorName, setVendorName] = useState('');
  const [weather, setWeather] = useState('Clear');
  const [roadCondition, setRoadCondition] = useState('Dry');
  const [cameraDirection, setCameraDirection] = useState('Northbound approach');
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const patternInfo = DELIVERY_PATTERN_LABELS[pattern];
  const multiIntersection = intersections.length > 1;

  function buildRows(fileList: File[]): VendorRow[] {
    return parseVendorFileBatch(
      fileList.map((f) => f.name),
      pattern
    ).map((r) => ({ ...r, intersectionId }));
  }

  function onFilesSelected(list: FileList | null) {
    if (!list?.length) return;
    const next = Array.from(list).filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|avi|mkv)$/i.test(f.name));
    setFiles(next);
    setRows(buildRows(next));
  }

  useEffect(() => {
    if (files.length) setRows(buildRows(files));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern, intersectionId]);

  function updateRow(index: number, patch: Partial<VendorRow>) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  async function handleUpload() {
    if (!files.length || !intersectionId) return;
    setLoading(true);
    setError('');
    setStatus(`Uploading ${files.length} file(s)...`);

    try {
      const form = new FormData();
      form.set('projectId', projectId);
      form.set('intersectionId', intersectionId);
      form.set('vendorName', vendorName);
      form.set('cameraDirection', cameraDirection);
      form.set('weather', weather);
      form.set('roadCondition', roadCondition);
      form.set('items', JSON.stringify(rows.map((r) => ({
        filename: r.filename,
        studyPeriodType: r.studyPeriodType,
        countDate: r.countDate,
        recordingStart: r.recordingStart,
        recordingEnd: r.recordingEnd,
        durationSeconds: r.durationSeconds,
        mediaStartOffsetSeconds: r.mediaStartOffsetSeconds,
        intersectionId: r.intersectionId,
      }))));
      for (const file of files) form.append('files', file);

      const res = await fetch('/api/videos/bulk', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk upload failed');

      setStatus(`Uploaded ${data.count} file(s). Processing started.`);
      router.push(`/projects/${projectId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk upload failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <div>
        <Label>Delivery from count vendor</Label>
        <Select value={pattern} onChange={(e) => setPattern(e.target.value as DeliveryPattern)} className="mt-1">
          {(Object.keys(DELIVERY_PATTERN_LABELS) as DeliveryPattern[]).map((key) => (
            <option key={key} value={key}>{DELIVERY_PATTERN_LABELS[key].title}</option>
          ))}
        </Select>
        <p className="text-xs text-slate-500 mt-1">{patternInfo.description}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Vendor name (optional)</Label>
          <Input
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="e.g. MioVision, local count contractor"
            className="mt-1"
          />
        </div>
        <div>
          <Label>Default intersection for new rows</Label>
          <Select value={intersectionId} disabled className="mt-1 opacity-70">
            {intersections.map((i) => (
              <option key={i.id} value={i.id}>{i.name}</option>
            ))}
          </Select>
          {multiIntersection && (
            <p className="text-xs text-slate-500 mt-1">Assign each file below when the batch spans multiple sites.</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label>Weather (batch)</Label>
          <Select value={weather} onChange={(e) => setWeather(e.target.value)} className="mt-1">
            {ONTARIO_WEATHER_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
          </Select>
        </div>
        <div>
          <Label>Road condition (batch)</Label>
          <Select value={roadCondition} onChange={(e) => setRoadCondition(e.target.value)} className="mt-1">
            {ONTARIO_ROAD_CONDITIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </div>
        <div>
          <Label>Camera bearing (batch)</Label>
          <Select value={cameraDirection} onChange={(e) => setCameraDirection(e.target.value)} className="mt-1">
            {ONTARIO_CAMERA_BEARINGS.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
        </div>
      </div>

      <div>
        <Label>Video files (select multiple)</Label>
        <Input
          type="file"
          accept="video/*,.mp4,.mov,.avi,.mkv"
          multiple
          className="mt-1"
          onChange={(e) => onFilesSelected(e.target.files)}
          disabled={disabled}
        />
        <p className="text-xs text-slate-500 mt-1">
          Tip: filenames like <code className="text-xs">Site_AM_2026-03-15.mp4</code> or{' '}
          <code className="text-xs">KingYonge_PM_07-00-09-00.mp4</code> auto-fill dates and peak periods.
        </p>
      </div>

      {rows.length > 0 && (
        <div className="rounded-lg border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="text-left p-2 font-medium">File</th>
                {multiIntersection && <th className="text-left p-2 font-medium">Intersection</th>}
                <th className="text-left p-2 font-medium">Period</th>
                <th className="text-left p-2 font-medium">Count date</th>
                <th className="text-left p-2 font-medium">Start</th>
                <th className="text-left p-2 font-medium">End</th>
                <th className="text-left p-2 font-medium">Offset</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.filename} className="border-t border-slate-100">
                  <td className="p-2 max-w-[140px] truncate" title={row.filename}>{row.filename}</td>
                  {multiIntersection && (
                    <td className="p-2">
                      <Select
                        value={row.intersectionId}
                        onChange={(e) => updateRow(i, { intersectionId: e.target.value })}
                        className="text-xs py-1"
                      >
                        {intersections.map((iv) => (
                          <option key={iv.id} value={iv.id}>{iv.name}</option>
                        ))}
                      </Select>
                    </td>
                  )}
                  <td className="p-2">
                    <Select
                      value={row.studyPeriodType}
                      onChange={(e) => updateRow(i, { studyPeriodType: e.target.value as StudyPeriodType })}
                      className="text-xs py-1"
                    >
                      {(Object.keys(STUDY_PERIOD_LABELS) as StudyPeriodType[]).map((k) => (
                        <option key={k} value={k}>{STUDY_PERIOD_LABELS[k]}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="p-2">
                    <Input type="date" value={row.countDate} onChange={(e) => updateRow(i, { countDate: e.target.value })} className="text-xs py-1" />
                  </td>
                  <td className="p-2">
                    <Input type="datetime-local" value={row.recordingStart} onChange={(e) => updateRow(i, { recordingStart: e.target.value })} className="text-xs py-1" />
                  </td>
                  <td className="p-2">
                    <Input type="datetime-local" value={row.recordingEnd} onChange={(e) => updateRow(i, { recordingEnd: e.target.value })} className="text-xs py-1" />
                  </td>
                  <td className="p-2">
                    <Input
                      type="number"
                      min={0}
                      value={row.mediaStartOffsetSeconds}
                      onChange={(e) => updateRow(i, { mediaStartOffsetSeconds: parseInt(e.target.value) || 0 })}
                      className="text-xs py-1 w-20"
                      title="Seconds into file where count start begins (full-day files)"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-400 p-2 border-t border-slate-100">
            {rows[0]?.parseHint} — verify each row before upload.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-primary-800">{status}</p>}

      <Button type="button" disabled={loading || disabled || files.length === 0} onClick={handleUpload}>
        {loading ? status || 'Uploading...' : `Upload ${files.length || ''} vendor file${files.length === 1 ? '' : 's'}`}
      </Button>
    </div>
  );
}
