'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/utils';

export function AuditClient() {
  const [logs, setLogs] = useState<Array<{
    id: string; action: string; entityType: string; entityId: string | null;
    createdAt: string; user: { name: string } | null; project: { name: string } | null;
    details: unknown;
  }>>([]);

  useEffect(() => {
    fetch('/api/audit').then((r) => r.json()).then(setLogs);
  }, []);

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold">Audit Trail</h1><p className="text-slate-500">Complete history of actions for compliance</p></div>
      <div className="space-y-2">
        {logs.map((log) => (
          <Card key={log.id}>
            <CardContent className="py-3 flex justify-between text-sm">
              <div>
                <span className="font-medium">{log.action}</span>
                <span className="text-slate-500"> · {log.entityType}</span>
                {log.project && <span className="text-slate-400"> · {log.project.name}</span>}
              </div>
              <div className="text-right text-slate-500">
                <p>{log.user?.name || 'System'}</p>
                <p className="text-xs">{formatDateTime(log.createdAt)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
