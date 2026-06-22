# Installs the TrafficFlow local helper (runs at Windows logon) so the web app can start AI with one click.
$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
$AgentDir = Join-Path $Root "local-agent"
$Venv = Join-Path $AgentDir ".venv"
$Python = Join-Path $Venv "Scripts\python.exe"

Write-Host "Installing local helper (one-click counting engine)..." -ForegroundColor Cyan

if (-not (Test-Path $Venv)) {
    python -m venv $Venv
}
& $Python -m pip install -q -r (Join-Path $AgentDir "requirements.txt")

$TaskName = "TrafficFlowLocalAgent"
$Action = New-ScheduledTaskAction `
    -Execute $Python `
    -Argument "`"$AgentDir\agent.py`"" `
    -WorkingDirectory $AgentDir
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Force | Out-Null

# Start now
$env:TRAFFICFLOW_ROOT = $Root
Start-Process -WindowStyle Hidden -FilePath $Python -ArgumentList "`"$AgentDir\agent.py`"" -WorkingDirectory $AgentDir

Start-Sleep -Seconds 2
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:3939/health" -TimeoutSec 5 | Out-Null
    Write-Host "Local helper running on http://127.0.0.1:3939" -ForegroundColor Green
} catch {
    Write-Host "Local helper installed; it will start at next sign-in if not running yet." -ForegroundColor Yellow
}

Write-Host "In the web app, click 'Start counting engine' before processing videos." -ForegroundColor Green
