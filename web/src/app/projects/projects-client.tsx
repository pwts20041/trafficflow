'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, Badge } from '@/components/ui/card';
import { Plus, Trash2 } from 'lucide-react';
import { REPORT_TYPE_LABELS, formatDate } from '@/lib/utils';
import { REVIEW_STATUS_LABELS } from '@/lib/workflow';
import { canManageOrg } from '@/lib/permissions';
import { useToast } from '@/components/ui/toast';

export type ProjectRow = {
  id: string;
  name: string;
  clientName: string;
  siteAddress: string;
  municipality: { name: string };
  reportType: string;
  reviewStatus: string;
  _count: { videos: number; intersections: number };
  updatedAt: string;
};

async function fetchProjects(): Promise<ProjectRow[]> {
  const res = await fetch(`/api/projects?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? (data as ProjectRow[]) : [];
}

export function ProjectsClient({
  userRole,
  initialProjects,
}: {
  userRole: string;
  initialProjects: ProjectRow[];
}) {
  const [projects, setProjects] = useState<ProjectRow[]>(initialProjects);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const canDelete = canManageOrg(userRole as never);
  const { toast } = useToast();

  const refreshProjects = useCallback(async () => {
    const rows = await fetchProjects();
    setProjects(rows);
    return rows;
  }, []);

  useEffect(() => {
    let cancelled = false;
    refreshProjects().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshProjects]);

  async function deleteProject(id: string, name: string, videoCount: number) {
    const msg = videoCount
      ? `Delete "${name}" and all ${videoCount} video(s)? This cannot be undone.`
      : `Delete "${name}"? This cannot be undone.`;
    if (!window.confirm(msg)) return;

    setDeleting(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));

    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE', cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.error || 'Delete failed', 'error');
      await refreshProjects();
      setDeleting(null);
      return;
    }

    await refreshProjects();
    setDeleting(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Projects</h1>
          <p className="text-slate-500">Manage traffic study projects</p>
        </div>
        <Link href="/projects/new">
          <Button><Plus className="mr-2 h-4 w-4" />New Project</Button>
        </Link>
      </div>

      <div className="grid gap-4">
        {!loading && projects.map((p) => (
          <Card key={p.id} className="hover:border-primary-300 transition-colors">
            <CardContent className="py-4 flex gap-3 items-start">
              <Link href={`/projects/${p.id}`} className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">{p.name}</h3>
                    <p className="text-sm text-slate-500">{p.clientName} · {p.siteAddress}</p>
                    <p className="text-xs text-slate-400 mt-1">{p.municipality.name} · {REPORT_TYPE_LABELS[p.reportType]}</p>
                  </div>
                  <div className="text-right space-y-1 shrink-0">
                    <Badge variant={p.reviewStatus === 'APPROVED' ? 'success' : 'warning'}>
                      {REVIEW_STATUS_LABELS[p.reviewStatus] ?? p.reviewStatus}
                    </Badge>
                    <p className="text-xs text-slate-400">{p._count.intersections} intersections · {p._count.videos} videos</p>
                    <p className="text-xs text-slate-400">Updated {formatDate(p.updatedAt)}</p>
                  </div>
                </div>
              </Link>
              {canDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={deleting === p.id}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void deleteProject(p.id, p.name, p._count.videos);
                  }}
                  title="Delete project"
                >
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
        {!loading && projects.length === 0 && (
          <Card><CardContent className="py-8 text-center text-slate-500">No projects yet</CardContent></Card>
        )}
        {loading && (
          <Card><CardContent className="py-8 text-center text-slate-500">Loading projects…</CardContent></Card>
        )}
      </div>
    </div>
  );
}
