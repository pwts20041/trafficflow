'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Badge, Input, Label, Select } from '@/components/ui/card';
import { ZoneEditor, type ReferenceVideo } from '@/components/video/zone-editor';
import { CountProgramCard } from '@/components/project/count-program-card';
import { ProjectTeamCard } from '@/components/project/project-team-card';
import { SubmissionReadinessCard } from '@/components/municipal/submission-readiness-card';
import { SOURCE_TYPE_LABELS, parseSourceType } from '@/lib/video-source';
import { REVIEW_STATUS_LABELS, VIDEO_STATUS_LABELS } from '@/lib/workflow';
import { REPORT_TYPE_LABELS } from '@/lib/utils';
import { canManageOrg, canUpload } from '@/lib/permissions';
import {
  allVideosApproved,
  formatBatchSummary,
  groupVideosByBatch,
  groupVideosByIntersection,
} from '@/lib/vendor-rollups';
import { STUDY_PERIOD_LABELS, type StudyPeriodType } from '@/lib/video-ingest';
import { useToast } from '@/components/ui/toast';
import { Video, FileText, MessageSquare, Download, MapPin, CheckSquare, Trash2, Package, Camera } from 'lucide-react';

const NO_REFERENCE_VIDEOS: ReferenceVideo[] = [];

interface ProjectDetailClientProps {
  userRole: string;
  project: {
    id: string; name: string; clientName: string; siteAddress: string;
    municipality: { id: string; name: string; submissionChecklist: unknown };
    reportType: string; reviewStatus: string;
    assignedEngineer?: { id: string; name: string } | null;
    assignedAnalyst?: { id: string; name: string } | null;
    intersections: Array<{ id: string; name: string; intersectionType: string; entryZones: unknown; exitZones: unknown }>;
    videos: Array<{
      id: string;
      filename: string;
      status: string;
      reviewStatus: string;
      engineerApproved: boolean;
      aiConfidence: number | null;
      intersectionId: string;
      uploadBatchId: string | null;
      vendorName: string | null;
      studyPeriodType: string | null;
      mediaStartOffsetSeconds: number | null;
      sourceType: string | null;
      countDate: string;
      intersection: { name: string };
    }>;
    reports: Array<{ id: string; title: string; status: string }>;
    municipalComments: Array<{ id: string; commentText: string; status: string }>;
    exports: Array<{ id: string; filename: string; exportType: string; storageKey: string }>;
  };
}

