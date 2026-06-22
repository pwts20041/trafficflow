# Native GPU setup (Windows) — run ai-service with NVIDIA GPU outside CPU-only Docker.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -U pip

# CUDA 12.4 wheels — see https://pytorch.org for other driver/CUDA versions
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt

python -c "import torch; print('CUDA available:', torch.cuda.is_available()); print('GPU:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'none')"

Write-Host ""
Write-Host "Start AI service with GPU:"
Write-Host "  .\.venv\Scripts\Activate.ps1"
Write-Host "  `$env:YOLO_DEVICE='auto'; uvicorn app.main:app --host 0.0.0.0 --port 8000"
Write-Host "Verify: curl http://localhost:8000/health"
