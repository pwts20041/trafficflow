'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Label, Select } from '@/components/ui/card';

type TeamUser = { id: string; name: string; email: string; role: string };

type Props = {
  projectId: string;
  assignedEngineer?: { id: string; name: string } | null;
  assignedAnalyst?: { id: string; name: string } | null;
  canEdit: boolean;
};

export function ProjectTeamCard({ projectId, assignedEngineer, assignedAnalyst, canEdit }: Props) {
  const [team, setTeam] = useState<TeamUser[]>([]);
  const [engineerId, setEngineerId] = useState(assignedEngineer?.id || '');
  const [analystId, setAnalystId] = useState(assignedAnalyst?.id || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/team/members')
      .then((r) => r.json())
      .then((users) => setTeam(Array.isArray(users) ? users : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setEngineerId(assignedEngineer?.id || '');
    setAnalystId(assignedAnalyst?.id || '');
  }, [assignedEngineer?.id, assignedAnalyst?.id]);

  const engineers = team.filter((u) => ['OWNER', 'ADMIN', 'ENGINEER'].includes(u.role));
  const analysts = team.filter((u) => ['OWNER', 'ADMIN', 'ENGINEER', 'ANALYST'].includes(u.role));

  async function save() {
    setSaving(true);
    setMessage('');
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignedEngineerId: engineerId || null,
        assignedAnalystId: analystId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Failed to save assignments');
    } else {
      setMessage('Team assignments saved');
    }
    setSaving(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Study team</CardTitle>
        <p className="text-xs text-slate-500">
          Project-level assignment — who signs off and who runs QA for this study. Org roles are managed under Team.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label>Assigned P.Eng.</Label>
          {canEdit ? (
            <Select value={engineerId} onChange={(e) => setEngineerId(e.target.value)} className="mt-1">
              <option value="">Not assigned</option>
              {engineers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.role.replace('_', ' ')})</option>
              ))}
            </Select>
          ) : (
            <p className="text-sm mt-1">{assignedEngineer?.name || 'Not assigned'}</p>
          )}
        </div>
        <div>
          <Label>Assigned analyst</Label>
          {canEdit ? (
            <Select value={analystId} onChange={(e) => setAnalystId(e.target.value)} className="mt-1">
              <option value="">Not assigned</option>
              {analysts.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </Select>
          ) : (
            <p className="text-sm mt-1">{assignedAnalyst?.name || 'Not assigned'}</p>
          )}
        </div>
        {canEdit && (
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? 'Saving...' : 'Save assignments'}
          </Button>
        )}
        {message && <p className="text-xs text-slate-600">{message}</p>}
      </CardContent>
    </Card>
  );
}
