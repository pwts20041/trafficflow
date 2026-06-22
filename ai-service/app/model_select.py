"""Resolve YOLO weights from presets or GPU memory — customers never edit MODEL_NAME."""

from __future__ import annotations

import logging

from app.config import settings
from app.device import get_yolo_device

logger = logging.getLogger(__name__)

PRESET_TO_MODEL: dict[str, str] = {
    "fast": "yolo11n.pt",
    "balanced": "yolo11s.pt",
    "accurate": "yolo11m.pt",
    "best": "yolo11l.pt",
}

MODEL_FALLBACK_ORDER = ["yolo11l.pt", "yolo11m.pt", "yolo11s.pt", "yolo11n.pt"]

PRESET_LABELS: dict[str, str] = {
    "auto": "Automatic (recommended)",
    "fast": "Fast — low memory",
    "balanced": "Balanced",
    "accurate": "Accurate",
    "best": "Best accuracy — needs 8 GB+ GPU",
    "override": "Server override",
}


def _cuda_vram_gb() -> float | None:
    try:
        import torch

        if not torch.cuda.is_available():
            return None
        props = torch.cuda.get_device_properties(0)
        return props.total_memory / (1024**3)
    except Exception:
        return None


def _auto_model_for_device() -> str:
    device = get_yolo_device()
    if device in ("cpu", "mps"):
        logger.info("Model (auto): yolo11s.pt — %s inference", device)
        return "yolo11s.pt"

    vram_gb = _cuda_vram_gb()
    if vram_gb is not None and vram_gb <= 4:
        logger.info("Model (auto): yolo11s.pt — %.1f GB VRAM", vram_gb)
        return "yolo11s.pt"
    if vram_gb is not None and vram_gb <= 8:
        logger.info("Model (auto): yolo11m.pt — %.1f GB VRAM", vram_gb)
        return "yolo11m.pt"
    logger.info("Model (auto): yolo11m.pt — %s GB VRAM", f"{vram_gb:.1f}" if vram_gb else "unknown")
    return "yolo11m.pt"


def normalize_preset(preset: str | None) -> str:
    value = (preset or settings.model_preset or "auto").strip().lower()
    if value in PRESET_TO_MODEL or value == "auto":
        return value
    return "auto"


def resolve_model_name(request_preset: str | None = None) -> tuple[str, str]:
    """Return (weights filename, effective preset key)."""
    explicit = (settings.model_name or "").strip()
    if explicit:
        logger.info("Model (MODEL_NAME override): %s", explicit)
        return explicit, "override"

    preset = normalize_preset(request_preset)
    if preset == "auto":
        return _auto_model_for_device(), "auto"
    model = PRESET_TO_MODEL[preset]
    logger.info("Model (preset %s): %s", preset, model)
    return model, preset


def fallback_models(start_model: str) -> list[str]:
    """Smaller models to try after CUDA OOM, starting from start_model."""
    try:
        idx = MODEL_FALLBACK_ORDER.index(start_model)
    except ValueError:
        return [start_model, *MODEL_FALLBACK_ORDER]
    return MODEL_FALLBACK_ORDER[idx:]


def get_model_info(request_preset: str | None = None) -> dict[str, object]:
    model, preset = resolve_model_name(request_preset)
    info: dict[str, object] = {
        "preset": preset,
        "presetLabel": PRESET_LABELS.get(preset, preset),
        "model": model,
        "presets": {
            key: {"model": PRESET_TO_MODEL[key], "label": PRESET_LABELS[key]}
            for key in PRESET_TO_MODEL
        },
        "autoRecommended": _auto_model_for_device(),
    }
    vram = _cuda_vram_gb()
    if vram is not None:
        info["vramGb"] = round(vram, 1)
    return info
