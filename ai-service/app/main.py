from fastapi import Depends, FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Any
import os

from app.pipeline.processor import process_video, simulate_counts_if_no_video, download_and_process
from app.benchmark import benchmark_accuracy
from app.storage import get_storage_client
from app.config import settings
from app.device import get_device_info
from app.model_select import get_model_info, PRESET_LABELS, PRESET_TO_MODEL

ALLOW_SIMULATION = os.environ.get("ALLOW_SIMULATION_COUNTS", "false").lower() == "true"
API_KEY = os.environ.get("AI_SERVICE_API_KEY", "")
REQUIRE_API_KEY = os.environ.get("NODE_ENV", "").lower() == "production" or os.environ.get("REQUIRE_AI_API_KEY", "").lower() == "true"

app = FastAPI(title="TrafficFlow AI Service", version="1.0.0")

_origins = os.environ.get("AI_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def verify_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if REQUIRE_API_KEY and not API_KEY:
        raise HTTPException(status_code=503, detail="AI_SERVICE_API_KEY must be configured")
    if not API_KEY:
        return
    if x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


class ZonePoint(BaseModel):
    id: str
    direction: str = ""
    movement: str = ""
    points: list[list[float]]


class ProcessRequest(BaseModel):
    videoPath: str | None = None
    videoKey: str | None = None
    entryZones: list[ZonePoint] = []
    exitZones: list[ZonePoint] = []
    durationSeconds: float | None = 7200
    weather: str | None = None
    intervalMinutes: int = 15
    modelPreset: str | None = None


class BenchmarkRequest(BaseModel):
    aiCounts: dict[str, int]
    humanCounts: dict[str, int]
    weather: str | None = None
    cameraAngle: str | None = None
    intersectionType: str | None = None


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "trafficflow-ai",
        "inference": get_device_info(),
    }


@app.post("/process")
def process_video_endpoint(req: ProcessRequest, _: None = Depends(verify_api_key)) -> dict[str, Any]:
    entry = [z.model_dump() for z in req.entryZones]
    exit_z = [z.model_dump() for z in req.exitZones]

    if not entry or not exit_z:
        raise HTTPException(status_code=400, detail="Entry and exit zones are required")

    if req.videoPath:
        try:
            result = process_video(
                req.videoPath, entry, exit_z,
                req.durationSeconds, req.weather, req.intervalMinutes,
                req.modelPreset,
            )
            result.setdefault("countsFromSimulation", False)
            return result
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    if req.videoKey:
        try:
            result = download_and_process(
                get_storage_client(),
                settings.storage_bucket,
                req.videoKey,
                entry,
                exit_z,
                req.durationSeconds,
                req.weather,
                req.modelPreset,
            )
            result.setdefault("countsFromSimulation", False)
            return result
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to process video from storage: {e}")

    if not ALLOW_SIMULATION:
        raise HTTPException(status_code=400, detail="videoKey or videoPath is required")
    return simulate_counts_if_no_video(req.durationSeconds or 7200, req.intervalMinutes)


@app.post("/benchmark")
def benchmark_endpoint(req: BenchmarkRequest, _: None = Depends(verify_api_key)) -> dict[str, Any]:
    return benchmark_accuracy(
        req.aiCounts,
        req.humanCounts,
        req.weather,
        req.cameraAngle,
        req.intersectionType,
    )


@app.get("/models")
def models_endpoint(_: None = Depends(verify_api_key)) -> dict[str, Any]:
    info = get_model_info()
    return {
        **info,
        "presetLabels": PRESET_LABELS,
        "presetModels": PRESET_TO_MODEL,
    }
