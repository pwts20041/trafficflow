from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class VehicleClass(str, Enum):
    PASSENGER_CAR = "PASSENGER_CAR"
    SUV_PICKUP = "SUV_PICKUP"
    VAN = "VAN"
    SINGLE_UNIT_TRUCK = "SINGLE_UNIT_TRUCK"
    TRACTOR_TRAILER = "TRACTOR_TRAILER"
    BUS = "BUS"
    MOTORCYCLE = "MOTORCYCLE"
    BICYCLE = "BICYCLE"
    PEDESTRIAN = "PEDESTRIAN"
    EMERGENCY = "EMERGENCY"
    UNKNOWN = "UNKNOWN"


class MovementType(str, Enum):
    NB_LEFT = "NB_LEFT"
    NB_THROUGH = "NB_THROUGH"
    NB_RIGHT = "NB_RIGHT"
    SB_LEFT = "SB_LEFT"
    SB_THROUGH = "SB_THROUGH"
    SB_RIGHT = "SB_RIGHT"
    EB_LEFT = "EB_LEFT"
    EB_THROUGH = "EB_THROUGH"
    EB_RIGHT = "EB_RIGHT"
    WB_LEFT = "WB_LEFT"
    WB_THROUGH = "WB_THROUGH"
    WB_RIGHT = "WB_RIGHT"
    U_TURN = "U_TURN"
    PED_CROSSING = "PED_CROSSING"
    BIKE_CROSSING = "BIKE_CROSSING"


YOLO_TO_CLASS = {
    2: VehicleClass.PASSENGER_CAR,
    3: VehicleClass.MOTORCYCLE,
    5: VehicleClass.BUS,
    7: VehicleClass.TRACTOR_TRAILER,
    1: VehicleClass.BICYCLE,
    0: VehicleClass.PEDESTRIAN,
}


@dataclass
class Zone:
    id: str
    direction: str
    movement: str
    points: list[list[float]]


@dataclass
class Track:
    track_id: int
    vehicle_class: VehicleClass
    entry_zone: str | None = None
    exit_zone: str | None = None
    movement: MovementType | None = None
    frames: list[int] = field(default_factory=list)
    confidences: list[float] = field(default_factory=list)
    centroid_history: list[tuple[float, float]] = field(default_factory=list)


def point_in_polygon(x: float, y: float, polygon: list[list[float]]) -> bool:
    n = len(polygon)
    inside = False
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi):
            inside = not inside
        j = i
    return inside


def classify_movement(entry_dir: str, exit_dir: str) -> MovementType | None:
    mapping = {
        ("north", "west"): MovementType.NB_LEFT,
        ("north", "north"): MovementType.NB_THROUGH,
        ("north", "east"): MovementType.NB_RIGHT,
        ("south", "east"): MovementType.SB_LEFT,
        ("south", "south"): MovementType.SB_THROUGH,
        ("south", "west"): MovementType.SB_RIGHT,
        ("east", "north"): MovementType.EB_LEFT,
        ("east", "east"): MovementType.EB_THROUGH,
        ("east", "south"): MovementType.EB_RIGHT,
        ("west", "south"): MovementType.WB_LEFT,
        ("west", "west"): MovementType.WB_THROUGH,
        ("west", "north"): MovementType.WB_RIGHT,
    }
    return mapping.get((entry_dir.lower(), exit_dir.lower()))


def map_yolo_class(cls_id: int, bbox_area: float, frame_area: float) -> VehicleClass:
    if cls_id in YOLO_TO_CLASS:
        vc = YOLO_TO_CLASS[cls_id]
        if vc == VehicleClass.PASSENGER_CAR and bbox_area / frame_area > 0.08:
            return VehicleClass.SUV_PICKUP
        return vc
    if cls_id in (5, 7):
        return VehicleClass.TRACTOR_TRAILER if bbox_area / frame_area > 0.12 else VehicleClass.SINGLE_UNIT_TRUCK
    return VehicleClass.UNKNOWN


def finalize_track_movement(track: Track) -> None:
    """Assign ped, bike, U-turn, or vehicle L/T/R movement."""
    if track.vehicle_class == VehicleClass.PEDESTRIAN:
        track.movement = MovementType.PED_CROSSING
        return
    if track.vehicle_class == VehicleClass.BICYCLE:
        track.movement = MovementType.BIKE_CROSSING
        return
    if track.entry_zone and track.exit_zone:
        if track.entry_zone.lower() == track.exit_zone.lower():
            track.movement = MovementType.U_TURN
            return
        if track.movement is None:
            track.movement = classify_movement(track.entry_zone, track.exit_zone)


