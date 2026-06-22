/** Plain-language QA flag types for Ontario traffic count review. */

export const QA_FLAG_LABELS: Record<string, { title: string; explanation: string }> = {
  OCCLUSION: {
    title: 'Vehicle occlusion',
    explanation: 'A truck, bus, or queue blocked the camera view. Counts for that time window may be wrong — watch the video at this timestamp and correct if needed.',
  },
  CONGESTION: {
    title: 'Heavy congestion',
    explanation: 'Traffic was stop-and-go or stacked in the intersection. AI may double-count or miss lane changes during this period.',
  },
  PEDESTRIAN_CROWDING: {
    title: 'Pedestrian crowding',
    explanation: 'Large pedestrian groups at crosswalks. Verify ped counts separately from vehicle movements.',
  },
  CONSTRUCTION_VEHICLES: {
    title: 'Construction activity',
    explanation: 'Construction vehicles or lane shifts nearby. Note in QA report; counts may not represent typical conditions.',
  },
  LANE_CLOSURE: {
    title: 'Lane closure',
    explanation: 'A lane was closed or coned off during the count. Movements may differ from normal peak hour patterns.',
  },
  UNCLEAR_LANE_MARKING: {
    title: 'Unclear lane markings',
    explanation: 'Vehicles crossed lanes ambiguously. Left/through/right classification may need manual check.',
  },
  LOW_FRAME_RATE: {
    title: 'Low video frame rate',
    explanation: 'Video quality dropped (fewer frames per second). Tracking accuracy is reduced for this segment.',
  },
  POOR_CAMERA_ANGLE: {
    title: 'Poor camera angle',
    explanation: 'Camera angle limits visibility of one or more movements. Field verification recommended.',
  },
  PARTIAL_VISIBILITY: {
    title: 'Partial visibility',
    explanation: 'Part of the intersection was out of frame or in shadow during this interval.',
  },
};

export function formatFlagTimestamp(seconds: number | null, recordingStart?: string): string {
  if (seconds == null) return 'Time not recorded';
  if (recordingStart) {
    const d = new Date(new Date(recordingStart).getTime() + seconds * 1000);
    return d.toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} into video`;
  return `${m}:${String(s).padStart(2, '0')} into video`;
}

export const SAMPLE_QA_FLAGS = [
  {
    flagType: 'OCCLUSION' as const,
    startTime: 2700,
    endTime: 3600,
    reason: 'Large truck queue on southbound approach blocked view of through movements (45–60 min into count).',
    action: 'Review southbound through/right counts for this 15-min interval; correct if under-counted.',
  },
  {
    flagType: 'PEDESTRIAN_CROWDING' as const,
    startTime: 3600,
    endTime: 4500,
    reason: 'School crossing guard active — high pedestrian volume at north crosswalk (8:00–8:15 AM).',
    action: 'Verify PED counts match field notes; typical for school zone counts.',
  },
  {
    flagType: 'CONGESTION' as const,
    startTime: 4500,
    endTime: 5400,
    reason: 'AM peak spillback from downstream signal — intermittent stop-and-go through intersection (8:15–8:30 AM).',
    action: 'Check for possible duplicate through counts during queue discharge.',
  },
];
