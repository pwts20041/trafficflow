'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/card';
import { ROLE_LABELS } from '@/lib/utils';
import { AI_MODEL_PRESETS, AI_MODEL_PRESET_KEYS, type AiModelPreset } from '@/lib/ai-model-presets';
import { INVITE_ROLES, ROLE_DESCRIPTIONS } from '@/lib/team-guards';

type TeamUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  projectCount: number;
  isSelf: boolean;
};

type Invite = { id: string; email: string; role: string; expiresAt: string };

const ASSIGNABLE_BY_OWNER = ['ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER'];
const ASSIGNABLE_BY_ADMIN = ['ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER'];

export function TeamClient({ userRole }: { userRole: string }) {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('ANALYST');
  const [inviteUrl, setInviteUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiModelPreset, setAiModelPreset] = useState<AiModelPreset>('auto');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const isOwner = userRole === 'OWNER';
  const assignableRoles = isOwner ? ASSIGNABLE_BY_OWNER : ASSIGNABLE_BY_ADMIN;

  function refresh() {
    fetch('/api/team').then((r) => r.json()).then((data) => setUsers(Array.isArray(data) ? data : []));
    fetch('/api/team/invite').then((r) => r.json()).then((data) => setInvites(Array.isArray(data) ? data : []));
    fetch('/api/org/settings')
      .then((r) => r.json())
      .then((data) => {
        if (data.aiModelPreset) setAiModelPreset(data.aiModelPreset);
      })
      .catch(() => {});
  }

  useEffect(() => { refresh(); }, []);

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInviteUrl('');
    const res = await fetch('/api/team/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Invite failed');
    } else {
      setInviteUrl(data.inviteUrl);
      setEmail('');
      refresh();
    }
    setLoading(false);
  }

  async function saveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsMessage('');
    const res = await fetch('/api/org/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aiModelPreset }),
    });
    const data = await res.json();
    setSettingsMessage(res.ok ? 'Counting quality saved.' : (data.error || 'Could not save setting'));
    setSettingsSaving(false);
  }

  async function updateUser(id: string, payload: { role?: string; status?: string }) {
    setActionError('');
    const res = await fetch(`/api/team/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionError(data.error || 'Update failed');
      return;
    }
    refresh();
  }

  async function revokeInvite(id: string) {
    if (!window.confirm('Revoke this invite?')) return;
    setActionError('');
    const res = await fetch(`/api/team/invite/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setActionError(data.error || 'Could not revoke invite');
      return;
    }
    refresh();
  }

  function canManageUser(target: TeamUser) {
    if (target.isSelf) return false;
    if (target.role === 'OWNER' && !isOwner) return false;
    return true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Team & access</h1>
        <p className="text-slate-500 mt-1">
          Organization roles control platform permissions. Assign study leads on each{' '}
          <Link href="/projects" className="text-primary-700 underline">project page</Link>.
        </p>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</div>
      )}

      <Card>
        <CardContent className="py-4 space-y-3">
          <h2 className="font-medium">AI counting quality</h2>
          <form onSubmit={saveAiSettings} className="flex flex-wrap gap-3 items-end">
            <div className="min-w-[240px]">
              <Label>Quality preset</Label>
              <Select
                value={aiModelPreset}
                onChange={(e) => setAiModelPreset(e.target.value as AiModelPreset)}
                className="mt-1"
              >
                {AI_MODEL_PRESET_KEYS.map((key) => (
                  <option key={key} value={key}>{AI_MODEL_PRESETS[key].label}</option>
                ))}
              </Select>
            </div>
            <Button type="submit" disabled={settingsSaving}>
              {settingsSaving ? 'Saving...' : 'Save'}
            </Button>
          </form>
          {settingsMessage && (
            <p className={`text-sm ${settingsMessage.includes('saved') ? 'text-emerald-700' : 'text-red-600'}`}>
              {settingsMessage}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-4 space-y-3">
          <h2 className="font-medium">Invite team member</h2>
          <p className="text-xs text-slate-500">New members get an org-wide role. Assign them to projects after they join.</p>
          <form onSubmit={sendInvite} className="flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-[200px]">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1" />
            </div>
            <div className="min-w-[160px]">
              <Label>Org role</Label>
              <Select value={role} onChange={(e) => setRole(e.target.value)} className="mt-1">
                {INVITE_ROLES.filter((r) => assignableRoles.includes(r)).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r] || r}</option>
                ))}
              </Select>
            </div>
            <Button type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send invite'}</Button>
          </form>
          <p className="text-xs text-slate-400">{ROLE_DESCRIPTIONS[role]}</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {inviteUrl && (
            <p className="text-sm text-emerald-800 bg-emerald-50 rounded-lg p-3 break-all">
              Invite link (valid 7 days): <a href={inviteUrl} className="underline">{inviteUrl}</a>
            </p>
          )}
        </CardContent>
      </Card>

      {invites.length > 0 && (
        <Card>
          <CardContent className="py-4 space-y-2">
            <h2 className="font-medium">Pending invites</h2>
            {invites.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-slate-600">
                  {i.email} · {ROLE_LABELS[i.role] || i.role} · expires {new Date(i.expiresAt).toLocaleDateString()}
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={() => revokeInvite(i.id)}>
                  Revoke
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="py-4 space-y-3">
          <h2 className="font-medium">Organization members</h2>
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    {u.name}
                    {u.isSelf && <span className="text-slate-400 font-normal"> (you)</span>}
                  </p>
                  <p className="text-sm text-slate-500 truncate">{u.email}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {u.projectCount} project assignment{u.projectCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {u.status === 'SUSPENDED' && (
                    <Badge variant="warning">Suspended</Badge>
                  )}
                  {canManageUser(u) && u.role !== 'OWNER' ? (
                    <Select
                      value={u.role}
                      onChange={(e) => updateUser(u.id, { role: e.target.value })}
                      className="text-sm min-w-[130px]"
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r] || r}</option>
                      ))}
                    </Select>
                  ) : (
                    <Badge>{ROLE_LABELS[u.role] || u.role}</Badge>
                  )}
                  {canManageUser(u) && (
                    u.status === 'ACTIVE' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-amber-700"
                        onClick={() => {
                          if (window.confirm(`Suspend ${u.name}? They will be logged out and cannot sign in.`)) {
                            void updateUser(u.id, { status: 'SUSPENDED' });
                          }
                        }}
                      >
                        Suspend
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-emerald-700"
                        onClick={() => updateUser(u.id, { status: 'ACTIVE' })}
                      >
                        Reactivate
                      </Button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