def simulate_counts_if_no_video(duration_seconds: float, interval_minutes: int = 15) -> dict[str, Any]:
    """Generate realistic simulated counts when video unavailable (dev/demo)."""
    intervals = []
    num_intervals = max(1, int(math.ceil(duration_seconds / 60 / interval_minutes)))
    vehicle_movements = list(MovementType)[:12]
    active_movements = [MovementType.PED_CROSSING, MovementType.BIKE_CROSSING, MovementType.U_TURN]
    vehicle_classes = [
        VehicleClass.PASSENGER_CAR, VehicleClass.SUV_PICKUP, VehicleClass.VAN,
        VehicleClass.SINGLE_UNIT_TRUCK, VehicleClass.BUS, VehicleClass.MOTORCYCLE,
    ]

    all_tracks = []
    all_qa_flags = []
    track_id = 1

    for i in range(num_intervals):
        start_sec = i * interval_minutes * 60
        end_sec = min((i + 1) * interval_minutes * 60, duration_seconds)
        is_peak = 7 <= (start_sec / 3600 % 24) <= 9 or 16 <= (start_sec / 3600 % 24) <= 18
        base_volume = random.randint(40, 80) if is_peak else random.randint(15, 45)
        confidence = random.uniform(0.88, 0.98) if not is_peak else random.uniform(0.82, 0.94)

        interval_counts = []
        for movement in vehicle_movements:
            count = max(0, int(base_volume / len(vehicle_movements) + random.gauss(0, 2)))
            vc = random.choice(vehicle_classes)
            interval_counts.append({
                "movement": movement.value,
                "vehicleClass": vc.value,
                "aiCount": count,
                "finalCount": count,
                "confidence": round(confidence + random.uniform(-0.05, 0.05), 3),
            })
            for _ in range(min(count, 5)):
                all_tracks.append({
                    "trackId": track_id,
                    "vehicleClass": vc.value,
                    "movement": movement.value,
                    "startFrame": int(start_sec * 2),
                    "endFrame": int(end_sec * 2),
                    "confidence": round(confidence, 3),
                })
                track_id += 1

        # Active transportation + U-turn
        ped_count = max(0, int((8 if is_peak else 3) + random.gauss(0, 2)))
        bike_count = max(0, int((4 if is_peak else 1) + random.gauss(0, 1)))
        uturn_count = max(0, int((3 if is_peak else 1) + random.gauss(0, 1)))
        for movement, vc, count in [
            (MovementType.PED_CROSSING, VehicleClass.PEDESTRIAN, ped_count),
            (MovementType.BIKE_CROSSING, VehicleClass.BICYCLE, bike_count),
            (MovementType.U_TURN, VehicleClass.PASSENGER_CAR, uturn_count),
        ]:
            interval_counts.append({
                "movement": movement.value,
                "vehicleClass": vc.value,
                "aiCount": count,
                "finalCount": count,
                "confidence": round(confidence + random.uniform(-0.03, 0.03), 3),
            })
            for _ in range(min(count, 3)):
                all_tracks.append({
                    "trackId": track_id,
                    "vehicleClass": vc.value,
                    "movement": movement.value,
                    "startFrame": int(start_sec * 2),
                    "endFrame": int(end_sec * 2),
                    "confidence": round(confidence, 3),
                })
                track_id += 1

        if confidence < 0.85:
            all_qa_flags.append({
                "flagType": random.choice(["OCCLUSION", "CONGESTION", "GLARE"]),
                "startTime": start_sec,
                "endTime": end_sec,
                "confidence": round(confidence, 3),
                "reason": "Simulated low-confidence interval for QA review",
                "action": "Manual review required",
            })

        intervals.append({
            "intervalMinutes": interval_minutes,
            "startTimeSec": start_sec,
            "endTimeSec": end_sec,
            "isPeakHour": is_peak,
            "peakType": "AM" if 7 <= start_sec / 3600 % 24 <= 9 else ("PM" if 16 <= start_sec / 3600 % 24 <= 18 else None),
            "confidence": round(confidence, 3),
            "movementCounts": interval_counts,
        })

    overall_confidence = sum(i["confidence"] for i in intervals) / len(intervals)
    return {
        "tracks": all_tracks[:200],
        "intervals": intervals,
        "qaFlags": all_qa_flags,
        "overallConfidence": round(overall_confidence, 3),
        "framesProcessed": int(duration_seconds * 2),
        "detectionModel": "simulation",
        "countsFromSimulation": True,
    }
