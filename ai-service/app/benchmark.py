"""Industrial traffic count accuracy benchmarking."""

from __future__ import annotations

import math
from typing import Any

GEH_PASS_THRESHOLD = 5
APE_MOVEMENT_PASS_PCT = 10
APE_TOTAL_PASS_PCT = 5
ACCURACY_TIERS = {"INTERNAL": 90, "PILOT": 95, "COMMERCIAL": 98}


def compute_geh(model: int, observed: int) -> float:
    if model + observed == 0:
        return 0.0
    return math.sqrt(2 * (model - observed) ** 2 / (model + observed))


def compute_ape(model: int, observed: int) -> float | None:
    if observed == 0:
        return 0.0 if model == 0 else None
    return abs(model - observed) / observed * 100


def grade_from_accuracy(accuracy: float) -> str:
    if accuracy >= ACCURACY_TIERS["COMMERCIAL"]:
        return "COMMERCIAL"
    if accuracy >= ACCURACY_TIERS["PILOT"]:
        return "PILOT"
    if accuracy >= ACCURACY_TIERS["INTERNAL"]:
        return "INTERNAL"
    return "FAIL"


def benchmark_accuracy(
    ai_counts: dict[str, int],
    human_counts: dict[str, int],
    weather: str | None = None,
    camera_angle: str | None = None,
    intersection_type: str | None = None,
) -> dict[str, Any]:
    all_movements = sorted(set(ai_counts) | set(human_counts))
    results: list[dict[str, Any]] = []
    total_ai = 0
    total_human = 0
    sum_abs_pct = 0.0
    pct_count = 0
    sum_sq_err = 0.0
    geh_sum = 0.0
    max_geh = 0.0
    geh_pass = 0
    movement_pass = 0

    for movement in all_movements:
        ai = ai_counts.get(movement, 0)
        human = human_counts.get(movement, 0)
        total_ai += ai
        total_human += human
        abs_err = abs(ai - human)
        ape = compute_ape(ai, human)
        geh = compute_geh(ai, human)
        pass_geh = geh <= GEH_PASS_THRESHOLD
        pass_ape = ai == 0 if ape is None else ape <= APE_MOVEMENT_PASS_PCT
        passed = pass_geh and pass_ape

        if ape is not None:
            sum_abs_pct += ape
            pct_count += 1
        sum_sq_err += (ai - human) ** 2
        geh_sum += geh
        max_geh = max(max_geh, geh)
        if pass_geh:
            geh_pass += 1
        if passed:
            movement_pass += 1

        accuracy = max(0.0, 100 - ape) if ape is not None else 0.0
        results.append(
            {
                "movement": movement,
                "aiCount": ai,
                "humanCount": human,
                "absoluteError": abs_err,
                "percentError": round(ape, 2) if ape is not None else None,
                "accuracy": round(accuracy, 2),
                "geh": round(geh, 2),
                "passGeh": pass_geh,
                "passApe": pass_ape,
                "pass": passed,
            }
        )

    n = len(results) or 1
    wmape = (sum(r["absoluteError"] for r in results) / total_human * 100) if total_human else 0
    mape = (sum_abs_pct / pct_count) if pct_count else 0
    rmse = math.sqrt(sum_sq_err / n)
    overall = round(max(0.0, 100 - wmape), 2)

    summary = {
        "totalAiVolume": total_ai,
        "totalHumanVolume": total_human,
        "totalVolumePercentError": round(wmape, 2),
        "mape": round(mape, 2),
        "wmape": round(wmape, 2),
        "rmse": round(rmse, 2),
        "meanGeh": round(geh_sum / n, 2),
        "maxGeh": round(max_geh, 2),
        "gehPassCount": geh_pass,
        "gehPassRate": round(geh_pass / n * 100, 2),
        "movementPassCount": movement_pass,
        "movementPassRate": round(movement_pass / n * 100, 2),
        "overallAccuracy": overall,
        "grade": grade_from_accuracy(overall),
        "meetsInternal": overall >= ACCURACY_TIERS["INTERNAL"],
        "meetsPilot": overall >= ACCURACY_TIERS["PILOT"],
        "meetsCommercial": overall >= ACCURACY_TIERS["COMMERCIAL"],
        "totalVolumePass": wmape <= APE_TOTAL_PASS_PCT,
    }

    return {
        "results": results,
        "summary": summary,
        "overallAccuracy": overall,
        "weather": weather,
        "cameraAngle": camera_angle,
        "intersectionType": intersection_type,
        "methodology": (
            "Volume-weighted accuracy (100 − WMAPE). Per-movement GEH ≤ 5 and APE ≤ 10% "
            "per ITE / FHWA model-validation practice."
        ),
        "references": [
            "ITE Manual of Transportation Engineering Studies",
            "FHWA Traffic Monitoring Guide",
            "OTM Book 12 — Traffic Studies (Ontario)",
            "DfT / FHWA GEH statistic",
        ],
    }
