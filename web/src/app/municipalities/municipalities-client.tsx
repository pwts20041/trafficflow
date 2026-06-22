'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';
import { MUNICIPALITY_DISCLAIMER, REPORT_TYPE_LABELS } from '@/lib/utils';
import { OTM_BOOK12, PEO_SIGNOFF } from '@/lib/canada-municipal';

type MunicipalityRecord = {
  id: string;
  name: string;
  region: string;
  province: string;
  reportTypes: string[];
  requiredStudyPeriods: { amPeak?: string; pmPeak?: string; saturdayPeak?: string } | null;
  countAgeRules: { maxAgeMonths?: number; preferredAgeMonths?: number } | null;
  requiredModes: string[];
  submissionChecklist: string[];
  activeTransportReqs: { pedCounts?: boolean; bikeCounts?: boolean } | null;
};

export function MunicipalitiesClient() {
  const [municipalities, setMunicipalities] = useState<MunicipalityRecord[]>([]);

  useEffect(() => {
    fetch('/api/municipalities').then((r) => r.json()).then(setMunicipalities);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Ontario Municipality Profiles</h1>
        <p className="text-slate-500">{MUNICIPALITY_DISCLAIMER}</p>
        <p className="text-xs text-slate-400 mt-2">{OTM_BOOK12} · {PEO_SIGNOFF}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {municipalities.map((m) => (
          <Card key={m.id}>
            <CardHeader>
              <div className="flex justify-between items-start gap-2">
                <CardTitle>{m.name}</CardTitle>
                <Badge>{m.region} · {m.province}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="font-medium text-slate-800 mb-1">Required Study Periods</p>
                <ul className="text-slate-600 space-y-1 text-xs">
                  <li>AM Peak: {m.requiredStudyPeriods?.amPeak ?? '7:00–9:00'}</li>
                  <li>PM Peak: {m.requiredStudyPeriods?.pmPeak ?? '16:00–18:00'}</li>
                  <li>Saturday: {m.requiredStudyPeriods?.saturdayPeak ?? '12:00–14:00'}</li>
                </ul>
              </div>
              <div>
                <p className="font-medium text-slate-800 mb-1">Count Program</p>
                <div className="flex flex-wrap gap-1">
                  {m.requiredModes.map((mode) => (
                    <Badge key={mode} variant="info">{mode}</Badge>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Count age: prefer ≤{m.countAgeRules?.preferredAgeMonths ?? 12} mo, max {m.countAgeRules?.maxAgeMonths ?? 24} mo
                </p>
                {(m.activeTransportReqs?.pedCounts || m.activeTransportReqs?.bikeCounts) && (
                  <p className="text-xs text-slate-500">Active transportation counts required where applicable</p>
                )}
              </div>
              <div>
                <p className="font-medium text-slate-800 mb-1">Accepted Report Types</p>
                <div className="flex flex-wrap gap-1">
                  {m.reportTypes.slice(0, 4).map((rt) => (
                    <Badge key={rt} variant="default">{REPORT_TYPE_LABELS[rt]?.split(' ')[0] ?? rt}</Badge>
                  ))}
                  {m.reportTypes.length > 4 && <Badge variant="default">+{m.reportTypes.length - 4}</Badge>}
                </div>
              </div>
              <div>
                <p className="font-medium text-slate-800 mb-1">Submission Checklist</p>
                <ul className="space-y-1">
                  {(m.submissionChecklist || []).map((item, i) => (
                    <li key={i} className="text-xs text-slate-600 flex gap-2">
                      <span className="text-slate-400">☐</span>{item}
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
