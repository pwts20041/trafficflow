#!/usr/bin/env bash
# Native GPU setup (Linux/WSL) — run ai-service on the host GPU, not CPU Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

python -m venv .venv
source .venv/bin/activate
pip install -U pip

# CUDA 12.4 wheels — adjust at https://pytorch.org if your driver differs
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt

python - <<'PY'
import torch
print("CUDA available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("GPU:", torch.cuda.get_device_name(0))
PY

echo ""
echo "Start AI service with GPU:"
echo "  source .venv/bin/activate && YOLO_DEVICE=auto uvicorn app.main:app --host 0.0.0.0 --port 8000"
echo "Verify: curl http://localhost:8000/health"
