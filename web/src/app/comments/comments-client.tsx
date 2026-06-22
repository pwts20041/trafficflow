'use client';

import { useEffect, useState } from 'react';
import { downloadStoredFile } from '@/lib/download-client';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Badge, Textarea, Label, Select } from '@/components/ui/card';

export function CommentsClient({ defaultProjectId }: { defaultProjectId?: string }) {
  const { toast } = useToast();
  const [comments, setComments] = useState<Array<{
    id: string; commentText: string; status: string; draftResponse: string | null;
    dataChecklist: unknown; missingInfo: unknown;
    project: { name: string; municipality: { name: string } };
  }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    fetch('/api/comments').then((r) => r.json()).then(setComments);
    fetch('/api/projects').then((r) => r.json()).then(setProjects);
  }, []);

  async function submitComment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await fetch('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: form.get('projectId') || defaultProjectId,
        commentText: form.get('commentText'),
        sourceDocument: form.get('sourceDocument'),
        generateResponse: true,
      }),
    });
    setShowForm(false);
    fetch('/api/comments').then((r) => r.json()).then(setComments);
  }

  async function exportResponse(commentId: string) {
    try {
      const res = await fetch('/api/comments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, status: 'RESPONDED', exportDocx: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Export failed');
      if (data.exportFile) {
        await downloadStoredFile(data.exportFile.id, data.exportFile.filename, { byId: true });
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between">
        <div><h1 className="text-2xl font-bold">Municipal Comment Response</h1><p className="text-slate-500">AI-assisted response drafting with engineer verification</p></div>
        <Button onClick={() => setShowForm(!showForm)}>Add Comment</Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle>Upload Municipal Comment</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitComment} className="space-y-4">
              <div><Label>Project</Label>
                <Select name="projectId" defaultValue={defaultProjectId}>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </div>
              <div><Label>Comment Text</Label><Textarea name="commentText" rows={4} required placeholder="Please justify trip generation rate..." /></div>
              <div><Label>Source Document</Label><input name="sourceDocument" className="w-full rounded-lg border px-3 py-2 text-sm" placeholder="Municipal letter dated..." /></div>
              <Button type="submit">Generate Draft Response</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {comments.map((c) => (
        <Card key={c.id}>
          <CardHeader className="flex justify-between">
            <div><CardTitle>{c.project.name}</CardTitle><p className="text-sm text-slate-500">{c.project.municipality.name}</p></div>
            <Badge>{c.status}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div><p className="font-medium text-sm">Original Comment</p><p className="text-sm bg-slate-50 p-3 rounded">{c.commentText}</p></div>
            {c.draftResponse && (
              <div><p className="font-medium text-sm">Draft Response</p><p className="text-sm bg-blue-50 p-3 rounded whitespace-pre-wrap">{c.draftResponse}</p></div>
            )}
            {(c.dataChecklist as string[])?.length > 0 && (
              <div><p className="font-medium text-sm">Data Checklist</p>
                <ul className="list-disc list-inside text-sm">{(c.dataChecklist as string[]).map((item, i) => <li key={i}>{item}</li>)}</ul>
              </div>
            )}
            <Button size="sm" onClick={() => exportResponse(c.id)}>Export Response (Word)</Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
