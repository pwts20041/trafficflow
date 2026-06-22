# Backup Postgres + MinIO (run on a schedule or before upgrades)
param(
  [string]$BackupDir = "$PSScriptRoot\..\backups"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dest = Join-Path $BackupDir $stamp
New-Item -ItemType Directory -Force -Path $dest | Out-Null

Write-Host "Backing up to $dest" -ForegroundColor Cyan

docker compose -f "$Root\docker-compose.yml" exec -T postgres pg_dump -U trafficflow trafficflow |
  Out-File -Encoding utf8 (Join-Path $dest "trafficflow.sql")

Write-Host "Postgres dump saved." -ForegroundColor Green
Write-Host "For MinIO/S3, use your provider snapshot or mc mirror to $dest\minio" -ForegroundColor Yellow