export function ProjectDetailClient({ userRole, project: initial }: ProjectDetailClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [project, setProject] = useState(initial);
  const [showIntersectionForm, setShowIntersectionForm] = useState(false);
  const [editingIntersection, setEditingIntersection] = useState<string | null>(null);
  const [loading, setLoading] = useState('');
  const [deleting, setDeleting] = useState('');
  const [exporting, setExporting] = useState('');

  const intersectionReferenceVideos = useMemo(() => {
    const map = new Map<string, Array<{ id: string; filename: string; mediaStartOffsetSeconds: number }>>();
    for (const v of project.videos) {
      const list = map.get(v.intersectionId) || [];
      list.push({
        id: v.id,
        filename: v.filename,
        mediaStartOffsetSeconds: v.mediaStartOffsetSeconds ?? 0,
      });
      map.set(v.intersectionId, list);
    }
    return map;
  }, [project.videos]);
  const { batches: vendorBatches } = groupVideosByBatch(project.videos);
  const intersectionGroups = groupVideosByIntersection(project.videos, project.intersections);

  const canDeleteProject = canManageOrg(userRole as never);
  const canDeleteVideo = canUpload(userRole as never);

  async function addIntersection(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const res = await fetch('/api/intersections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        name: form.get('name'),
        intersectionType: form.get('intersectionType'),
      }),
    });
    const intersection = await res.json();
    setProject({ ...project, intersections: [...project.intersections, intersection] });
    setShowIntersectionForm(false);
  }

  async function saveZones(intersectionId: string, entryZones: unknown[], exitZones: unknown[]) {
    await fetch('/api/intersections', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: intersectionId, entryZones, exitZones }),
    });
    setProject({
      ...project,
      intersections: project.intersections.map((i) =>
        i.id === intersectionId ? { ...i, entryZones, exitZones } : i
      ),
    });
    setEditingIntersection(null);
  }

  async function createReport() {
    setLoading('report');
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: project.id }),
    });
    if (!res.ok) {
      toast('Failed to generate report', 'error');
      setLoading('');
      return;
    }
    window.location.reload();
  }

  const processedCount = project.videos.filter((v) => v.status === 'PROCESSED').length;
  const approvedCount = project.videos.filter((v) => v.engineerApproved).length;
  const pendingApproval = project.videos.filter((v) => v.status === 'PROCESSED' && !v.engineerApproved).length;

  async function downloadExport(storageKey: string) {
    const res = await fetch(`/api/download?key=${encodeURIComponent(storageKey)}`);
    const { url } = await res.json();
    window.open(url, '_blank');
  }

  async function exportCombinedTmc(intersectionId: string, intersectionName: string, forceDraft: boolean) {
    setExporting(intersectionId);
    const res = await fetch('/api/exports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        intersectionId,
        exportType: 'TMC_EXCEL_COMBINED',
        forceDraft,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.requiresDraftAcknowledgment && !forceDraft) {
        if (window.confirm('Some clips are not P.Eng. approved. Export as draft?')) {
          await exportCombinedTmc(intersectionId, intersectionName, true);
        }
      } else {
        toast(data.error || 'Combined export failed', 'error');
      }
      setExporting('');
      return;
    }
    if (data.storageKey) await downloadExport(data.storageKey);
    else window.location.reload();
    setExporting('');
  }

  async function deleteVideo(videoId: string, filename: string, engineerApproved: boolean) {
    const msg = engineerApproved
      ? `"${filename}" is P.Eng. approved. Delete anyway? This cannot be undone.`
      : `Delete "${filename}" and its counts? This cannot be undone.`;
    if (!window.confirm(msg)) return;

    setDeleting(videoId);
    const res = await fetch(`/api/videos/${videoId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.error || 'Could not delete video', 'error');
      setDeleting('');
      return;
    }
    setProject({ ...project, videos: project.videos.filter((v) => v.id !== videoId) });
    setDeleting('');
  }

  async function deleteProject() {
    const msg = project.videos.length
      ? `Delete project "${project.name}" and all ${project.videos.length} video(s), counts, and exports? This cannot be undone.`
      : `Delete project "${project.name}"? This cannot be undone.`;
    if (!window.confirm(msg)) return;

    setDeleting('project');
    const res = await fetch(`/api/projects/${project.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.error || 'Could not delete project', 'error');
      setDeleting('');
      return;
    }
    router.push('/projects');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{project.name}</h1>
          <p className="text-slate-500">{project.clientName} · {project.siteAddress}</p>
          <p className="text-sm text-slate-400">{project.municipality.name} · {REPORT_TYPE_LABELS[project.reportType]}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge variant={project.reviewStatus === 'APPROVED' ? 'success' : 'warning'}>{REVIEW_STATUS_LABELS[project.reviewStatus] ?? project.reviewStatus}</Badge>
          {canDeleteProject && (
            <Button
              size="sm"
              variant="danger"
              disabled={deleting === 'project'}
              onClick={deleteProject}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              {deleting === 'project' ? 'Deleting...' : 'Delete project'}
            </Button>
          )}
        </div>
      </div>

      <Card className="border-slate-200">
        <CardContent className="py-4">
          <p className="text-sm font-medium text-slate-900 mb-2">Project workflow</p>
          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
            <span>{project.videos.length} video(s)</span>
            <span>{processedCount} processed</span>
            <span>{approvedCount} engineer-approved</span>
            {pendingApproval > 0 && (
              <Link href="/review?tab=approval" className="text-amber-700 font-medium">
                {pendingApproval} awaiting approval →
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Link href={`/field/capture?projectId=${project.id}`}>
          <Card className="hover:border-primary-300 cursor-pointer h-full">
            <CardContent className="flex items-center gap-3 py-4">
              <Camera className="h-8 w-8 text-primary-800" />
              <div><p className="font-medium">Field Capture</p><p className="text-xs text-slate-500">Mobile upload</p></div>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/videos/upload?projectId=${project.id}`}>
          <Card className="hover:border-primary-300 cursor-pointer h-full">
            <CardContent className="flex items-center gap-3 py-4">
              <Video className="h-8 w-8 text-primary-800" />
              <div><p className="font-medium">Upload Video</p><p className="text-xs text-slate-500">{project.videos.length} videos</p></div>
            </CardContent>
          </Card>
        </Link>
        <Card className="hover:border-primary-300 cursor-pointer h-full" onClick={createReport}>
          <CardContent className="flex items-center gap-3 py-4">
            <FileText className="h-8 w-8 text-primary-800" />
            <div><p className="font-medium">Generate Report</p><p className="text-xs text-slate-500">{project.reports.length} reports</p></div>
          </CardContent>
        </Card>
        <Link href="/review">
          <Card className="hover:border-primary-300 cursor-pointer h-full">
            <CardContent className="flex items-center gap-3 py-4">
              <CheckSquare className="h-8 w-8 text-primary-800" />
              <div><p className="font-medium">QA Review</p><p className="text-xs text-slate-500">{pendingApproval} pending</p></div>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/comments?projectId=${project.id}`}>
          <Card className="hover:border-primary-300 cursor-pointer h-full">
            <CardContent className="flex items-center gap-3 py-4">
              <MessageSquare className="h-8 w-8 text-primary-800" />
              <div><p className="font-medium">Comments</p><p className="text-xs text-slate-500">{project.municipalComments.length} comments</p></div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/exports">
          <Card className="hover:border-primary-300 cursor-pointer h-full">
            <CardContent className="flex items-center gap-3 py-4">
              <Download className="h-8 w-8 text-primary-800" />
              <div><p className="font-medium">Exports</p><p className="text-xs text-slate-500">{project.exports.length} files</p></div>
            </CardContent>
          </Card>
        </Link>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />Intersections</CardTitle>
          <Button size="sm" onClick={() => setShowIntersectionForm(!showIntersectionForm)}>Add Intersection</Button>
        </CardHeader>
        <CardContent>
          {showIntersectionForm && (
            <form onSubmit={addIntersection} className="mb-4 flex gap-3 items-end">
              <div className="flex-1"><Label>Name</Label><Input name="name" required placeholder="Main St & King Ave" /></div>
              <div><Label>Type</Label>
                <Select name="intersectionType">
                  {['FOUR_LEG', 'T_INTERSECTION', 'SIGNALIZED', 'ROUNDABOUT'].map((t) => (
                    <option key={t} value={t}>{t.replace('_', ' ')}</option>
                  ))}
                </Select>
              </div>
              <Button type="submit">Add</Button>
            </form>
          )}
          {project.intersections.map((i) => (
            <div key={i.id} className="mb-4 rounded-lg border border-slate-100 p-4">
              <div className="flex justify-between items-center mb-2">
                <div>
                  <p className="font-medium">{i.name}</p>
                  <p className="text-xs text-slate-500">{i.intersectionType}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setEditingIntersection(editingIntersection === i.id ? null : i.id)}>
                  {editingIntersection === i.id ? 'Close Zone Editor' : 'Configure Zones'}
                </Button>
              </div>
              {editingIntersection === i.id && (
                <ZoneEditor
                  intersectionId={i.id}
                  referenceVideos={intersectionReferenceVideos.get(i.id) ?? NO_REFERENCE_VIDEOS}
                  initialEntryZones={(i.entryZones as unknown[]) || []}
                  initialExitZones={(i.exitZones as unknown[]) || []}
                  onSave={(entry, exit) => saveZones(i.id, entry, exit)}
                />
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <CountProgramCard intersections={project.intersections} videos={project.videos} />

      <ProjectTeamCard
        projectId={project.id}
        assignedEngineer={project.assignedEngineer}
        assignedAnalyst={project.assignedAnalyst}
        canEdit={canManageOrg(userRole as never)}
      />

      <SubmissionReadinessCard projectId={project.id} />

      {vendorBatches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Vendor packages
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {vendorBatches.map((batch) => (
              <div key={batch.batchId} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap justify-between gap-2 mb-3">
                  <div>
                    <p className="font-medium">{formatBatchSummary(batch)}</p>
                    <p className="text-xs text-slate-500">
                      Batch {batch.batchId.slice(0, 8)} · {batch.processedCount}/{batch.videos.length} processed
                      {batch.approvedCount > 0 && ` · ${batch.approvedCount} approved`}
                    </p>
                  </div>
                </div>
                <div className="space-y-1">
                  {batch.videos.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <Link href={`/videos/${v.id}`} className="text-primary-800 hover:underline truncate max-w-[240px]">
                        {v.filename}
                      </Link>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">{v.intersection?.name ?? project.intersections.find((i) => i.id === v.intersectionId)?.name}</span>
                      {v.studyPeriodType && (
                        <Badge variant="info">{STUDY_PERIOD_LABELS[v.studyPeriodType as StudyPeriodType] ?? v.studyPeriodType}</Badge>
                      )}
                      <Badge>{VIDEO_STATUS_LABELS[v.status] ?? v.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {intersectionGroups.some((g) => g.videos.filter((v) => v.status === 'PROCESSED').length > 1) && (
        <Card>
          <CardHeader><CardTitle>Combined intersection exports</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-500">
              Merge TMC intervals from multiple vendor clips at the same intersection into one Excel workbook.
            </p>
            {intersectionGroups.map(({ intersection, videos }) => {
              const processed = videos.filter((v) => v.status === 'PROCESSED');
              if (processed.length < 2) return null;
              return (
                <div key={intersection.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{intersection.name}</p>
                    <p className="text-xs text-slate-500">
                      {processed.length} processed clip(s)
                      {allVideosApproved(processed) ? ' · all approved' : ' · draft export available'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={exporting === intersection.id}
                    onClick={() => exportCombinedTmc(intersection.id, intersection.name, false)}
                  >
                    <Download className="h-4 w-4 mr-1" />
                    {exporting === intersection.id ? 'Exporting...' : 'Combined TMC Excel'}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Videos</CardTitle></CardHeader>
        <CardContent>
          {project.videos.length === 0 ? (
            <p className="text-sm text-slate-500">No videos uploaded</p>
          ) : (
            <div className="space-y-2">
              {project.videos.map((v) => (
                <div key={v.id} className="flex justify-between items-center gap-3 rounded-lg border p-3 hover:bg-slate-50">
                  <Link href={`/videos/${v.id}`} className="flex-1 min-w-0">
                    <p className="font-medium truncate">{v.filename}</p>
                    <p className="text-xs text-slate-500">
                      {v.intersection.name}
                      {v.studyPeriodType && ` · ${STUDY_PERIOD_LABELS[v.studyPeriodType as StudyPeriodType] ?? v.studyPeriodType}`}
                      {v.sourceType && ` · ${SOURCE_TYPE_LABELS[parseSourceType(v.sourceType)]}`}
                      {v.vendorName && ` · ${v.vendorName}`}
                    </p>
                  </Link>
                  <div className="flex gap-2 flex-wrap items-center shrink-0">
                    <Badge>{VIDEO_STATUS_LABELS[v.status] ?? v.status}</Badge>
                    <Badge variant={v.engineerApproved ? 'success' : 'warning'}>
                      {v.engineerApproved ? 'Approved' : (REVIEW_STATUS_LABELS[v.reviewStatus] ?? v.reviewStatus)}
                    </Badge>
                    {v.aiConfidence != null && <Badge variant="info">{Math.round(v.aiConfidence * 100)}%</Badge>}
                    {v.status === 'PROCESSED' && !v.engineerApproved && (
                      <Link href={`/review/${v.id}`} className="text-xs text-primary-700 font-medium">Review →</Link>
                    )}
                    {canDeleteVideo && (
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
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
