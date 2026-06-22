/**
 * Traffic count accuracy benchmarking — industrial / Ontario practice.
 *
 * References:
 * - ITE Manual of Transportation Engineering Studies (manual count validation)
 * - FHWA Traffic Monitoring Guide (volume comparison tolerances)
 * - OTM Book 12 — Traffic Studies (engineer-verified counts)
 * - DfT / FHWA model validation — GEH statistic for volume comparison
 * - TrafficFlow AI V1 targets: Internal 90% · Pilot 95% · Commercial 98%
 */

export type BenchmarkInput = {
  aiCounts: Record<string, number>;
  humanCounts: Record<string, number>;
  weather?: string;
  cameraAngle?: string;
  intersectionType?: string;
};

/** GEH ≤ 5 — standard pass for individual link/movement volumes (model validation) */
export const GEH_PASS_THRESHOLD = 5;

/** GEH ≤ 2 — excellent fit */
export const GEH_EXCELLENT_THRESHOLD = 2;

/** ±10% APE — typical TMC movement-level tolerance (ITE / municipal QA) */
export const APE_MOVEMENT_PASS_PCT = 10;

/** ±5% total volume — peak-hour / intersection total tolerance */
export const APE_TOTAL_PASS_PCT = 5;

export const ACCURACY_TIERS = {
  INTERNAL: 90,
  PILOT: 95,
  COMMERCIAL: 98,
} as const;

export type AccuracyGrade = 'FAIL' | 'INTERNAL' | 'PILOT' | 'COMMERCIAL';

export type MovementBenchmark = {
  movement: string;
  aiCount: number;
  humanCount: number;
  absoluteError: number;
  percentError: number | null;
  accuracy: number;
  geh: number;
  passGeh: boolean;
  passApe: boolean;
  pass: boolean;
};

export type BenchmarkSummary = {
  totalAiVolume: number;
  totalHumanVolume: number;
  totalVolumePercentError: number;
  mape: number;
  wmape: number;
  rmse: number;
  meanGeh: number;
  maxGeh: number;
  gehPassCount: number;
  gehPassRate: number;
  movementPassCount: number;
  movementPassRate: number;
  overallAccuracy: number;
  grade: AccuracyGrade;
  meetsInternal: boolean;
  meetsPilot: boolean;
  meetsCommercial: boolean;
  totalVolumePass: boolean;
};

export type BenchmarkResult = {
  results: MovementBenchmark[];
  summary: BenchmarkSummary;
  /** @deprecated use summary.overallAccuracy */
  overallAccuracy: number;
  weather?: string;
  cameraAngle?: string;
  intersectionType?: string;
  source?: 'ai-service' | 'local';
  methodology: string;
  references: string[];
};

/** Geoffrey E. Havers (GEH) — standard volume comparison index */
export function computeGeh(modelCount: number, observedCount: number): number {
  const m = modelCount;
  const c = observedCount;
  if (m + c === 0) return 0;
  return Math.sqrt((2 * (m - c) ** 2) / (m + c));
}

export function computeApe(modelCount: number, observedCount: number): number | null {
  if (observedCount === 0) return modelCount === 0 ? 0 : null;
  return (Math.abs(modelCount - observedCount) / observedCount) * 100;
}

export function accuracyFromApe(ape: number | null): number {
  if (ape === null) return 0;
  return Math.round(Math.max(0, 100 - ape) * 100) / 100;
}

export function gradeFromAccuracy(overallAccuracy: number): AccuracyGrade {
  if (overallAccuracy >= ACCURACY_TIERS.COMMERCIAL) return 'COMMERCIAL';
  if (overallAccuracy >= ACCURACY_TIERS.PILOT) return 'PILOT';
  if (overallAccuracy >= ACCURACY_TIERS.INTERNAL) return 'INTERNAL';
  return 'FAIL';
}

