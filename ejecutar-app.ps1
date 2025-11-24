# Script para ejecutar la aplicación completa
# Backend (Flask) + Frontend (React)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SYREIAX GLOBAL - Iniciando App" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Verificar que estamos en el directorio correcto
if (-not (Test-Path "app.py")) {
    Write-Host "Error: No se encuentra app.py" -ForegroundColor Red
    Write-Host "Ejecuta este script desde la carpeta Dashboard" -ForegroundColor Yellow
    exit 1
}

# Verificar Python
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Python no encontrado" -ForegroundColor Red
    Write-Host "Instala Python desde python.org" -ForegroundColor Yellow
    exit 1
}

# Verificar Node.js
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Node.js no encontrado" -ForegroundColor Red
    Write-Host "Instala Node.js desde nodejs.org" -ForegroundColor Yellow
    exit 1
}

Write-Host "Iniciando Backend (Flask)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PWD'; python app.py" -WindowStyle Normal

Write-Host "Esperando 3 segundos..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

Write-Host "Iniciando Frontend (React)..." -ForegroundColor Green
Set-Location app-movil
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PWD'; npm run dev" -WindowStyle Normal
Set-Location ..

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  App iniciada!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "URLs disponibles:" -ForegroundColor Yellow
Write-Host "  - Backend API: http://localhost:5000" -ForegroundColor White
Write-Host "  - Dashboard: http://localhost:5000" -ForegroundColor White
Write-Host "  - App Movil: http://localhost:5173" -ForegroundColor White
Write-Host ""
Write-Host "Para acceder desde tu celular:" -ForegroundColor Yellow
Write-Host "  - Encuentra la IP de tu PC: ipconfig" -ForegroundColor White
Write-Host "  - Accede desde: http://TU_IP:5173" -ForegroundColor White
Write-Host ""
Write-Host "Presiona Ctrl+C en cada ventana para detener" -ForegroundColor Yellow
Write-Host ""



