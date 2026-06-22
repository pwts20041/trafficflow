# Installs AI service Python env - GPU if NVIDIA detected, otherwise CPU.
$ErrorActionPreference = "Stop"
$AiRoot = Split-Path $PSScriptRoot -Parent
Set-Location $AiRoot

Write-Host "Setting up AI counting engine..." -ForegroundColor Cyan

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "Python not found. Install Python 3.11+ from https://www.python.org/downloads/" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path ".venv")) {
    python -m venv .venv
}

& .\.venv\Scripts\Activate.ps1
python -m pip install -U pip -q

$hasNvidia = $false
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
    & nvidia-smi 1>$null 2>$null
    if ($LASTEXITCODE -eq 0) { $hasNvidia = $true }
}

Write-Host "Installing Python packages..." -ForegroundColor Gray
pip install -r requirements.txt -q

if ($hasNvidia) {
    Write-Host "NVIDIA GPU detected - installing CUDA PyTorch (after ultralytics)" -ForegroundColor Green
    pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124 --force-reinstall -q
} else {
    Write-Host "No NVIDIA GPU - using CPU PyTorch" -ForegroundColor Yellow
}

& .\.venv\Scripts\python.exe -c @"
import torch
cuda = torch.cuda.is_available()
mps = getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available()
if cuda:
    print('Ready: GPU -', torch.cuda.get_device_name(0))
elif mps:
    print('Ready: Apple MPS')
else:
    print('Ready: CPU only')
"@

Write-Host "AI engine installed." -ForegroundColor Green
