# GrievAI One-Click Local Offline Demo Launcher (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = Join-Path $Root "venv\Scripts\python.exe"
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

Write-Host "=== GrievAI Local Demo Launcher ===" -ForegroundColor Cyan

# Ensure local Ollama AI daemon is listening on 127.0.0.1:11434
$ollamaUp = $false
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -Method Get -TimeoutSec 2 | Out-Null
    $ollamaUp = $true
} catch {
    $ollamaUp = $false
}
if (-not $ollamaUp -and (Get-Command ollama -ErrorAction SilentlyContinue)) {
    Write-Host "Starting local Ollama AI engine (http://127.0.0.1:11434)..." -ForegroundColor Green
    Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 3
}

# Pre-warm bge-m3 and llama3 in background so first UI submission is fast
try {
    Write-Host "Pre-warming local AI models (bge-m3 + llama3)..." -ForegroundColor DarkCyan
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/embeddings" -Method Post -ContentType "application/json" -Body '{"model":"bge-m3","prompt":"warmup"}' -TimeoutSec 60 | Out-Null
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/generate" -Method Post -ContentType "application/json" -Body '{"model":"llama3","prompt":"OK","stream":false}' -TimeoutSec 90 | Out-Null
} catch {
    Write-Host "Note: Ollama pre-warm skipped or offline; deterministic fallback remains active." -ForegroundColor Yellow
}

# Ensure offline DB is migrated and seeded if absent
$DbFile = Join-Path $BackendDir "grievai_offline.db"
if (-not (Test-Path $DbFile)) {
    Write-Host "Initializing local SQLite demo database..." -ForegroundColor Yellow
    Push-Location $BackendDir
    & $Python -m alembic upgrade head
    & $Python seed.py
    Pop-Location
}

Write-Host "Starting Backend API (http://127.0.0.1:8000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$BackendDir'; & '$Python' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

Write-Host "Starting Background Worker (15-min clustering & SLA scan)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$BackendDir'; & '$Python' -m app.worker --interval-minutes 15"

Write-Host "Starting Frontend Dev Server (http://127.0.0.1:5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$FrontendDir'; npm run dev -- --host 127.0.0.1 --port 5173"

Write-Host ""
Write-Host "Demo URLs:" -ForegroundColor Cyan
Write-Host "  App UI      : http://127.0.0.1:5173"
Write-Host "  API Swagger : http://127.0.0.1:8000/docs"
Write-Host "  Health Check: http://127.0.0.1:8000/health"
Write-Host ""
Write-Host "Demo Accounts (Password: password123):" -ForegroundColor Cyan
Write-Host "  Student   : student@example.com              (Anant Raj - 241001020020)"
Write-Host "  Authority : anindya.biswas@institution.edu   (Dr. Anindya Kumar Biswas - Estate)"
Write-Host "  Admin     : admin@example.com                (Ishan Ghosh - Ombudsman/Admin)"
