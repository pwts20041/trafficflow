'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input, Label, Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function AcceptInviteClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [invite, setInvite] = useState<{ email: string; organizationName: string; role: string } | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/auth/invite/${token}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.email) setInvite(data);
        else setError(data.error || 'Invalid invite');
      })
      .catch(() => setError('Could not load invite'));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const res = await fetch('/api/auth/accept-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, name, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Registration failed');
      setLoading(false);
      return;
    }
    router.push('/dashboard');
    router.refresh();
  }

  if (!token) {
    return <div className="min-h-screen flex items-center justify-center p-4 text-slate-600">Missing invite token.</div>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Join {invite?.organizationName || 'TrafficFlow'}</CardTitle>
          <CardDescription>Create your account to access the study platform.</CardDescription>
        </CardHeader>
        <CardContent>
          {!invite && !error && <p className="text-sm text-slate-500">Loading invite...</p>}
          {error && !invite && <p className="text-sm text-red-600">{error}</p>}
          {invite && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label>Email</Label>
                <Input value={invite.email} disabled className="mt-1 bg-slate-50" />
              </div>
              <div>
                <Label>Your name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label>Password (min 8 characters)</Label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} className="mt-1" />
              </div>
              <p className="text-xs text-slate-500">Role: {invite.role.replace('_', ' ')}</p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Creating account...' : 'Create account'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