export function computeBenchmark(input: BenchmarkInput): BenchmarkResult {
  const allMovements = new Set([
    ...Object.keys(input.humanCounts),
    ...Object.keys(input.aiCounts),
  ]);

  const results: MovementBenchmark[] = [];
  let totalAi = 0;
  let totalHuman = 0;
  let sumAbsPct = 0;
  let pctCount = 0;
  let sumSqErr = 0;
  let gehSum = 0;
  let maxGeh = 0;
  let gehPassCount = 0;
  let movementPassCount = 0;

  for (const movement of [...allMovements].sort()) {
    const aiCount = input.aiCounts[movement] ?? 0;
    const humanCount = input.humanCounts[movement] ?? 0;
    totalAi += aiCount;
    totalHuman += humanCount;

    const absoluteError = Math.abs(aiCount - humanCount);
    const percentError = computeApe(aiCount, humanCount);
    const geh = computeGeh(aiCount, humanCount);
    const passGeh = geh <= GEH_PASS_THRESHOLD;
    const passApe =
      percentError === null
        ? aiCount === 0
        : percentError <= APE_MOVEMENT_PASS_PCT;
    const pass = passGeh && passApe;

    if (percentError !== null) {
      sumAbsPct += percentError;
      pctCount += 1;
    }
    sumSqErr += (aiCount - humanCount) ** 2;
    gehSum += geh;
    maxGeh = Math.max(maxGeh, geh);
    if (passGeh) gehPassCount += 1;
    if (pass) movementPassCount += 1;

    results.push({
      movement,
      aiCount,
      humanCount,
      absoluteError,
      percentError: percentError === null ? null : Math.round(percentError * 100) / 100,
      accuracy: accuracyFromApe(percentError),
      geh: Math.round(geh * 100) / 100,
      passGeh,
      passApe,
      pass,
    });
  }

  const movementCount = results.length || 1;
  const wmape = totalHuman > 0 ? (results.reduce((s, r) => s + r.absoluteError, 0) / totalHuman) * 100 : 0;
  const mape = pctCount > 0 ? sumAbsPct / pctCount : 0;
  const rmse = Math.sqrt(sumSqErr / movementCount);
  const meanGeh = gehSum / movementCount;
  const overallAccuracy = Math.round(Math.max(0, 100 - wmape) * 100) / 100;
  const grade = gradeFromAccuracy(overallAccuracy);

  const summary: BenchmarkSummary = {
    totalAiVolume: totalAi,
    totalHumanVolume: totalHuman,
    totalVolumePercentError: Math.round(wmape * 100) / 100,
    mape: Math.round(mape * 100) / 100,
    wmape: Math.round(wmape * 100) / 100,
    rmse: Math.round(rmse * 100) / 100,
    meanGeh: Math.round(meanGeh * 100) / 100,
    maxGeh: Math.round(maxGeh * 100) / 100,
    gehPassCount,
    gehPassRate: Math.round((gehPassCount / movementCount) * 10000) / 100,
    movementPassCount,
    movementPassRate: Math.round((movementPassCount / movementCount) * 10000) / 100,
    overallAccuracy,
    grade,
    meetsInternal: overallAccuracy >= ACCURACY_TIERS.INTERNAL,
    meetsPilot: overallAccuracy >= ACCURACY_TIERS.PILOT,
    meetsCommercial: overallAccuracy >= ACCURACY_TIERS.COMMERCIAL,
    totalVolumePass: wmape <= APE_TOTAL_PASS_PCT,
  };

  return {
    results,
    summary,
    overallAccuracy,
    weather: input.weather,
    cameraAngle: input.cameraAngle,
    intersectionType: input.intersectionType,
    source: 'local',
    methodology:
      'Volume-weighted accuracy (100 − WMAPE). Per-movement GEH ≤ 5 and APE ≤ 10% per ITE / FHWA model-validation practice. Graded against TrafficFlow AI V1 targets.',
    references: [
      'ITE Manual of Transportation Engineering Studies',
      'FHWA Traffic Monitoring Guide — volume comparison',
      'OTM Book 12 — Traffic Studies (Ontario)',
      'DfT / FHWA GEH statistic for volume validation',
    ],
  };
}
