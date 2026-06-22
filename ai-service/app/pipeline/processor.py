from __future__ import annotations

import os
import tempfile
from typing import Any

import cv2
import numpy as np

from app.config import settings
from app.device import get_yolo_device
from app.model_select import fallback_models, resolve_model_name
from app.pipeline.movement import (
    Track, Zone, VehicleClass, MovementType,
    point_in_polygon, classify_movement, map_yolo_class,
    simulate_counts_if_no_video, finalize_track_movement,
)


ALLOW_SIMULATION = os.environ.get("ALLOW_SIMULATION_COUNTS", "false").lower() == "true"


def _is_gpu_oom(err: BaseException) -> bool:
    msg = str(err).lower()
    return "out of memory" in msg or ("cuda" in msg and "memory" in msg)


def _clear_gpu_cache() -> None:
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            torch.cuda.synchronize()
    except Exception:
        pass


def detect_qa_flags(frame: np.ndarray, fps: float, weather: str | None) -> list[dict[str, Any]]:
    flags = []
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    brightness = float(np.mean(gray))
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    if brightness < 50:
        flags.append({"flagType": "NIGHT_VIDEO", "reason": "Low brightness detected", "action": "Manual review required"})
    if laplacian_var < 80:
        flags.append({"flagType": "CAMERA_SHAKE", "reason": "Low image sharpness", "action": "Verify count accuracy"})
    if fps < 15:
        flags.append({"flagType": "LOW_FRAME_RATE", "reason": f"Frame rate {fps:.1f} fps below threshold", "action": "Manual review required"})

    weather_lower = (weather or "").lower()
    if "rain" in weather_lower:
        flags.append({"flagType": "HEAVY_RAIN", "reason": "Rain conditions reported", "action": "Manual review required"})
    if "snow" in weather_lower:
        flags.append({"flagType": "SNOW", "reason": "Snow conditions reported", "action": "Manual review required"})
    if "fog" in weather_lower:
        flags.append({"flagType": "FOG", "reason": "Fog conditions reported", "action": "Manual review required"})

    return flags


def _run_inference(
    model: Any,
    device: str,
    cap: cv2.VideoCapture,
    sample_interval: int,
    zones_entry: list[Zone],
    zones_exit: list[Zone],
    frame_width: int,
    frame_height: int,
    frame_area: int,
    fps: float,
    weather: str | None,
) -> tuple[dict[int, Track], list[dict], int]:
    tracks: dict[int, Track] = {}
    next_track_id = 1
    qa_flags: list[dict] = []
    frame_idx = 0
    frames_processed = 0

    ret, first_frame = cap.read()
    if ret:
        qa_flags.extend(detect_qa_flags(first_frame, fps, weather))
    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if frame_idx % sample_interval != 0:
            frame_idx += 1
            continue

        frames_processed += 1
        results = model(
            frame,
            verbose=False,
            conf=settings.confidence_threshold,
            device=device,
        )[0]

        if results.boxes is not None:
            for box in results.boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                cx, cy = (x1 + x2) / 2 / frame_width, (y1 + y2) / 2 / frame_height
                bbox_area = (x2 - x1) * (y2 - y1)
                vclass = map_yolo_class(cls_id, bbox_area, frame_area)

                matched_track = None
                for tid, track in tracks.items():
                    if track.frames and frame_idx - track.frames[-1] < sample_interval * 3:
                        last_cx, last_cy = track.centroid_history[-1]
                        dist = ((cx - last_cx) ** 2 + (cy - last_cy) ** 2) ** 0.5
                        if dist < 0.08 and track.vehicle_class == vclass:
                            matched_track = tid
                            break

                if matched_track is None:
                    matched_track = next_track_id
                    next_track_id += 1
                    tracks[matched_track] = Track(track_id=matched_track, vehicle_class=vclass)

                track = tracks[matched_track]
                track.frames.append(frame_idx)
                track.confidences.append(conf)
                track.centroid_history.append((cx, cy))

                if track.entry_zone is None:
                    for zone in zones_entry:
                        if point_in_polygon(cx, cy, zone.points):
                            track.entry_zone = zone.direction
                            break
                if track.exit_zone is None and track.entry_zone:
                    for zone in zones_exit:
                        if point_in_polygon(cx, cy, zone.points):
                            track.exit_zone = zone.direction
                            break
                finalize_track_movement(track)

        frame_idx += 1

    return tracks, qa_flags, frames_processed


