# ==============================================================================
# setup-laragon.ps1 — Hỗ trợ cấu hình Scholyx với Laragon trên Windows
# - Tạo backend\.env từ backend\.env.example nếu chưa có
# - Kiểm tra PHP & PostgreSQL trên Laragon
# - Hướng dẫn cấu hình VirtualHost scholyx.local trên Laragon
# ==============================================================================
param(
    [string]$LaragonPath = "C:\laragon"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

Write-Host "=== CẤU HÌNH SCHOLYX CHO LARAGON ($LaragonPath) ===" -ForegroundColor Cyan

# Tạo backend\.env nếu chưa tồn tại
$envExample = Join-Path $RootDir "backend\.env.example"
$envFile = Join-Path $RootDir "backend\.env"
if (-not (Test-Path $envFile)) {
    Copy-Item $envExample $envFile
    Write-Host "[OK] Đã tạo file backend\.env từ backend\.env.example" -ForegroundColor Green
} else {
    Write-Host "[OK] File backend\.env đã tồn tại (không ghi đè)." -ForegroundColor Green
}

# Chạy composer dump-autoload nếu có composer
$composerCmd = Get-Command composer -ErrorAction SilentlyContinue
if ($composerCmd) {
    Push-Location (Join-Path $RootDir "backend")
    & composer dump-autoload -o
    Pop-Location
    Write-Host "[OK] Đã cập nhật Composer PSR-4 autoload." -ForegroundColor Green
}

$backendPublic = (Join-Path $RootDir "backend\public") -replace "\\", "/"
Write-Host ""
Write-Host "=== CẤU HÌNH APACHE VIRTUAL HOST TRÊN LARAGON ===" -ForegroundColor Cyan
Write-Host "Trong Laragon: Menu -> Apache -> sites-enabled -> Tạo file auto.scholyx.local.conf:"
Write-Host @"
<VirtualHost *:80>
    DocumentRoot "$backendPublic"
    ServerName scholyx.local
    <Directory "$backendPublic">
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
"@ -ForegroundColor Gray
Write-Host "Bật extension pdo_pgsql và pgsql trong: Menu -> PHP -> Extensions -> pdo_pgsql, pgsql" -ForegroundColor Yellow
Write-Host "Hoặc khởi chạy nhanh bằng: .\scripts\windows\start-project.ps1" -ForegroundColor Green
