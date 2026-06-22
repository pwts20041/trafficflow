/**
 * Canadian municipal traffic study standards — Ontario-first (OTM Book 12, municipal ToR).
 * Aligns consultant business workflow with real development-application practice.
 */

import type { Municipality, Project, Video, Intersection, Report } from '@prisma/client';
import {
  getStudyPeriods,
  intervalVehicleTotal,
  sumMovement,
  type TmcInterval,
} from './exports/ontario-standards';
import { groupVideosByBatch, intersectionPeakCoverage } from './vendor-rollups';
import { integritySummary, type IntegrityWarning } from './media-integrity';

export const OTM_BOOK12 = 'Ontario Traffic Manual (OTM) Book 12 — Traffic Studies';
export const ITE_TRIP_GEN = 'ITE Trip Generation Manual (latest edition) — typical for Ontario TIS/TIA';
export const PEO_SIGNOFF =
  'Counts and reports require review and sign-off by a Professional Engineer (P.Eng.) licensed in Ontario before municipal submission.';

export const CANADA_LEGAL_FOOTER =
  'Prepared using AI-assisted video analysis. Does not constitute professional engineering. Municipal acceptance subject to Terms of Reference review.';

/** Consultant delivery workflow — matches typical Ontario TEA firm practice */
export const CONSULTANT_WORKFLOW = [
  {
    id: 'scope',
    label: 'Scope & ToR',
    description: 'Confirm municipality, study type (TIS/TIA/TMP), intersections, and count program',
  },
  {
    id: 'field',
    label: 'Field Collection',
    description: 'Upload intersection videos with OTM metadata (weather, bearing, school/construction)',
  },
  {
    id: 'processing',
    label: 'AI Processing',
    description: '15-minute TMC generation with vehicle classification',
  },
  {
    id: 'qa',
    label: 'Technician QA',
    description: 'Review QA flags; document manual corrections with audit trail',
  },
  {
    id: 'peng',
    label: 'P.Eng. Verification',
    description: 'Licensed engineer approves counts for use in study and municipal file',
  },
  {
    id: 'deliverables',
    label: 'Count Deliverables',
    description: 'TMC Excel (UTDF), count summary PDF, movement diagram, QA record',
  },
  {
    id: 'report',
    label: 'Study Report',
    description: 'Draft TIS/TIA sections; engineer review; municipal comment response',
  },
  {
    id: 'submission',
    label: 'Municipal Submission',
    description: 'Submit when municipality checklist and P.Eng. sign-off are complete',
  },
] as const;

/** OTM / field practice — standardized metadata options */
export const ONTARIO_WEATHER_OPTIONS = [
  'Clear',
  'Partly Cloudy',
  'Overcast',
  'Light Rain',
  'Heavy Rain',
  'Snow',
  'Fog',
  'Wind',
] as const;

export const ONTARIO_ROAD_CONDITIONS = ['Dry', 'Wet', 'Snow/Ice', 'Slush'] as const;

export const ONTARIO_CAMERA_BEARINGS = [
  'Northbound approach',
  'Southbound approach',
  'Eastbound approach',
  'Westbound approach',
  'Northwest corner (overhead)',
  'Northeast corner (overhead)',
  'Drone / aerial',
] as const;

/** Ontario report types with municipal-facing names */
export const ONTARIO_REPORT_TYPES: Record<string, { label: string; typicalUse: string }> = {
  TRAFFIC_IMPACT_STUDY: {
    label: 'Traffic Impact Study (TIS)',
    typicalUse: 'Site-specific development; trip generation and intersection analysis',
  },
  TRANSPORTATION_IMPACT_ASSESSMENT: {
    label: 'Transportation Impact Assessment (TIA)',
    typicalUse: 'Larger developments; multimodal and network review per municipal ToR',
  },
  TRANSPORTATION_MOBILITY_PLAN: {
    label: 'Transportation Mobility Plan (TMP)',
    typicalUse: 'Master-planned communities; phasing and long-range mobility',
  },
  PARKING_STUDY: {
    label: 'Parking Study',
    typicalUse: 'Parking demand, shared parking, or zoning by-law support',
  },
  TRAFFIC_AND_PARKING_STUDY: {
    label: 'Traffic & Parking Study',
    typicalUse: 'Combined vehicular and parking assessment',
  },
  TRANSPORTATION_ADDENDUM: {
    label: 'Transportation Addendum',
    typicalUse: 'Supplement to approved study for plan changes',
  },
  MUNICIPAL_COMMENT_RESPONSE: {
    label: 'Municipal Comment Response',
    typicalUse: 'Formal response to planner/engineering review comments',
  },
};

