Write-Host "Starting NGO Donation Transparency Tracker..." -ForegroundColor Green

$root = Split-Path -Parent $PSScriptRoot

Write-Host "[1/2] Launching Go Gin REST API on http://localhost:8080 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; go run ./cmd/api"

Start-Sleep -Seconds 2

Write-Host "[2/2] Launching React + Vite Frontend on http://localhost:5173 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host ""
Write-Host "Both servers are starting in separate windows!" -ForegroundColor Green
Write-Host "  -> Frontend App : http://localhost:5173"
Write-Host "  -> Swagger Docs : http://localhost:8080/docs"
Write-Host "  -> Health Check : http://localhost:8080/api/v1/health"
