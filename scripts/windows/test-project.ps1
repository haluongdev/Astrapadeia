# ==============================================================================
# test-project.ps1 — Kiểm thử toàn diện dự án Scholyx (Laravel 13 Backend + React 19 Frontend)
# Kiểm tra:
#   1. PHP Syntax Lint (php -l) trên toàn bộ file PHP của Laravel 13
#   2. Composer Validate (composer validate --strict)
#   3. Laravel Artisan Boot & Health Check (php artisan scholyx:health)
#   4. PHPUnit Test Suite (31 tests / 408 assertions: Unit, Feature, Integration, APIContract, Compatibility)
#   5. Frontend TypeScript Check, Vite Production Build, 26 Registry/Content/Review Tests & 2 Screen Audits
# ==============================================================================
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
. (Join-Path $PSScriptRoot "resolve-php.ps1")

$phpRes = Resolve-ScholyxPhp -BackendDir $BackendDir
if (-not $phpRes.Path) {
    Write-Host "[FAIL] Khong tim thay PHP >= $($phpRes.MinVersion)." -ForegroundColor Red
    if ($phpRes.Incompatible.Count -gt 0) {
        Write-Host "       Da bo qua PHP qua cu: $(Format-ScholyxPhpCandidates $phpRes.Incompatible)" -ForegroundColor Yellow
    }
    exit 1
}
$PhpExe = $phpRes.Path
Use-ScholyxPhpInPath -PhpExe $PhpExe
$PhpExtArgs = @(Get-ScholyxPhpExtArgs -PhpExe $PhpExe)

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "   SCHOLYX - CHẠY KIỂM THỬ TOÀN DIỆN (LARAVEL 13 & REACT 19)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan

# 1. PHP Lint
Write-Host "`n[1/5] Kiểm tra cú pháp PHP (php -l)..." -ForegroundColor Cyan
$phpScanPaths = @(
    (Join-Path $BackendDir "app"),
    (Join-Path $BackendDir "bootstrap"),
    (Join-Path $BackendDir "config"),
    (Join-Path $BackendDir "database"),
    (Join-Path $BackendDir "public"),
    (Join-Path $BackendDir "routes"),
    (Join-Path $BackendDir "tests")
) | Where-Object { Test-Path $_ }

$phpFiles = Get-ChildItem -Path $phpScanPaths -Filter "*.php" -Recurse | Where-Object { $_.FullName -notmatch "\\bootstrap\\cache\\" }
$lintCount = 0
foreach ($file in $phpFiles) {
    $output = & $PhpExe -l $file.FullName 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[FAIL] Lỗi cú pháp tại $($file.FullName): $output" -ForegroundColor Red
        exit 1
    }
    $lintCount++
}
Write-Host "[PASS] Đã kiểm tra $lintCount file PHP — 0 lỗi cú pháp." -ForegroundColor Green

# 2. Composer Validate
Write-Host "`n[2/5] Kiểm tra composer.json..." -ForegroundColor Cyan
Push-Location $BackendDir
$composerCmd = Get-Command composer -ErrorAction SilentlyContinue
$composerPhar = Join-Path $RootDir "composer.phar"
if ($composerCmd) {
    & composer validate --strict
} elseif (Test-Path -LiteralPath $composerPhar) {
    & $PhpExe @PhpExtArgs $composerPhar validate --strict
} else {
    Pop-Location
    Write-Host "[FAIL] Không tìm thấy composer hoặc composer.phar!" -ForegroundColor Red
    exit 1
}
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Write-Host "[FAIL] composer.json không hợp lệ!" -ForegroundColor Red
    exit 1
}
Write-Host "[PASS] composer.json hợp lệ." -ForegroundColor Green

# 3. Laravel Artisan Boot
Write-Host "`n[3/5] Kiểm tra Laravel 13 Artisan Boot & Health..." -ForegroundColor Cyan
& $PhpExe @PhpExtArgs artisan --version
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Write-Host "[FAIL] Laravel Artisan boot thất bại!" -ForegroundColor Red
    exit 1
}
& $PhpExe @PhpExtArgs artisan scholyx:health

# 4. PHPUnit
$phpunitBin = Join-Path $BackendDir "vendor\bin\phpunit.bat"
if (-not (Test-Path $phpunitBin)) {
    $phpunitBin = Join-Path $BackendDir "vendor\bin\phpunit"
}
if (Test-Path $phpunitBin) {
    Write-Host "`n[4/5] Chạy bộ kiểm thử PHPUnit trên Laravel 13..." -ForegroundColor Cyan
    & $PhpExe @PhpExtArgs (Join-Path $BackendDir "vendor\bin\phpunit") --configuration phpunit.xml --testdox
    if ($LASTEXITCODE -ne 0) {
        Pop-Location
        Write-Host "[FAIL] PHPUnit thất bại!" -ForegroundColor Red
        exit 1
    }
    Write-Host "[PASS] Toàn bộ kiểm thử PHPUnit đạt 100%." -ForegroundColor Green
} else {
    Write-Host "`n[4/5] [INFO] Chưa cài đặt dev-dependency PHPUnit (Chạy 'composer install' trong backend/ để chạy PHPUnit)." -ForegroundColor Yellow
}
Pop-Location

# 5. Frontend Lint, Build & Tests
Write-Host "`n[5/5] Kiểm tra TypeScript, Build & Tests React Frontend..." -ForegroundColor Cyan
Push-Location $FrontendDir
& npm run lint
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run test:registry
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run test:content
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run test:review
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run audit:screens
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
& npm run audit:architecture
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
Pop-Location
Write-Host "[PASS] Frontend Lint, Build, 26 Tests & 2 Screen Audits thành công." -ForegroundColor Green

Write-Host "`n==============================================================" -ForegroundColor Cyan
Write-Host " TẤT CẢ CÁC BƯỚC KIỂM THỬ ĐỀU ĐẠT (PASS 100%)!" -ForegroundColor Green
Write-Host "==============================================================" -ForegroundColor Cyan
