'use client';

import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { INTEGRITY_CODE_LABELS, type IntegrityWarning } from '@/lib/media-integrity';

type Props = {
  warnings: IntegrityWarning[] | null | undefined;
  setupPhotoUrl?: string | null;
  compact?: boolean;
};

export function IntegrityWarningsPanel({ warnings, setupPhotoUrl, compact }: Props) {
  const list = Array.isArray(warnings) ? (warnings as IntegrityWarning[]) : [];
  if (!list.length && !setupPhotoUrl) return null;

  const hasFail = list.some((w) => w.severity === 'fail');

  return (
    <div
      className={`rounded-lg border p-4 space-y-3 ${
        hasFail ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'
      }`}
    >
      <div className="flex items-start gap-2">
        {hasFail ? (
          <ShieldAlert className="h-5 w-5 text-red-700 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        )}
        <div>
          <p className={`text-sm font-medium ${hasFail ? 'text-red-900' : 'text-amber-900'}`}>
            {hasFail ? 'Integrity check failed — review before P.Eng. approval' : 'Integrity review recommended'}
          </p>
          {!compact && (
            <p className="text-xs mt-1 text-slate-600">
              Automated checks on setup attestation, GPS, file metadata, and duplicate detection.
            </p>
          )}
        </div>
      </div>

      {list.length > 0 && (
        <ul className="space-y-2 text-sm">
          {list.map((w) => (
            <li key={w.code} className={w.severity === 'fail' ? 'text-red-800' : 'text-amber-900'}>
              <span className="font-medium">{INTEGRITY_CODE_LABELS[w.code] ?? w.code}:</span> {w.message}
              {w.detail && <span className="block text-xs opacity-80 mt-0.5">{w.detail}</span>}
            </li>
          ))}
        </ul>
      )}

      {setupPhotoUrl && (
        <div>
          <p className="text-xs font-medium text-slate-700 mb-2">Setup attestation photo</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setupPhotoUrl}
            alt="Camera setup at intersection"
            className="max-h-48 rounded-lg border border-slate-200 object-contain bg-white"
          />
        </div>
      )}
    </div>
  );
}
