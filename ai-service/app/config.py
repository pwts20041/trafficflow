from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    redis_url: str = "redis://localhost:6379"
    database_url: str = "postgresql://trafficflow:trafficflow@localhost:5432/trafficflow"
    storage_endpoint: str = "http://localhost:9000"
    storage_access_key: str = "minioadmin"
    storage_secret_key: str = "minioadmin"
    storage_bucket: str = "trafficflow-videos"
    storage_region: str = "us-east-1"
    # yolo11m = default when auto picks for 8 GB+ GPUs; customers use Team UI presets instead
    model_name: str = ""
    model_preset: str = "auto"
    sample_fps: float = 2.0
    confidence_threshold: float = 0.35
    # auto | cpu | 0 | cuda:0 | mps — auto picks NVIDIA CUDA, then Apple MPS, else CPU
    yolo_device: str = "auto"

    class Config:
        env_file = ".env"


settings = Settings()
