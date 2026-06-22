'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, Badge } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { Plus, Video as VideoIcon, Trash2 } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { REVIEW_STATUS_LABELS, VIDEO_STATUS_LABELS } from '@/lib/workflow';
import { canUpload } from '@/lib/permissions';

type FilterKey = 'ALL' | 'PROCESSING' | 'NEEDS_REVIEW' | 'APPROVED' | 'FAILED';

export function VideosClient({ userRole }: { userRole: string }) {
  const { toast } = useToast();
  const [videos, setVideos] = useState<Array<{
    id: string; filename: string; status: string; reviewStatus: string;
    engineerApproved: boolean;
    aiConfidence: number | null; countDate: string;
    project: { name: string }; intersection: { name: string };
    _count: { qaFlags: number; movementCounts: number };
  }>>([]);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [deleting, setDeleting] = useState<string | null>(null);

  const canDelete = canUpload(userRole as never);

  const canUploadRole = canDelete;

  async function deleteVideo(id: string, filename: string, engineerApproved: boolean) {
    const msg = engineerApproved
      ? `"${filename}" is P.Eng. approved. Delete anyway?`
      : `Delete "${filename}"?`;
    if (!window.confirm(msg)) return;
    setDeleting(id);
    const res = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast(data.error || 'Delete failed', 'error');
    } else {
      setVideos((prev) => prev.filter((v) => v.id !== id));
    }
    setDeleting(null);
  }

  useEffect(() => {
    fetch('/api/videos').then((r) => r.json()).then(setVideos);
  }, []);

  const filtered = useMemo(() => {
    return videos.filter((v) => {
      if (filter === 'ALL') return true;
      if (filter === 'PROCESSING') return v.status === 'PROCESSING' || v.status === 'UPLOADED';
      if (filter === 'NEEDS_REVIEW') return v.status === 'PROCESSED' && !v.engineerApproved;
      if (filter === 'APPROVED') return v.engineerApproved;
      if (filter === 'FAILED') return v.status === 'FAILED';
      return true;
    });
  }, [videos, filter]);

  const filters: { key: FilterKey; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PROCESSING', label: 'Processing' },
    { key: 'NEEDS_REVIEW', label: 'Needs Review' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'FAILED', label: 'Failed' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Videos</h1>
          <p className="text-slate-500">Upload, process, review, and approve intersection videos</p>
        </div>
        {canUploadRole && (
          <Link href="/videos/upload"><Button><Plus className="mr-2 h-4 w-4" />Upload Video</Button></Link>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={filter === f.key ? 'primary' : 'secondary'}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-3">
        {filtered.map((v) => (
          <Card key={v.id} className="hover:border-primary-300">
            <CardContent className="py-4 flex justify-between gap-4">
              <Link href={`/videos/${v.id}`} className="flex-1 min-w-0">
                <p className="font-medium truncate">{v.filename}</p>
                <p className="text-sm text-slate-500">{v.project.name} · {v.intersection.name}</p>
                <p className="text-xs text-slate-400">{formatDateTime(v.countDate)}</p>
              </Link>
              <div className="flex shrink-0 flex-wrap gap-2 items-center justify-end">
                <Badge>{VIDEO_STATUS_LABELS[v.status] ?? v.status}</Badge>
                <Badge variant={v.engineerApproved ? 'success' : 'warning'}>
                  {v.engineerApproved ? 'Engineer Approved' : (REVIEW_STATUS_LABELS[v.reviewStatus] ?? v.reviewStatus)}
                </Badge>
                {v.aiConfidence != null && <Badge variant="info">{Math.round(v.aiConfidence * 100)}%</Badge>}
                {v._count.qaFlags > 0 && <Badge variant="danger">{v._count.qaFlags} QA</Badge>}
                {canDelete && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={deleting === v.id}
                    onClick={() => deleteVideo(v.id, v.filename, v.engineerApproved)}
                    title="Delete video"
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center">
              <VideoIcon className="mx-auto h-10 w-10 text-slate-300 mb-3" />
              <p className="text-slate-500">
                {videos.length === 0 ? 'No videos uploaded yet' : 'No videos match this filter'}
              </p>
              {canUploadRole && videos.length === 0 && (
                <Link href="/videos/upload" className="mt-3 inline-block">
                  <Button size="sm">Upload first video</Button>
                </Link>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
