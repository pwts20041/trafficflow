'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import {
  MOVEMENT_LABELS,
  TMC_VEHICLE_MOVEMENTS,
  TMC_TABLE_HEADERS,
} from '@/lib/utils';
import type { BenchmarkResult } from '@/lib/benchmark';
import {
  ACCURACY_TIERS,
  APE_MOVEMENT_PASS_PCT,
  APE_TOTAL_PASS_PCT,
  GEH_PASS_THRESHOLD,
} from '@/lib/benchmark';

const MOVEMENTS = [...TMC_VEHICLE_MOVEMENTS];

const DEFAULT_AI: Record<string, number> = {
  NB_THROUGH: 45, SB_THROUGH: 38, EB_LEFT: 12, EB_THROUGH: 68, WB_THROUGH: 52,
};
const DEFAULT_HUMAN: Record<string, number> = {
  NB_THROUGH: 47, SB_THROUGH: 36, EB_LEFT: 13, EB_THROUGH: 70, WB_THROUGH: 50,
};

function gradeVariant(grade: string): 'default' | 'success' | 'warning' | 'danger' | 'info' {
  if (grade === 'COMMERCIAL') return 'success';
  if (grade === 'PILOT') return 'info';
  if (grade === 'INTERNAL') return 'warning';
  return 'danger';
}

