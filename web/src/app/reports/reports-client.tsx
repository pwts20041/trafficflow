'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Badge, Textarea } from '@/components/ui/card';
import { REPORT_TYPE_LABELS } from '@/lib/utils';
import { REPORT_STATUS_LABELS } from '@/lib/workflow';

export function ReportsClient({ userRole }: { userRole: string }) {
  const [reports, setReports] = useState<Array<{
    id: string; title: string; status: string; reportType: string;
    project: { name: string };
    sections: Array<{ id: string; title: string; content: string; orderIndex: number }>;
  }>>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [sections, setSections] = useState<Array<{ id: string; content: string }>>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/reports').then((r) => r.json()).then(setReports);
  }, []);

  async function saveReport(reportId: string, status?: string) {
    setMessage('');
    const res = await fetch('/api/reports', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId, status, sections: editing === reportId ? sections : undefined }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Update failed');
      return;
    }
    setEditing(null);
    fetch('/api/reports').then((r) => r.json()).then(setReports);
  }

  const canApprove = ['OWNER', 'ADMIN', 'ENGINEER'].includes(userRole);
  const canEdit = ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST'].includes(userRole);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Report Generator</h1>
        <p className="text-slate-500">Draft → Submit for review → Engineer approval → Lock for submission</p>
      </div>

      {message && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{message}</div>
      )}

      {reports.map((r) => (
        <Card key={r.id}>
          <CardHeader className="flex flex-row justify-between flex-wrap gap-3">
            <div>
              <CardTitle>{r.title}</CardTitle>
              <p className="text-sm text-slate-500">{r.project.name} · {REPORT_TYPE_LABELS[r.reportType]}</p>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              <Badge variant={r.status === 'APPROVED' || r.status === 'LOCKED' ? 'success' : 'warning'}>
                {REPORT_STATUS_LABELS[r.status] ?? r.status}
              </Badge>
              {canEdit && r.status === 'DRAFT' && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(r.id); setSections(r.sections.map((s) => ({ id: s.id, content: s.content }))); }}>
                    {editing === r.id ? 'Editing' : 'Edit Draft'}
                  </Button>
                  <Button size="sm" onClick={() => saveReport(r.id, 'IN_REVIEW')}>Submit for Engineer Review</Button>
                </>
              )}
              {canEdit && r.status === 'IN_REVIEW' && canApprove && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(r.id); setSections(r.sections.map((s) => ({ id: s.id, content: s.content }))); }}>Edit</Button>
                  <Button size="sm" onClick={() => saveReport(r.id, 'APPROVED')}>Approve Report</Button>
                  <Button size="sm" variant="secondary" onClick={() => saveReport(r.id, 'LOCKED')}>Lock for Submission</Button>
                </>
              )}
              {canApprove && r.status === 'APPROVED' && (
                <Button size="sm" variant="secondary" onClick={() => saveReport(r.id, 'LOCKED')}>Lock for Submission</Button>
              )}
            </div>
          </CardHeader>
          {editing === r.id && (
            <CardContent className="space-y-4">
              {r.sections.sort((a, b) => a.orderIndex - b.orderIndex).map((s) => (
                <div key={s.id}>
                  <p className="font-medium mb-1">{s.title}</p>
                  <Textarea
                    rows={4}
                    value={sections.find((x) => x.id === s.id)?.content ?? s.content}
                    onChange={(e) => setSections(sections.map((x) => x.id === s.id ? { ...x, content: e.target.value } : x))}
                  />
                </div>
              ))}
              <Button onClick={() => saveReport(r.id)}>Save Draft</Button>
            </CardContent>
          )}
        </Card>
      ))}
      {reports.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-slate-500">
            No reports yet. Generate a draft from a{' '}
            <Link href="/projects" className="text-primary-800 underline">project page</Link>.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
