# ==============================================================================
# stop-project.ps1 — Dừng các tiến trình dev của Scholyx được khởi tạo bởi start-project.ps1
# Lưu ý an toàn: Chỉ dừng tiến trình được lưu trong file PID, không kill tiến trình hệ thống.
# ==============================================================================
$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$LogDir = Join-Path $RootDir "backend\storage\logs"

Write-Host "=== DỪNG TIẾN TRÌNH DEV SCHOLYX ===" -ForegroundColor Cyan

foreach ($pidFile in @("ai-service.pid", "backend-php.pid", "frontend-vite.pid")) {
    $fullPath = Join-Path $LogDir $pidFile
    if (Test-Path $fullPath) {
        $procId = (Get-Content $fullPath -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
        if ($procId -match '^\d+$') {
            $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
            if ($proc) {
                Start-Process -FilePath "taskkill.exe" -ArgumentList "/PID $procId /T /F" -Wait -WindowStyle Hidden -ErrorAction SilentlyContinue | Out-Null
                Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                Write-Host "[OK] Đã dừng tiến trình PID $procId ($pidFile)." -ForegroundColor Green
            }
        }
        Remove-Item $fullPath -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "[OK] Hoàn tất." -ForegroundColor Green
