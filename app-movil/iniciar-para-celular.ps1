# Script para iniciar la app y mostrar la IP para acceso desde celular

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SYREIAX GLOBAL - Iniciar para Celular" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Obtener la IP local
$ipAddress = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" -or $_.IPAddress -like "10.*" -or $_.IPAddress -like "172.16.*" } | Select-Object -First 1).IPAddress

if (-not $ipAddress) {
    Write-Host "No se pudo detectar la IP local. Usando localhost." -ForegroundColor Yellow
    $ipAddress = "localhost"
}

Write-Host "IP de tu computadora: $ipAddress" -ForegroundColor Green
Write-Host ""
Write-Host "Para acceder desde tu celular:" -ForegroundColor Yellow
Write-Host "1. Asegurate de que tu celular este en la misma red WiFi" -ForegroundColor White
Write-Host "2. Abre el navegador en tu celular" -ForegroundColor White
Write-Host "3. Ingresa esta direccion:" -ForegroundColor White
Write-Host ""
Write-Host "   http://$ipAddress`:5173" -ForegroundColor Cyan -BackgroundColor Black
Write-Host ""
Write-Host "4. Agrega a pantalla de inicio para instalarla como app" -ForegroundColor White
Write-Host ""
Write-Host "Presiona Ctrl+C para detener el servidor" -ForegroundColor Gray
Write-Host ""

# Iniciar el servidor de desarrollo
npm run dev




