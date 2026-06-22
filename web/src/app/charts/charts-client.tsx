'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend } from 'chart.js';
import { MOVEMENT_LABELS } from '@/lib/utils';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

export function ChartsClient() {
  const [videos, setVideos] = useState<Array<{ id: string; filename: string; intersection: { name: string }; countIntervals?: Array<{ startTime: string; movementCounts: Array<{ movement: string; finalCount: number }> }> }>>([]);
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    fetch('/api/videos').then((r) => r.json()).then(async (vids) => {
      const detailed = await Promise.all(
        vids.filter((v: { status: string }) => v.status === 'PROCESSED').slice(0, 10).map(async (v: { id: string }) => {
          return fetch(`/api/videos/${v.id}`).then((r) => r.json());
        })
      );
      setVideos(detailed);
      if (detailed[0]) setSelectedId(detailed[0].id);
    });
  }, []);

  const video = videos.find((v) => v.id === selectedId);
  const intervals = video?.countIntervals || [];

  const barData = {
    labels: intervals.map((i) => new Date(i.startTime).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit' })),
    datasets: [{ label: 'Total Volume', data: intervals.map((i) => i.movementCounts.reduce((s, c) => s + c.finalCount, 0)), backgroundColor: '#3b82f6' }],
  };

  const movementTotals = new Map<string, number>();
  intervals.forEach((i) => i.movementCounts.forEach((c) => movementTotals.set(c.movement, (movementTotals.get(c.movement) || 0) + c.finalCount)));

  const doughnutData = {
    labels: Array.from(movementTotals.keys()).map((m) => MOVEMENT_LABELS[m] || m),
    datasets: [{ data: Array.from(movementTotals.values()), backgroundColor: ['#1e40af', '#3b82f6', '#60a5fa', '#93c5fd', '#2563eb', '#1d4ed8', '#172554', '#0ea5e9', '#06b6d4', '#0891b2', '#0e7490', '#155e75'] }],
  };

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold">Charts & Diagrams</h1><p className="text-slate-500">Turning movement diagrams and volume charts</p></div>
      <select className="rounded-lg border px-3 py-2" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
        {videos.map((v) => <option key={v.id} value={v.id}>{v.intersection?.name} - {v.filename}</option>)}
      </select>
      {video ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>15-Minute Volume Chart</CardTitle></CardHeader><CardContent><Bar data={barData} /></CardContent></Card>
          <Card><CardHeader><CardTitle>Movement Distribution</CardTitle></CardHeader><CardContent><Doughnut data={doughnutData} /></CardContent></Card>
        </div>
      ) : (
        <Card><CardContent className="py-8 text-center text-slate-500">Process a video to view charts</CardContent></Card>
      )}
    </div>
  );
}
