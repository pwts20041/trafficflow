"""Resolve YOLO inference device: NVIDIA CUDA, Apple MPS, or CPU."""

from __future__ import annotations

import logging
from typing import Any

from app.config import settings
from app.model_select import get_model_info

logger = logging.getLogger(__name__)

_cached_device: str | None = None


def resolve_yolo_device() -> str:
    """Pick device from YOLO_DEVICE env or auto-detect best available accelerator."""
    requested = (settings.yolo_device or "auto").strip().lower()
    if requested not in ("", "auto"):
        logger.info("YOLO device (configured): %s", settings.yolo_device)
        return settings.yolo_device

    try:
        import torch

        if torch.cuda.is_available():
            name = torch.cuda.get_device_name(0)
            logger.info("YOLO device (auto): CUDA GPU — %s", name)
            return "0"

        if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            logger.info("YOLO device (auto): Apple MPS")
            return "mps"
    except Exception as err:
        logger.warning("YOLO device auto-detect failed: %s", err)

    logger.info("YOLO device (auto): CPU")
    return "cpu"


def get_yolo_device() -> str:
    global _cached_device
    if _cached_device is None:
        _cached_device = resolve_yolo_device()
    return _cached_device


def get_device_info() -> dict[str, Any]:
    """Runtime info for /health and debugging on user laptops."""
    model_info = get_model_info()
    info: dict[str, Any] = {
        "configured": settings.yolo_device,
        "active": get_yolo_device(),
        "model": model_info["model"],
        "modelPreset": model_info["preset"],
        "vramGb": model_info.get("vramGb"),
    }
    try:
        import torch

        info["torchVersion"] = torch.__version__
        info["cudaAvailable"] = torch.cuda.is_available()
        info["mpsAvailable"] = bool(
            getattr(torch.backends, "mps", None) and torch.backends.mps.is_available()
        )
        if torch.cuda.is_available():
            info["gpuName"] = torch.cuda.get_device_name(0)
            info["gpuCount"] = torch.cuda.device_count()
    except Exception as err:
        info["torchError"] = str(err)
    return info