def _build_result(
    tracks: dict[int, Track],
    qa_flags: list[dict],
    frames_processed: int,
    actual_duration: float,
    interval_minutes: int,
    fps: float,
    model_name: str,
    model_preset: str,
    model_requested: str,
    model_fallback_reason: str | None,
    device: str,
) -> dict[str, Any]:
    for track in tracks.values():
        finalize_track_movement(track)

    if model_fallback_reason:
        qa_flags.insert(0, {
            "flagType": "MODEL_MEMORY_REDUCED",
            "startTime": 0,
            "endTime": actual_duration,
            "confidence": 0.9,
            "reason": model_fallback_reason,
            "action": "Counts completed with a smaller model due to GPU memory. Use Fast quality in Team settings for long clips on 4 GB GPUs.",
        })

    interval_seconds = interval_minutes * 60
    num_intervals = max(1, int(np.ceil(actual_duration / interval_seconds)))
    intervals = []

    for i in range(num_intervals):
        start_sec = i * interval_seconds
        end_sec = min((i + 1) * interval_seconds, actual_duration)
        start_frame = int(start_sec * fps)
        end_frame = int(end_sec * fps)
        hour = (start_sec / 3600) % 24
        is_peak = 7 <= hour <= 9 or 16 <= hour <= 18

        interval_tracks = [
            t for t in tracks.values()
            if t.frames and start_frame <= t.frames[0] <= end_frame and t.movement
        ]

        movement_counts = []
        interval_confidences = []
        mc_map: dict[str, dict] = {}
        for track in interval_tracks:
            m = track.movement.value
            interval_confidences.append(sum(track.confidences) / len(track.confidences))
            if m not in mc_map:
                mc_map[m] = {"movement": m, "vehicleClass": track.vehicle_class.value, "count": 0, "confidences": []}
            mc_map[m]["count"] += 1
            mc_map[m]["confidences"].append(sum(track.confidences) / len(track.confidences))

        for m, data in mc_map.items():
            avg_conf = sum(data["confidences"]) / len(data["confidences"]) if data["confidences"] else 0.5
            movement_counts.append({
                "movement": m,
                "vehicleClass": data["vehicleClass"],
                "aiCount": data["count"],
                "finalCount": data["count"],
                "confidence": round(avg_conf, 3),
            })
            if avg_conf < 0.85:
                qa_flags.append({
                    "flagType": "OCCLUSION",
                    "startTime": start_sec,
                    "endTime": end_sec,
                    "movement": m,
                    "confidence": round(avg_conf, 3),
                    "reason": f"Low confidence for {m}",
                    "action": "Manual review required",
                })

        avg_interval_conf = sum(interval_confidences) / len(interval_confidences) if interval_confidences else 0.9
        intervals.append({
            "intervalMinutes": interval_minutes,
            "startTimeSec": start_sec,
            "endTimeSec": end_sec,
            "isPeakHour": is_peak,
            "peakType": "AM" if 7 <= hour <= 9 else ("PM" if 16 <= hour <= 18 else None),
            "confidence": round(avg_interval_conf, 3),
            "movementCounts": movement_counts,
        })

    track_outputs = [
        {
            "trackId": t.track_id,
            "vehicleClass": t.vehicle_class.value,
            "entryZone": t.entry_zone,
            "exitZone": t.exit_zone,
            "movement": t.movement.value if t.movement else None,
            "startFrame": t.frames[0] if t.frames else 0,
            "endFrame": t.frames[-1] if t.frames else 0,
            "confidence": round(sum(t.confidences) / len(t.confidences), 3) if t.confidences else 0,
        }
        for t in tracks.values() if t.movement
    ]

    overall_confidence = (
        sum(i["confidence"] for i in intervals) / len(intervals) if intervals else 0.9
    )

    return {
        "tracks": track_outputs[:500],
        "intervals": intervals,
        "qaFlags": qa_flags[:50],
        "overallConfidence": round(overall_confidence, 3),
        "framesProcessed": frames_processed,
        "detectionModel": model_name,
        "modelPreset": model_preset,
        "modelRequested": model_requested,
        "modelFallbackReason": model_fallback_reason,
        "inferenceDevice": device,
        "durationSeconds": actual_duration,
        "countsFromSimulation": False,
    }


