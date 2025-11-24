# Script para hacer build y preparar para deploy en Contabo

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SYREIAX - Build y Deploy" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Preguntar por la URL del backend
$apiUrl = Read-Host "Ingresa la URL de tu servidor Contabo (ej: https://tu-dominio.com)"

if ([string]::IsNullOrWhiteSpace($apiUrl)) {
    Write-Host "Error: Debes ingresar una URL" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "1. Configurando variables de entorno..." -ForegroundColor Yellow

# Crear archivo .env
$envContent = "VITE_API_URL=$apiUrl"
Set-Content -Path "app-movil\.env.production" -Value $envContent

Write-Host "   [OK] Archivo .env.production creado" -ForegroundColor Green

Write-Host ""
Write-Host "2. Instalando dependencias..." -ForegroundColor Yellow
Set-Location app-movil
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "   [ERROR] Fallo al instalar dependencias" -ForegroundColor Red
    exit 1
}
Write-Host "   [OK] Dependencias instaladas" -ForegroundColor Green

Write-Host ""
Write-Host "3. Haciendo build de producción..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "   [ERROR] Fallo al hacer build" -ForegroundColor Red
    exit 1
}
Write-Host "   [OK] Build completado" -ForegroundColor Green

Set-Location ..

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Build completado!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Archivos listos en: app-movil\dist\" -ForegroundColor Yellow
Write-Host ""
Write-Host "Siguiente paso:" -ForegroundColor Cyan
Write-Host "1. Sube la carpeta 'dist' a tu servidor Contabo" -ForegroundColor White
Write-Host "2. Colócala en: /var/www/Dashboard/app-movil/dist/" -ForegroundColor White
Write-Host ""
Write-Host "O sube todo el proyecto Dashboard a /var/www/" -ForegroundColor White
Write-Host ""




