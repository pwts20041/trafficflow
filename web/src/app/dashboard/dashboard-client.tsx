'use client';



import { useEffect, useState } from 'react';

import Link from 'next/link';

import { StatCard, Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';

import { Button } from '@/components/ui/button';

import { useToast } from '@/components/ui/toast';

import { FolderKanban, Video, CheckSquare, FileText, AlertTriangle, Stamp, ArrowRight } from 'lucide-react';

import { ROLE_LABELS } from '@/lib/utils';

import { REVIEW_STATUS_LABELS, VIDEO_STATUS_LABELS } from '@/lib/workflow';



type QueueVideo = {

  id: string;

  filename: string;

  status: string;

  reviewStatus: string;

  engineerApproved: boolean;

  aiConfidence: number | null;

  project: { name: string };

  intersection: { name: string };

  qaFlags: unknown[];

};



export function DashboardClient({ userRole }: { userRole: string }) {

  const { toast } = useToast();

  const [data, setData] = useState<{

    stats: {

      projectCount: number;

      videoCount: number;

      pendingReview: number;

      awaitingApproval: number;

      approvedVideos: number;

      reports: number;

      qaFlags: number;

      reportsAwaitingApproval: number;

    };

    recentProjects: Array<{ id: string; name: string; municipality: { name: string }; _count: { videos: number } }>;

    reviewQueue: QueueVideo[];

    engineerApprovalQueue: QueueVideo[];

  } | null>(null);



  const canApprove = ['OWNER', 'ADMIN', 'ENGINEER'].includes(userRole);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDashboard = () => {
    setLoading(true);
    setError('');
    fetch('/api/dashboard')
      .then((r) => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then(setData)
      .catch(() => {
        const msg = 'Could not load dashboard. Refresh or sign in again.';
        setError(msg);
        toast(msg, 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (error) {
    return (
      <div className="space-y-3">
        <p className="text-red-600 text-sm">{error}</p>
        <Button size="sm" variant="secondary" onClick={loadDashboard} disabled={loading}>
          Retry
        </Button>
      </div>
    );
  }

  if (!data || loading) return <div className="text-slate-500">Loading dashboard...</div>;



  const nextStepCard = canApprove

    ? {

        title: 'Engineer sign-off needed',

        body: `${data.stats.awaitingApproval} video(s) have processed counts awaiting your approval before municipal export.`,

        href: '/review?tab=approval',

        cta: 'Open Approval Queue',

        icon: Stamp,

      }

    : {

        title: 'Your next step',

        body: data.stats.pendingReview > 0

          ? `${data.stats.pendingReview} video(s) need QA review — check flags and correct counts.`

          : data.stats.videoCount === 0

            ? 'Create a project and upload your first intersection video.'

            : 'Process uploaded videos, then open QA Review when counts are ready.',

        href: data.stats.pendingReview > 0 ? '/review' : data.stats.videoCount === 0 ? '/projects/new' : '/videos',

        cta: data.stats.pendingReview > 0 ? 'Start QA Review' : data.stats.videoCount === 0 ? 'New Project' : 'View Videos',

        icon: canApprove ? Stamp : CheckSquare,

      };



  const NextIcon = nextStepCard.icon;



  return (

    <div className="space-y-6">

      <div>

        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>

        <p className="text-slate-500">

          Signed in as {ROLE_LABELS[userRole] ?? userRole} · Ontario consultant workflow: Scope → Field → TMC → QA → P.Eng. → Deliverables → Report

        </p>

      </div>



      <Card className="border-primary-200 bg-primary-50/50">

        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5">

          <div className="flex items-start gap-3">

            <div className="rounded-lg bg-primary-100 p-2">

              <NextIcon className="h-6 w-6 text-primary-800" />

            </div>

            <div>

              <p className="font-semibold text-slate-900">{nextStepCard.title}</p>

              <p className="text-sm text-slate-600 mt-1">{nextStepCard.body}</p>

            </div>

          </div>

          <Link href={nextStepCard.href}>

            <Button>{nextStepCard.cta} <ArrowRight className="ml-2 h-4 w-4" /></Button>

          </Link>

        </CardContent>

      </Card>



      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">

        <Link href="/projects"><StatCard title="Projects" value={data.stats.projectCount} icon={<FolderKanban className="h-5 w-5" />} /></Link>

        <Link href="/videos"><StatCard title="Videos" value={data.stats.videoCount} icon={<Video className="h-5 w-5" />} /></Link>

        <Link href="/review"><StatCard title="Pending QA" value={data.stats.pendingReview} icon={<CheckSquare className="h-5 w-5" />} /></Link>

        <Link href="/review?tab=approval"><StatCard title="Awaiting Approval" value={data.stats.awaitingApproval} icon={<Stamp className="h-5 w-5" />} /></Link>

        <Link href="/videos"><StatCard title="Approved" value={data.stats.approvedVideos} icon={<CheckSquare className="h-5 w-5" />} /></Link>

        <Link href="/reports"><StatCard title="Reports" value={data.stats.reports} icon={<FileText className="h-5 w-5" />} /></Link>

      </div>



      {data.stats.qaFlags > 0 && (

        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">

          <AlertTriangle className="h-4 w-4 shrink-0" />

          <span>{data.stats.qaFlags} unresolved QA flag(s) — review before engineer sign-off.</span>

          <Link href="/review" className="ml-auto font-medium underline">Review now</Link>

        </div>

      )}



      <div className="grid gap-6 lg:grid-cols-2">

        <Card>

          <CardHeader className="flex flex-row items-center justify-between">

            <CardTitle>{canApprove ? 'Engineer Approval Queue' : 'QA Review Queue'}</CardTitle>

            <Link href={canApprove ? '/review?tab=approval' : '/review'} className="text-sm text-primary-800 hover:underline">View all</Link>

          </CardHeader>

          <CardContent>

            {(canApprove ? data.engineerApprovalQueue : data.reviewQueue).length === 0 ? (

              <div className="py-6 text-center">

                <CheckSquare className="mx-auto h-10 w-10 text-slate-300 mb-2" />

                <p className="text-sm text-slate-500">No videos in queue</p>

                <Link href="/videos" className="text-sm text-primary-800 hover:underline mt-1 inline-block">Browse videos</Link>

              </div>

            ) : (

              <div className="space-y-3">

                {(canApprove ? data.engineerApprovalQueue : data.reviewQueue).map((v) => (

                  <Link key={v.id} href={`/review/${v.id}`} className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50">

                    <div className="flex items-center justify-between gap-2">

                      <div className="min-w-0">

                        <p className="font-medium text-slate-900 truncate">{v.intersection.name}</p>

                        <p className="text-xs text-slate-500 truncate">{v.project.name} · {v.filename}</p>

                      </div>

                      <div className="flex shrink-0 flex-wrap justify-end gap-1">

                        <Badge variant="default">{VIDEO_STATUS_LABELS[v.status] ?? v.status}</Badge>

                        <Badge variant={v.engineerApproved ? 'success' : 'warning'}>

                          {v.engineerApproved ? 'Approved' : (REVIEW_STATUS_LABELS[v.reviewStatus] ?? v.reviewStatus)}

                        </Badge>

                        {v.aiConfidence != null && <Badge variant="info">{Math.round(v.aiConfidence * 100)}%</Badge>}

                        {v.qaFlags.length > 0 && <Badge variant="danger">{v.qaFlags.length} flags</Badge>}

                      </div>

                    </div>

                    <p className="text-xs text-primary-700 mt-2 font-medium">

                      {canApprove ? 'Review & approve counts →' : 'Open QA review →'}

                    </p>

                  </Link>

                ))}

              </div>

            )}

          </CardContent>

        </Card>



        <Card>

          <CardHeader><CardTitle>Recent Projects</CardTitle></CardHeader>

          <CardContent>

            {data.recentProjects.length === 0 ? (

              <p className="text-sm text-slate-500">No projects yet. <Link href="/projects/new" className="text-primary-800 underline">Create one</Link></p>

            ) : (

              <div className="space-y-3">

                {data.recentProjects.map((p) => (

                  <Link key={p.id} href={`/projects/${p.id}`} className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50">

                    <p className="font-medium text-slate-900">{p.name}</p>

                    <p className="text-xs text-slate-500">{p.municipality.name} · {p._count.videos} videos</p>

                  </Link>

                ))}

              </div>

            )}

          </CardContent>

        </Card>

      </div>



      {canApprove && data.stats.reportsAwaitingApproval > 0 && (

        <Card className="border-amber-200">

          <CardContent className="flex items-center justify-between py-4">

            <p className="text-sm">{data.stats.reportsAwaitingApproval} traffic study report(s) awaiting engineer approval.</p>

            <Link href="/reports"><Button size="sm" variant="secondary">Review Reports</Button></Link>

          </CardContent>

        </Card>

      )}

    </div>

  );

}

