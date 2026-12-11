# ==============================================================================
# setup-xampp.ps1 — Hỗ trợ cấu hình Scholyx với XAMPP trên Windows
# - Tạo backend\.env từ backend\.env.example nếu chưa có
# - Kiểm tra php.ini của XAMPP (pdo_pgsql, pgsql, mbstring, openssl, curl, fileinfo)
# - Cài đặt Composer autoload cho Backend PHP
# - Hướng dẫn cấu hình VirtualHost / Alias cho Apache XAMPP
# ==============================================================================
param(
    [string]$XamppPath = "C:\xampp"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

Write-Host "=== CẤU HÌNH SCHOLYX CHO XAMPP ($XamppPath) ===" -ForegroundColor Cyan

$phpExe = Join-Path $XamppPath "php\php.exe"
$phpIni = Join-Path $XamppPath "php\php.ini"

if (Test-Path $phpExe) {
    Write-Host "[OK] Tìm thấy PHP của XAMPP tại: $phpExe" -ForegroundColor Green
} else {
    Write-Host "[WARN] Không tìm thấy $phpExe. Sử dụng lệnh php trong PATH hệ thống." -ForegroundColor Yellow
    $phpExe = "php"
}

if (Test-Path $phpIni) {
    Write-Host "[INFO] File cấu hình PHP của XAMPP: $phpIni" -ForegroundColor Cyan
    Write-Host "       Hãy đảm bảo các dòng sau đã bỏ dấu chấm phẩy (;) ở đầu:"
    Write-Host "         extension=pdo_pgsql" -ForegroundColor Yellow
    Write-Host "         extension=pgsql" -ForegroundColor Yellow
    Write-Host "         extension=mbstring" -ForegroundColor Yellow
    Write-Host "         extension=openssl" -ForegroundColor Yellow
    Write-Host "         extension=curl" -ForegroundColor Yellow
    Write-Host "         extension=fileinfo" -ForegroundColor Yellow
}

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
Write-Host "=== CẤU HÌNH APACHE VIRTUAL HOST TRÊN XAMPP (TÙY CHỌN) ===" -ForegroundColor Cyan
Write-Host "Thêm đoạn cấu hình sau vào C:\xampp\apache\conf\extra\httpd-vhosts.conf:"
Write-Host @"
<VirtualHost *:80>
    ServerName scholyx.local
    DocumentRoot "$backendPublic"
    <Directory "$backendPublic">
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
"@ -ForegroundColor Gray
Write-Host "Hoặc chạy trực tiếp thông qua script: .\scripts\windows\start-project.ps1" -ForegroundColor Green
