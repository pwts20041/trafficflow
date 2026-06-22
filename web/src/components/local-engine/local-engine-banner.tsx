'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { canUpload } from '@/lib/permissions';
import type { UserRole } from '@prisma/client';

const LOCAL_ENGINE_URL = process.env.NEXT_PUBLIC_LOCAL_ENGINE_URL || '';

export type LocalEngineStatus = {
  agent: boolean;
  aiRunning: boolean;
  workerRunning: boolean;
  ready: boolean;
  inference?: {
    gpuName?: string;
    model?: string;
    active?: string;
  };
};

async function fetchStatus(): Promise<LocalEngineStatus | null> {
  if (!LOCAL_ENGINE_URL) return null;
  try {
    const res = await fetch(`${LOCAL_ENGINE_URL}/status`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export function LocalEngineBanner({ userRole }: { userRole: string }) {
  const enabled = Boolean(LOCAL_ENGINE_URL) && canUpload(userRole as UserRole);
  const [status, setStatus] = useState<LocalEngineStatus | null>(null);
  const [agentDown, setAgentDown] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const s = await fetchStatus();
    if (!s) {
      setAgentDown(true);
      setStatus(null);
      return;
    }
    setAgentDown(false);
    setStatus(s);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const id = setInterval(refresh, 8000);
    return () => clearInterval(id);
  }, [enabled, refresh]);

  async function startEngine() {
    if (!LOCAL_ENGINE_URL) return;
    setStarting(true);
    setError('');
    try {
      const res = await fetch(`${LOCAL_ENGINE_URL}/start`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || data.error || 'Could not start counting engine');
        setStarting(false);
        return;
      }
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const s = await fetchStatus();
        if (s?.ready) {
          setStatus(s);
          setAgentDown(false);
          setStarting(false);
          return;
        }
      }
      setError('Engine is starting — wait a moment and refresh the page.');
    } catch {
      setError('Local helper not reachable. Run setup.bat once on this PC.');
    }
    setStarting(false);
    refresh();
  }

  if (!enabled) return null;

  if (status?.ready) {
    const gpu = status.inference?.gpuName;
    return (
      <div className="border-b border-emerald-200 bg-emerald-50 px-6 py-2 text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-2">
        <span>
          Counting engine ready
          {gpu ? ` · GPU: ${gpu}` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="border-b border-amber-300 bg-amber-50 px-6 py-3 text-sm text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Local counting engine is off</p>
          <p className="text-xs text-amber-800 mt-0.5">
            {agentDown
              ? 'Run setup.bat once on this PC, then use the button below (no start.bat needed).'
              : 'Click once before uploading or running AI counts on this laptop.'}
          </p>
        </div>
        <Button type="button" size="sm" disabled={starting} onClick={() => void startEngine()}>
          {starting ? 'Starting…' : 'Start counting engine'}
        </Button>
      </div>
      {error && <p className="text-xs text-red-700 mt-2">{error}</p>}
    </div>
  );
}
