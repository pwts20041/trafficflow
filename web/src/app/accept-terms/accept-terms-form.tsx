'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { LEGAL_DISCLAIMER } from '@/lib/utils';

export function AcceptTermsForm() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accepted) {
      setError('Please check the box to continue.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/accept-terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: true }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not save your acceptance. Try again.');
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again shortly.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle className="text-primary-800">Terms &amp; conditions</CardTitle>
        <CardDescription>Please review and accept before using TrafficFlow AI.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">{LEGAL_DISCLAIMER}</p>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => {
                setAccepted(e.target.checked);
                if (e.target.checked) setError('');
              }}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-700 focus:ring-primary-600"
            />
            <span className="text-sm text-slate-700">
              I have read and agree to these terms. I understand that AI outputs are draft materials requiring
              professional review before submission.
            </span>
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading || !accepted}>
            {loading ? 'Saving…' : 'Continue to platform'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