export type ReadinessLevel = 'submission_ready' | 'draft_ok' | 'in_progress' | 'blocked';

export type ReadinessCheck = {
  id: string;
  category: 'scope' | 'field' | 'counts' | 'qa' | 'approval' | 'deliverable' | 'report' | 'municipal';
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'na';
  detail: string;
  required: boolean;
  otmRef?: string;
};

export type MunicipalChecklistItem = {
  item: string;
  met: boolean;
  category: string;
};

export type SubmissionReadiness = {
  level: ReadinessLevel;
  score: number;
  summary: string;
  checks: ReadinessCheck[];
  municipalChecklist: MunicipalChecklistItem[];
  canExportDraft: boolean;
  canExportForSubmission: boolean;
};

type VideoWithIntervals = Video & { countIntervals?: TmcInterval[] };

function countAgeMonths(countDate: Date | string): number {
  const d = new Date(countDate);
  const now = new Date();
  return (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
}

function videoMetadataComplete(video: Video): boolean {
  return !!(
    video.weather?.trim() &&
    video.roadCondition?.trim() &&
    video.cameraDirection?.trim() &&
    video.recordingStart &&
    video.recordingEnd &&
    video.countDate
  );
}

function hasActiveTransportCounts(intervals: TmcInterval[]): boolean {
  let ped = 0;
  let bike = 0;
  for (const i of intervals) {
    ped += sumMovement(i, 'PED_CROSSING');
    bike += sumMovement(i, 'BIKE_CROSSING');
  }
  return ped > 0 || bike > 0;
}

export function getMunicipalityProfile(municipality: Municipality) {
  const periods = getStudyPeriods(municipality);
  const countAge = (municipality.countAgeRules as { maxAgeMonths?: number; preferredAgeMonths?: number }) || {};
  const active = (municipality.activeTransportReqs as { pedCounts?: boolean; bikeCounts?: boolean }) || {};
  const checklist = (municipality.submissionChecklist as string[]) || [];
  const requiredModes = municipality.requiredModes || ['vehicular'];
  return { periods, countAge, active, checklist, requiredModes };
}

export function assessProjectSubmissionReadiness(input: {
  project: Project & { municipality: Municipality };
  intersections: Intersection[];
  videos: VideoWithIntervals[];
  reports: Report[];
  unresolvedQaFlags: number;
}): SubmissionReadiness {
  const { project, intersections, videos, reports, unresolvedQaFlags } = input;
  const profile = getMunicipalityProfile(project.municipality);
  const checks: ReadinessCheck[] = [];

  const add = (check: ReadinessCheck) => checks.push(check);

  // Scope
  add({
    id: 'intersections',
    category: 'scope',
    label: 'Study intersections defined',
    status: intersections.length > 0 ? 'pass' : 'fail',
    detail: intersections.length > 0 ? `${intersections.length} intersection(s) on file` : 'Add intersections before counts',
    required: true,
    otmRef: OTM_BOOK12,
  });

  add({
    id: 'assigned_engineer',
    category: 'scope',
    label: 'P.Eng. assigned to project',
    status: project.assignedEngineerId ? 'pass' : 'warn',
    detail: project.assignedEngineerId ? 'Engineer assigned' : 'Assign responsible P.Eng. for QA sign-off',
    required: false,
  });

  // Field / metadata
  const processedVideos = videos.filter((v) => v.status === 'PROCESSED');
  const approvedVideos = videos.filter((v) => v.engineerApproved);

  for (const v of videos) {
    add({
      id: `meta_${v.id}`,
      category: 'field',
      label: `Field metadata — ${v.filename}`,
      status: videoMetadataComplete(v) ? 'pass' : v.status === 'PROCESSED' ? 'warn' : 'na',
      detail: videoMetadataComplete(v)
        ? 'Weather, road, camera bearing, and times recorded'
        : 'Complete weather, road condition, camera direction, and recording times (OTM / municipal ToR)',
      required: true,
      otmRef: 'Municipal count data sheet requirements',
    });
  }

  for (const v of videos) {
    const iw = Array.isArray(v.integrityWarnings) ? (v.integrityWarnings as IntegrityWarning[]) : [];
    if (!iw.length) continue;
    const summary = integritySummary(iw);
    add({
      id: `integrity_${v.id}`,
      category: 'field',
      label: `Upload integrity — ${v.filename}`,
      status: summary === 'pass' ? 'pass' : summary === 'blocked' ? 'fail' : 'warn',
      detail: iw.map((w) => w.message).join(' · '),
      required: summary === 'blocked',
    });
  }

  // Count age
  for (const v of processedVideos) {
    const age = countAgeMonths(v.countDate);
    const maxAge = profile.countAge.maxAgeMonths ?? 24;
    const preferred = profile.countAge.preferredAgeMonths ?? 12;
    add({
      id: `age_${v.id}`,
      category: 'counts',
      label: `Count age — ${v.filename}`,
      status: age <= preferred ? 'pass' : age <= maxAge ? 'warn' : 'fail',
      detail:
        age <= preferred
          ? `${age} months old (within preferred ${preferred} mo)`
          : age <= maxAge
            ? `${age} months old — acceptable but prefer ≤${preferred} mo per ${project.municipality.name} ToR`
            : `${age} months exceeds maximum ${maxAge} mo — new counts typically required`,
      required: true,
      otmRef: OTM_BOOK12,
    });
  }

  // Peak period coverage — roll up across vendor clips per intersection
  for (const intersection of intersections) {
    const ivVideos = processedVideos.filter((v) => v.intersectionId === intersection.id);
    if (!ivVideos.length) continue;

    const amOk = intersectionPeakCoverage(
      ivVideos,
      profile.periods.amPeak.startHour,
      profile.periods.amPeak.endHour,
      'AM_PEAK'
    );
    const pmOk = intersectionPeakCoverage(
      ivVideos,
      profile.periods.pmPeak.startHour,
      profile.periods.pmPeak.endHour,
      'PM_PEAK'
    );
    const clipNote = ivVideos.length > 1 ? ` (${ivVideos.length} vendor clip(s) merged)` : '';

    add({
      id: `peak_${intersection.id}`,
      category: 'counts',
      label: `AM/PM peak coverage — ${intersection.name}`,
      status: amOk && pmOk ? 'pass' : ivVideos.some((v) => (v.countIntervals?.length ?? 0) >= 4) ? 'warn' : 'fail',
      detail:
        amOk && pmOk
          ? `Covers ${profile.periods.amPeak.label} and ${profile.periods.pmPeak.label}${clipNote}`
          : `Ensure AM and PM peaks are covered across all files at this intersection (${profile.periods.amPeak.label}, ${profile.periods.pmPeak.label})`,
      required: true,
      otmRef: OTM_BOOK12,
    });
  }

  const { batches } = groupVideosByBatch(videos);
  for (const batch of batches) {
    if (batch.videos.length < 2) continue;
    const pending = batch.videos.length - batch.processedCount;
    add({
      id: `batch_${batch.batchId}`,
      category: 'field',
      label: `Vendor batch — ${batch.vendorName || 'Third party'}`,
      status: pending === 0 ? 'pass' : batch.processedCount > 0 ? 'warn' : 'fail',
      detail:
        pending === 0
          ? `${batch.videos.length} file(s) processed · ${batch.studyPeriods.map((p) => p.replace(/_/g, ' ')).join(', ') || 'mixed periods'}`
          : `${batch.processedCount}/${batch.videos.length} file(s) processed — finish processing before combined export`,
      required: false,
    });
  }

  // Active transportation
  if (profile.requiredModes.includes('pedestrian') || profile.active.pedCounts) {
    const anyPed = processedVideos.some((v) => hasActiveTransportCounts(v.countIntervals || []));
    add({
      id: 'active_transport',
      category: 'counts',
      label: 'Pedestrian / bicycle counts',
      status: anyPed ? 'pass' : processedVideos.length ? 'warn' : 'na',
      detail: anyPed
        ? 'Active transportation movements recorded'
        : `${project.municipality.name} ToR typically requires ped/bike where applicable`,
      required: profile.active.pedCounts ?? false,
      otmRef: 'Municipal active transportation requirements',
    });
  }

  // Processing
  add({
    id: 'videos_processed',
    category: 'counts',
    label: 'All videos processed',
    status:
      videos.length === 0
        ? 'fail'
        : videos.every((v) => v.status === 'PROCESSED' || v.status === 'FAILED')
          ? videos.some((v) => v.status === 'FAILED')
            ? 'fail'
            : 'pass'
          : 'warn',
    detail:
      videos.length === 0
        ? 'Upload and process intersection videos'
        : `${processedVideos.length}/${videos.length} processed`,
    required: true,
  });

  // QA
  add({
    id: 'qa_flags',
    category: 'qa',
    label: 'QA flags resolved',
    status: unresolvedQaFlags === 0 ? 'pass' : 'warn',
    detail: unresolvedQaFlags === 0 ? 'No open QA items' : `${unresolvedQaFlags} unresolved flag(s) — review before P.Eng. sign-off`,
    required: false,
  });

  // P.Eng. approval
  add({
    id: 'engineer_approval',
    category: 'approval',
    label: 'P.Eng. count verification',
    status:
      processedVideos.length === 0
        ? 'na'
        : approvedVideos.length === processedVideos.length
          ? 'pass'
          : approvedVideos.length > 0
            ? 'warn'
            : 'fail',
    detail:
      approvedVideos.length === processedVideos.length && processedVideos.length > 0
        ? 'All processed counts engineer-approved'
        : `${approvedVideos.length}/${processedVideos.length} videos signed off`,
    required: true,
    otmRef: PEO_SIGNOFF,
  });

  // Report
  const approvedReport = reports.find((r) => r.status === 'APPROVED' || r.status === 'LOCKED');
  add({
    id: 'study_report',
    category: 'report',
    label: 'Traffic study report approved',
    status: approvedReport ? 'pass' : reports.length ? 'warn' : 'na',
    detail: approvedReport
      ? `Report status: ${approvedReport.status}`
      : reports.length
        ? 'Submit draft for engineer review before municipal filing'
        : 'Generate report from project when counts are verified',
    required: false,
  });

  // Municipal checklist mapping
  const municipalChecklist: MunicipalChecklistItem[] = profile.checklist.map((item) => {
    const lower = item.toLowerCase();
    let met = false;
    if (lower.includes('video')) met = videos.length > 0;
    else if (lower.includes('weather')) met = videos.every((v) => !!v.weather);
    else if (lower.includes('camera')) met = videos.every((v) => !!v.cameraDirection);
    else if (lower.includes('intersection')) met = intersections.length > 0;
    else if (lower.includes('confidence')) met = processedVideos.some((v) => v.aiConfidence != null);
    else if (lower.includes('manual review') || lower.includes('review completed')) met = videos.some((v) => v.reviewStatus === 'IN_REVIEW' || v.reviewStatus === 'APPROVED');
    else if (lower.includes('engineer approval')) met = approvedVideos.length === processedVideos.length && processedVideos.length > 0;
    else if (lower.includes('audit')) met = true;
    else if (lower.includes('date') || lower.includes('time')) met = videos.every((v) => !!v.countDate && !!v.recordingStart);
    else met = false;
    return { item, met, category: 'Municipal ToR' };
  });

  add({
    id: 'municipal_checklist',
    category: 'municipal',
    label: `${project.municipality.name} submission checklist`,
    status:
      municipalChecklist.length === 0
        ? 'na'
        : municipalChecklist.every((c) => c.met)
          ? 'pass'
          : municipalChecklist.filter((c) => c.met).length >= municipalChecklist.length * 0.7
            ? 'warn'
            : 'fail',
    detail: `${municipalChecklist.filter((c) => c.met).length}/${municipalChecklist.length} checklist items met`,
    required: true,
  });

  const requiredChecks = checks.filter((c) => c.required);
  const passedRequired = requiredChecks.filter((c) => c.status === 'pass').length;
  const score = requiredChecks.length ? Math.round((passedRequired / requiredChecks.length) * 100) : 0;

  const hasFail = checks.some((c) => c.required && c.status === 'fail');
  const allApproved = processedVideos.length > 0 && approvedVideos.length === processedVideos.length;
  const metadataOk = videos.length === 0 || videos.every((v) => videoMetadataComplete(v) || v.status !== 'PROCESSED');

  let level: ReadinessLevel = 'in_progress';
  if (hasFail && processedVideos.length === 0) level = 'blocked';
  else if (allApproved && metadataOk && !hasFail && municipalChecklist.every((c) => c.met)) level = 'submission_ready';
  else if (allApproved && metadataOk) level = 'draft_ok';
  else if (hasFail) level = 'blocked';

  const summary =
    level === 'submission_ready'
      ? `Ready for municipal submission to ${project.municipality.name} — P.Eng. verified counts and checklist complete.`
      : level === 'draft_ok'
        ? 'Counts verified — complete municipal checklist before formal submission.'
        : level === 'blocked'
          ? 'Critical items missing — complete field metadata, processing, and P.Eng. review.'
          : 'Study in progress — follow consultant workflow through QA and engineer sign-off.';

  return {
    level,
    score,
    summary,
    checks,
    municipalChecklist,
    canExportDraft: processedVideos.length > 0,
    canExportForSubmission: allApproved && metadataOk && unresolvedQaFlags === 0,
  };
}

export function exportReadinessWarnings(readiness: SubmissionReadiness): string[] {
  const warnings: string[] = [];
  if (!readiness.canExportForSubmission) {
    warnings.push('Draft export only — engineer approval and municipal checklist incomplete.');
  }
  for (const c of readiness.checks) {
    if (c.status === 'fail' || c.status === 'warn') {
      warnings.push(`${c.label}: ${c.detail}`);
    }
  }
  return warnings.slice(0, 6);
}