export function BenchmarkClient() {
  const { toast } = useToast();
  const [results, setResults] = useState<BenchmarkResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiCounts, setAiCounts] = useState<Record<string, number>>(DEFAULT_AI);
  const [humanCounts, setHumanCounts] = useState<Record<string, number>>(DEFAULT_HUMAN);

  async function runBenchmark() {
    setLoading(true);
    try {
      const res = await fetch('/api/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiCounts,
          humanCounts,
          weather: 'Clear',
          cameraAngle: 'Elevated',
          intersectionType: 'FOUR_LEG',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Benchmark failed');
      setResults(data);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Benchmark failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  const s = results?.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Accuracy Benchmark</h1>
        <p className="mt-1 text-slate-500">
          Validate AI turning movement counts against engineer-approved ground truth using
          GEH, MAPE/WMAPE, and TrafficFlow AI V1 grade targets.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Count Comparison Input</CardTitle>
          <p className="text-sm text-slate-500">
            Enter 15-minute or peak-hour volumes by movement (Ontario UTDF codes). Ground truth
            must be human-approved manual or verified count sheets.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <p className="font-medium mb-3 text-primary-800">AI Counts</p>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
                {MOVEMENTS.map((m) => (
                  <div key={m} className="flex items-center gap-2">
                    <Label className="w-14 mb-0 text-xs font-mono">{TMC_TABLE_HEADERS[m]}</Label>
                    <span className="text-xs text-slate-400 w-24 truncate hidden sm:inline">
                      {MOVEMENT_LABELS[m]}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      className="w-20 ml-auto"
                      value={aiCounts[m] ?? 0}
                      onChange={(e) =>
                        setAiCounts({ ...aiCounts, [m]: parseInt(e.target.value, 10) || 0 })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="font-medium mb-3 text-primary-800">Human Ground Truth</p>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
                {MOVEMENTS.map((m) => (
                  <div key={m} className="flex items-center gap-2">
                    <Label className="w-14 mb-0 text-xs font-mono">{TMC_TABLE_HEADERS[m]}</Label>
                    <span className="text-xs text-slate-400 w-24 truncate hidden sm:inline">
                      {MOVEMENT_LABELS[m]}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      className="w-20 ml-auto"
                      value={humanCounts[m] ?? 0}
                      onChange={(e) =>
                        setHumanCounts({ ...humanCounts, [m]: parseInt(e.target.value, 10) || 0 })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <Button className="mt-6" onClick={runBenchmark} disabled={loading}>
            {loading ? 'Running…' : 'Run Industrial Benchmark'}
          </Button>
        </CardContent>
      </Card>

      {s && results && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="py-4">
                <p className="text-xs text-slate-500">Overall Accuracy (WMAPE)</p>
                <p className="text-2xl font-bold text-slate-900">{s.overallAccuracy}%</p>
                <Badge variant={gradeVariant(s.grade)} className="mt-2">{s.grade}</Badge>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-4">
                <p className="text-xs text-slate-500">Mean GEH (target ≤ {GEH_PASS_THRESHOLD})</p>
                <p className="text-2xl font-bold text-slate-900">{s.meanGeh}</p>
                <p className="text-xs text-slate-400 mt-1">{s.gehPassCount}/{results.results.length} movements pass</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-4">
                <p className="text-xs text-slate-500">MAPE / WMAPE</p>
                <p className="text-2xl font-bold text-slate-900">{s.mape}% / {s.wmape}%</p>
                <p className="text-xs text-slate-400 mt-1">Total vol. error target ≤ {APE_TOTAL_PASS_PCT}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-4">
                <p className="text-xs text-slate-500">Movement Pass Rate</p>
                <p className="text-2xl font-bold text-slate-900">{s.movementPassRate}%</p>
                <p className="text-xs text-slate-400 mt-1">GEH + APE ≤ {APE_MOVEMENT_PASS_PCT}% each</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>V1 Grade Targets</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Badge variant={s.meetsInternal ? 'success' : 'default'}>
                Internal ≥ {ACCURACY_TIERS.INTERNAL}% {s.meetsInternal ? '✓' : '✗'}
              </Badge>
              <Badge variant={s.meetsPilot ? 'success' : 'default'}>
                Pilot ≥ {ACCURACY_TIERS.PILOT}% {s.meetsPilot ? '✓' : '✗'}
              </Badge>
              <Badge variant={s.meetsCommercial ? 'success' : 'default'}>
                Commercial ≥ {ACCURACY_TIERS.COMMERCIAL}% {s.meetsCommercial ? '✓' : '✗'}
              </Badge>
              <Badge variant={s.totalVolumePass ? 'success' : 'warning'}>
                Total volume ±{APE_TOTAL_PASS_PCT}% {s.totalVolumePass ? '✓' : '✗'}
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Per-Movement Results</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-2 text-left">Code</th>
                    <th className="p-2 text-left">Movement</th>
                    <th className="p-2 text-center">AI</th>
                    <th className="p-2 text-center">Human</th>
                    <th className="p-2 text-center">APE %</th>
                    <th className="p-2 text-center">GEH</th>
                    <th className="p-2 text-center">Accuracy</th>
                    <th className="p-2 text-center">Pass</th>
                  </tr>
                </thead>
                <tbody>
                  {results.results.map((r) => (
                    <tr key={r.movement} className={`border-b ${r.pass ? '' : 'bg-red-50/50'}`}>
                      <td className="p-2 font-mono text-xs">{TMC_TABLE_HEADERS[r.movement] || r.movement}</td>
                      <td className="p-2">{MOVEMENT_LABELS[r.movement] || r.movement}</td>
                      <td className="p-2 text-center">{r.aiCount}</td>
                      <td className="p-2 text-center">{r.humanCount}</td>
                      <td className="p-2 text-center">{r.percentError !== null ? `${r.percentError}%` : 'N/A'}</td>
                      <td className="p-2 text-center">{r.geh}</td>
                      <td className="p-2 text-center font-medium">{r.accuracy}%</td>
                      <td className="p-2 text-center">
                        <Badge variant={r.pass ? 'success' : 'danger'}>{r.pass ? 'Pass' : 'Fail'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-slate-50 font-medium">
                    <td className="p-2" colSpan={2}>Total</td>
                    <td className="p-2 text-center">{s.totalAiVolume}</td>
                    <td className="p-2 text-center">{s.totalHumanVolume}</td>
                    <td className="p-2 text-center">{s.wmape}%</td>
                    <td className="p-2 text-center">{s.meanGeh}</td>
                    <td className="p-2 text-center">{s.overallAccuracy}%</td>
                    <td className="p-2 text-center">RMSE {s.rmse}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-4 text-xs text-slate-500 space-y-2">
              <p><strong>Methodology:</strong> {results.methodology}</p>
              <p><strong>References:</strong> {results.references.join(' · ')}</p>
              <p>
                <strong>Pass criteria:</strong> GEH ≤ {GEH_PASS_THRESHOLD} per movement (FHWA/DfT model validation);
                APE ≤ {APE_MOVEMENT_PASS_PCT}% per movement (ITE manual count QA);
                overall grade from volume-weighted accuracy (100 − WMAPE).
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
