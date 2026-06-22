# Start TrafficFlow — one command for daily use.
param(
    [switch]$Setup
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
Set-Location $Root

function Needs-Setup {
    return (-not (Test-Path "web\node_modules")) `
        -or (-not (Test-Path "web\.env")) `
        -or (-not (Test-Path "ai-service\.venv"))
}

if ($Setup -or (Needs-Setup)) {
    & "$Root\scripts\setup.ps1"
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host ""
Write-Host "=== Starting TrafficFlow ===" -ForegroundColor Cyan

Write-Host "Infrastructure (database, storage)..." -ForegroundColor Gray
docker compose up -d postgres redis minio 2>$null

$aiCmd = @"
Set-Location '$Root\ai-service'
& .\.venv\Scripts\Activate.ps1
`$env:YOLO_DEVICE = 'auto'
Write-Host 'AI counting engine on http://localhost:8000' -ForegroundColor Cyan
uvicorn app.main:app --host 0.0.0.0 --port 8000
"@

$workerCmd = @"
Set-Location '$Root\web'
Write-Host 'Background worker (video processing queue)' -ForegroundColor Cyan
npm run worker
"@

$webCmd = @"
Set-Location '$Root\web'
Write-Host 'Web app on http://localhost:3000' -ForegroundColor Cyan
npm run dev
"@

Start-Process powershell -ArgumentList "-NoExit", "-Command", $aiCmd
Start-Sleep -Seconds 2
Start-Process powershell -ArgumentList "-NoExit", "-Command", $workerCmd
Start-Sleep -Seconds 1
Start-Process powershell -ArgumentList "-NoExit", "-Command", $webCmd

Write-Host ""
Write-Host "Opening browser in a few seconds..." -ForegroundColor Green
Start-Sleep -Seconds 8

try {
    $health = Invoke-RestMethod -Uri "http://localhost:8000/health" -TimeoutSec 5
    $inf = $health.inference
    if ($inf.gpuName) {
        Write-Host "AI using GPU: $($inf.gpuName)" -ForegroundColor Green
    } elseif ($inf.active -eq "mps") {
        Write-Host "AI using Apple GPU (MPS)" -ForegroundColor Green
    } else {
        Write-Host "AI using CPU (no GPU detected — counts still work)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "AI service still starting — check the 'AI counting engine' window if needed" -ForegroundColor Yellow
}

Start-Process "http://localhost:3000"

Write-Host ""
Write-Host "TrafficFlow is running. Three windows opened (AI, worker, web)." -ForegroundColor Green
Write-Host "To stop: close those windows and run  docker compose stop" -ForegroundColor Gray
Write-Host ""
