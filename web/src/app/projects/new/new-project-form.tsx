'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ONTARIO_REPORT_TYPES } from '@/lib/canada-municipal';
import { REPORT_TYPE_LABELS } from '@/lib/utils';

export function NewProjectForm() {
  const router = useRouter();
  const [municipalities, setMunicipalities] = useState<Array<{ id: string; name: string; region: string }>>([]);
  const [municipalityId, setMunicipalityId] = useState('');
  const [region, setRegion] = useState('');
  const [reportType, setReportType] = useState('TRAFFIC_IMPACT_STUDY');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/municipalities').then((r) => r.json()).then(setMunicipalities);
  }, []);

  const selectedMuni = municipalities.find((m) => m.id === municipalityId);
  const reportInfo = ONTARIO_REPORT_TYPES[reportType];

  useEffect(() => {
    if (selectedMuni) setRegion(selectedMuni.region);
  }, [selectedMuni]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const form = new FormData(e.currentTarget);
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.get('name'),
        clientName: form.get('clientName'),
        siteAddress: form.get('siteAddress'),
        municipalityId: form.get('municipalityId'),
        region: region || form.get('region'),
        developmentType: form.get('developmentType'),
        reportType: form.get('reportType'),
        residentialUnits: parseInt(form.get('residentialUnits') as string) || null,
        commercialGfa: parseFloat(form.get('commercialGfa') as string) || null,
        officeGfa: parseFloat(form.get('officeGfa') as string) || null,
        industrialGfa: parseFloat(form.get('industrialGfa') as string) || null,
      }),
    });
    const project = await res.json();
    if (!res.ok || !project.id) {
      setError(project.error || 'Failed to create project');
      setLoading(false);
      return;
    }
    router.push(`/projects/${project.id}`);
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>New Traffic Study Project</CardTitle>
        <p className="text-sm text-slate-500 mt-1">
          Ontario development application — configure municipality ToR before field counts
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><Label>Project Name</Label><Input name="name" required placeholder="123 Main Street — TIS" /></div>
          <div><Label>Client / Developer</Label><Input name="clientName" required /></div>
          <div><Label>Site Address (Ontario)</Label><Input name="siteAddress" required placeholder="123 Main St, Richmond Hill, ON" /></div>
          <div>
            <Label>Municipality (Receiving Authority)</Label>
            <Select name="municipalityId" required value={municipalityId} onChange={(e) => setMunicipalityId(e.target.value)}>
              <option value="">Select municipality</option>
              {municipalities.map((m) => (
                <option key={m.id} value={m.id}>{m.name} — {m.region} Region, Ontario</option>
              ))}
            </Select>
            {selectedMuni && (
              <p className="text-xs text-slate-500 mt-1">Study periods and checklist will follow {selectedMuni.name} ToR profile</p>
            )}
          </div>
          <div><Label>Upper-Tier Region</Label><Input name="region" value={region} onChange={(e) => setRegion(e.target.value)} required /></div>
          <div>
            <Label>Land Use / Development Type</Label>
            <Select name="developmentType" required>
              {['RESIDENTIAL', 'OFFICE', 'RETAIL', 'INDUSTRIAL', 'MIXED_USE'].map((t) => (
                <option key={t} value={t}>{t.replace('_', ' ')}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Study Type</Label>
            <Select name="reportType" required value={reportType} onChange={(e) => setReportType(e.target.value)}>
              {Object.entries(REPORT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{ONTARIO_REPORT_TYPES[k]?.label ?? label}</option>
              ))}
            </Select>
            {reportInfo && <p className="text-xs text-slate-500 mt-1">{reportInfo.typicalUse}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Residential Units</Label><Input name="residentialUnits" type="number" placeholder="For trip gen" /></div>
            <div><Label>Commercial GFA (m²)</Label><Input name="commercialGfa" type="number" step="0.1" /></div>
            <div><Label>Office GFA (m²)</Label><Input name="officeGfa" type="number" step="0.1" /></div>
            <div><Label>Industrial GFA (m²)</Label><Input name="industrialGfa" type="number" step="0.1" /></div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={loading}>{loading ? 'Creating...' : 'Create Project'}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