def process_video(
    video_path: str,
    entry_zones: list[dict],
    exit_zones: list[dict],
    duration_seconds: float | None = None,
    weather: str | None = None,
    interval_minutes: int = 15,
    model_preset: str | None = None,
) -> dict[str, Any]:
    if not os.path.exists(video_path):
        if ALLOW_SIMULATION:
            return simulate_counts_if_no_video(duration_seconds or 7200, interval_minutes)
        raise FileNotFoundError(f"Video file not found: {video_path}")

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        if ALLOW_SIMULATION:
            return simulate_counts_if_no_video(duration_seconds or 7200, interval_minutes)
        raise RuntimeError(f"Cannot open video: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    frame_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    frame_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frame_area = frame_width * frame_height
    actual_duration = total_frames / fps if fps > 0 else (duration_seconds or 7200)

    sample_interval = max(1, int(fps / settings.sample_fps))
    zones_entry = [Zone(z["id"], z.get("direction", ""), z.get("movement", ""), z["points"]) for z in entry_zones]
    zones_exit = [Zone(z["id"], z.get("direction", ""), z.get("movement", ""), z["points"]) for z in exit_zones]
    device = get_yolo_device()

    requested_model, preset_key = resolve_model_name(model_preset)
    models_to_try = fallback_models(requested_model)
    last_error: Exception | None = None

    try:
        from ultralytics import YOLO
    except Exception:
        cap.release()
        if ALLOW_SIMULATION:
            return simulate_counts_if_no_video(actual_duration, interval_minutes)
        raise RuntimeError("YOLO/Ultralytics is not available")

    try:
        for attempt, model_name in enumerate(models_to_try):
            fallback_reason = None
            if attempt > 0:
                fallback_reason = (
                    f"GPU memory limit — switched from {models_to_try[attempt - 1]} to {model_name}"
                )
                _clear_gpu_cache()

            model = None
            try:
                model = YOLO(model_name)
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                tracks, qa_flags, frames_processed = _run_inference(
                    model, device, cap, sample_interval,
                    zones_entry, zones_exit,
                    frame_width, frame_height, frame_area,
                    fps, weather,
                )
                return _build_result(
                    tracks, qa_flags, frames_processed, actual_duration, interval_minutes,
                    fps, model_name, preset_key, requested_model, fallback_reason, device,
                )
            except Exception as err:
                last_error = err
                if _is_gpu_oom(err) and attempt < len(models_to_try) - 1:
                    continue
                break
            finally:
                if model is not None:
                    del model
                _clear_gpu_cache()
    finally:
        cap.release()

    if last_error and _is_gpu_oom(last_error):
        raise RuntimeError(
            "Not enough GPU memory to count this video. In Team settings choose "
            "'Fast — low memory', shorten the clip, or close other GPU apps."
        ) from last_error
    if last_error:
        raise last_error

    if ALLOW_SIMULATION:
        return simulate_counts_if_no_video(actual_duration, interval_minutes)
    raise RuntimeError("Video processing failed — no detections produced")


def download_and_process(
    storage_client,
    bucket: str,
    video_key: str,
    entry_zones: list[dict],
    exit_zones: list[dict],
    duration_seconds: float | None = None,
    weather: str | None = None,
    model_preset: str | None = None,
) -> dict[str, Any]:
    tmp_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
            tmp_path = tmp.name
            storage_client.download_file(bucket, video_key, tmp_path)
        return process_video(
            tmp_path, entry_zones, exit_zones,
            duration_seconds, weather, model_preset=model_preset,
        )
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
