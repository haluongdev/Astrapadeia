# ==============================================================================
# start-project.ps1 — Khởi chạy hệ thống Scholyx (Laravel 13 Backend + React 19 Frontend)
# Lưu ý an toàn: Không bao giờ xóa hay reset Database hiện có.
# ==============================================================================
param(
    [switch]$OpenBrowser = $true
)

$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "   KHỞI ĐỘNG HỆ THỐNG SCHOLYX (LARAVEL 13 + REACT 19)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan

# 1. Đảm bảo backend\.env tồn tại
$envFile = Join-Path $BackendDir ".env"
$envExample = Join-Path $BackendDir ".env.example"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
    Copy-Item $envExample $envFile
    Write-Host "[INFO] Đã khởi tạo backend\.env từ backend\.env.example" -ForegroundColor Yellow
}

# 2. Kiểm tra PostgreSQL theo DB_PORT trong backend\.env (mặc định 5432)
$dbPort = 5432
if (Test-Path $envFile) {
    $portLine = Get-Content $envFile | Where-Object { $_ -match '^\s*DB_PORT\s*=\s*(\d+)' } | Select-Object -First 1
    if ($portLine -and $portLine -match '^\s*DB_PORT\s*=\s*(\d+)') {
        $dbPort = [int]$Matches[1]
    }
}
$pgConn = Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -eq $pgConn) {
    Write-Host "[WARN] PostgreSQL chưa lắng nghe trên cổng $dbPort. Hãy bật dịch vụ PostgreSQL trước khi đăng nhập!" -ForegroundColor Yellow
} else {
    Write-Host "[OK]   PostgreSQL đang hoạt động trên cổng $dbPort." -ForegroundColor Green
}

# 3. Khởi chạy Laravel 13 Backend trên cổng 4000 nếu chưa chạy
$phpPortConn = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -eq $phpPortConn) {
    Write-Host "[INFO] Đang khởi động Laravel 13 Backend tại http://localhost:4000 ..." -ForegroundColor Cyan
    $phpProcess = Start-Process -FilePath "php" -ArgumentList "artisan serve --host=0.0.0.0 --port=4000" -WorkingDirectory $BackendDir -PassThru -WindowStyle Minimized
    Set-Content -Path (Join-Path $BackendDir "storage\logs\backend-php.pid") -Value $phpProcess.Id
    Start-Sleep -Seconds 2
    Write-Host "[OK]   Laravel 13 Backend đã khởi động (PID: $($phpProcess.Id))." -ForegroundColor Green
} else {
    Write-Host "[OK]   Cổng 4000 đã có dịch vụ Backend lắng nghe." -ForegroundColor Green
}

# 4. Kiểm tra API Health
try {
    $health = Invoke-RestMethod -Uri "http://localhost:4000/api/health" -Method Get -TimeoutSec 5
    Write-Host "[OK]   API Health: $($health.status) | Framework: $($health.framework) | DB Connected: $($health.database.connected)" -ForegroundColor Green
} catch {
    Write-Host "[WARN] API Health trả về cảnh báo hoặc chưa kết nối DB: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 5. Khởi chạy React Frontend (Vite Dev Server) trên cổng 3000 nếu chưa chạy
$fePortConn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -eq $fePortConn) {
    Write-Host "[INFO] Đang khởi động React Frontend (Vite) tại http://localhost:3000 ..." -ForegroundColor Cyan
    $feProcess = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WorkingDirectory $FrontendDir -PassThru -WindowStyle Minimized
    Set-Content -Path (Join-Path $BackendDir "storage\logs\frontend-vite.pid") -Value $feProcess.Id
    Start-Sleep -Seconds 3
    Write-Host "[OK]   React Frontend đã khởi động (PID: $($feProcess.Id))." -ForegroundColor Green
} else {
    Write-Host "[OK]   Cổng 3000 đã có React Frontend lắng nghe." -ForegroundColor Green
}

if ($OpenBrowser) {
    Start-Process "http://localhost:3000"
}

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host " Frontend URL : http://localhost:3000" -ForegroundColor Green
Write-Host " Backend API  : http://localhost:4000/api/health" -ForegroundColor Green
Write-Host " Để dừng các tiến trình dev: .\scripts\windows\stop-project.ps1" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Cyan
