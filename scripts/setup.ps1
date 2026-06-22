# First-time setup — run once (or when start.ps1 detects missing pieces).
$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
Set-Location $Root

Write-Host ""
Write-Host "=== TrafficFlow first-time setup ===" -ForegroundColor Cyan
Write-Host ""

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Docker Desktop is required. Install from https://www.docker.com/products/docker-desktop/" -ForegroundColor Red
    exit 1
}

Write-Host "[1/5] Starting database and storage..." -ForegroundColor Cyan
docker compose up -d postgres redis minio
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "[2/5] Web app dependencies..." -ForegroundColor Cyan
if (-not (Test-Path "web\.env")) {
    Copy-Item ".env.example" "web\.env"
    Write-Host "  Created web\.env from template"
}
Set-Location "$Root\web"
if (-not (Test-Path "node_modules")) {
    npm install
}

Write-Host "[3/5] Database schema..." -ForegroundColor Cyan
npx prisma db push
if ($LASTEXITCODE -ne 0) { exit 1 }
npm run db:seed

Write-Host "[4/5] AI counting engine (auto GPU or CPU)..." -ForegroundColor Cyan
Set-Location "$Root\ai-service"
& "$Root\ai-service\scripts\install-ai.ps1"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "[5/6] Local helper (one-click engine start from web app)..." -ForegroundColor Cyan
& "$Root\scripts\install-local-agent.ps1"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "[6/6] Done." -ForegroundColor Green
Set-Location $Root
Write-Host ""
Write-Host "Setup complete. Open the app and click 'Start counting engine'." -ForegroundColor Green
Write-Host "Or run:  .\scripts\start.ps1  (legacy — opens dev windows)" -ForegroundColor Gray
Write-Host ""
