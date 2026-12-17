# ==============================================================================
# one-click-run.ps1 - Cai dat & Khoi chay tron bo Astrapeidia (1 lenh duy nhat)
#   - Python AI Service (:8001)
#   - Laravel 13 Backend (:4000)
#   - React 19 Frontend  (:3000)
# ==============================================================================
$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$AiDir = Join-Path $RootDir "ai_service"
$ComposerPhar = Join-Path $RootDir "composer.phar"
$LogDir = Join-Path $BackendDir "storage\logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
. (Join-Path $PSScriptRoot "resolve-php.ps1")

function Find-Exe($names, $patterns) {
    foreach ($n in $names) {
        $cmd = Get-Command $n -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source -and ($cmd.Source -notmatch 'WindowsApps\\python')) { return $cmd.Source }
    }
    foreach ($p in $patterns) {
        $found = Get-Item $p -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
        if ($found) { return $found.FullName }
    }
    return $null
}

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "   ASTRAPEIDIA - KHOI CHAY HE THONG (AI + LARAVEL + REACT)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan

$PhpResolution = Resolve-ScholyxPhp -BackendDir $BackendDir
$PhpExe = $PhpResolution.Path
$PyExe  = Find-Exe @("python", "python3") @("D:\laragon\bin\python\*\python.exe", "C:\laragon\bin\python\*\python.exe", "$env:LOCALAPPDATA\Programs\Python\*\python.exe", "C:\Python*\python.exe")
$PsqlExe = Find-Exe @("psql") @("C:\Program Files\PostgreSQL\*\bin\psql.exe", "D:\PostgreSQL\*\bin\psql.exe", "D:\laragon\bin\postgresql\*\bin\psql.exe", "C:\laragon\bin\postgresql\*\bin\psql.exe")
$NpmCmd = Find-Exe @("npm.cmd", "npm") @("C:\Program Files\nodejs\npm.cmd", "D:\laragon\bin\nodejs\*\npm.cmd")

if (-not $PhpExe) {
    Write-Host "[ERR] Khong tim thay php.exe tuong thich (yeu cau PHP >= $($PhpResolution.MinVersion))." -ForegroundColor Red
    if ($PhpResolution.Incompatible.Count -gt 0) {
        Write-Host "      Da bo qua cac ban PHP qua cu: $(Format-ScholyxPhpCandidates $PhpResolution.Incompatible)" -ForegroundColor Yellow
    }
    Write-Host "      Hay cai dat PHP >= $($PhpResolution.MinVersion) hoac dat bien moi truong SCHOLYX_PHP tro toi php.exe." -ForegroundColor Yellow
    exit 1
} else {
    Use-ScholyxPhpInPath -PhpExe $PhpExe
    Write-Host "[OK] PHP: $PhpExe (v$($PhpResolution.Version), yeu cau >= $($PhpResolution.MinVersion))" -ForegroundColor Green
}

if (-not $PyExe) { Write-Host "[WARN] Khong tim thay python.exe. Backend se goi Gemini/OpenAI API truc tiep." -ForegroundColor Yellow }
else { Write-Host "[OK] Python: $PyExe" -ForegroundColor Green }

if (-not $NpmCmd) { Write-Host "[ERR] Khong tim thay Node.js/npm! Hay cai Node.js LTS." -ForegroundColor Red; exit 1 }
else { Write-Host "[OK] npm: $NpmCmd" -ForegroundColor Green }

# 1. Khoi tao .env va dong bo API Key
$beEnv = Join-Path $BackendDir ".env"
$beEnvEx = Join-Path $BackendDir ".env.example"
if (-not (Test-Path $beEnv) -and (Test-Path $beEnvEx)) {
    Copy-Item $beEnvEx $beEnv
    Write-Host "[OK] Da tao backend\.env" -ForegroundColor Green
}

$aiEnv = Join-Path $AiDir ".env"
$aiEnvEx = Join-Path $AiDir ".env.example"
if (-not (Test-Path $aiEnv) -and (Test-Path $aiEnvEx)) {
    Copy-Item $aiEnvEx $aiEnv
    Write-Host "[OK] Da tao ai_service\.env" -ForegroundColor Green
}

function Set-EnvVar($file, $key, $val) {
    if (-not (Test-Path -LiteralPath $file)) { return }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $lines = [System.IO.File]::ReadAllLines($file, $utf8NoBom)
    $found = $false
    $newLines = New-Object System.Collections.Generic.List[string]
    foreach ($line in $lines) {
        if ($line -match "^$([regex]::Escape($key))=") {
            $found = $true
            $newLines.Add("$key=$val")
        } else {
            $newLines.Add($line)
        }
    }
    if (-not $found) { $newLines.Add("$key=$val") }
    [System.IO.File]::WriteAllLines($file, $newLines.ToArray(), $utf8NoBom)
}

function Get-EnvVar($file, $key) {
    if (-not (Test-Path -LiteralPath $file)) { return "" }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $lines = [System.IO.File]::ReadAllLines($file, $utf8NoBom)
    $pattern = "^$([regex]::Escape($key))=(.*)$"
    foreach ($line in $lines) {
        if ($line -match $pattern) {
            return $Matches[1].Trim()
        }
    }
    return ""
}

# Dong bo AI_INTERNAL_KEY ngau nhien neu van la chuoi mau
$curInternal = Get-EnvVar $beEnv "AI_INTERNAL_KEY"
if (-not $curInternal -or $curInternal -match "change-this|doi-thanh") {
    $randKey = -join ((48..57 + 97..102) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
    Set-EnvVar $beEnv "AI_INTERNAL_KEY" $randKey
    Set-EnvVar $aiEnv "AI_INTERNAL_KEY" $randKey
}

# 2. Tao thu muc cache/storage can thiet & cai dat dependencies (chi chay lan dau khi thieu)
foreach ($d in @("bootstrap\cache", "storage\app\public", "storage\framework\cache\data", "storage\framework\sessions", "storage\framework\views", "storage\logs")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $BackendDir $d) | Out-Null
}
$PhpExtArgs = @(Get-ScholyxPhpExtArgs -PhpExe $PhpExe)
if ($PhpExe -and -not (Test-Path (Join-Path $BackendDir "vendor\autoload.php"))) {
    Write-Host "`n[1/4] Dang cai dat Backend dependencies (composer install)..." -ForegroundColor Cyan
    Push-Location $BackendDir
    if (Test-Path $ComposerPhar) {
        & $PhpExe @PhpExtArgs $ComposerPhar install --no-interaction --prefer-dist
    } else {
        & composer install --no-interaction --prefer-dist
    }
    $installExit = $LASTEXITCODE
    Pop-Location
    if ($installExit -ne 0) { Write-Error "Composer install failed (exit $installExit)."; exit 1 }
}

if ($PhpExe -and (Test-Path -LiteralPath $beEnv)) {
    $appKey = Get-EnvVar $beEnv "APP_KEY"
    if (-not $appKey) {
        # Ensure an APP_KEY= entry exists in backend/.env so Laravel's key:generate can replace it.
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        $beEnvLines = [System.IO.File]::ReadAllLines($beEnv, $utf8NoBom)
        if (-not ($beEnvLines | Where-Object { $_ -match '^APP_KEY=' })) {
            Set-EnvVar $beEnv "APP_KEY" ""
        }
        Push-Location $BackendDir
        & $PhpExe @PhpExtArgs artisan key:generate --force
        $keyExit = $LASTEXITCODE
        Pop-Location
        $appKeyAfter = Get-EnvVar $beEnv "APP_KEY"
        if ($keyExit -ne 0 -or -not $appKeyAfter) {
            Write-Error "APP_KEY generation failed (exit $keyExit)."
            exit 1
        }
        Write-Host "[OK] Da tao APP_KEY trong backend\.env." -ForegroundColor Green
    }
}

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "`n[2/4] Dang cai dat Frontend dependencies (npm install)..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    & $NpmCmd ci --no-audit --no-fund
    $npmExit = $LASTEXITCODE
    Pop-Location
    if ($npmExit -ne 0) { Write-Error "npm ci failed (exit $npmExit)."; exit 1 }
}

$AiPython = $PyExe
if ($PyExe) {
    $venvPy = Join-Path $AiDir ".venv\Scripts\python.exe"
    if (-not (Test-Path $venvPy)) {
        Write-Host "`n[3/4] Dang tao moi truong Python nhe cho AI Service (requirements-lite.txt)..." -ForegroundColor Cyan
        & $PyExe -m venv (Join-Path $AiDir ".venv")
        if (Test-Path $venvPy) {
            & $venvPy -m pip install -r (Join-Path $AiDir "requirements-lite.txt")
        }
    }
    if (Test-Path $venvPy) { $AiPython = $venvPy }
}

# Required gate before any DB-dependent service. PDO uses Laravel's effective configuration.
try {
    if (-not $PhpExe -or -not $PsqlExe -or -not (Test-Path -LiteralPath $beEnv) -or -not (Test-Path -LiteralPath (Join-Path $BackendDir 'vendor/autoload.php'))) {
        throw 'Required: PHP compatible with Composer lock, Composer dependencies, psql and backend/.env.'
    }
    $pgReady = Join-Path (Split-Path -Parent $PsqlExe) 'pg_isready.exe'
    if (-not (Test-Path -LiteralPath $pgReady)) { throw 'Missing pg_isready.exe next to psql.' }
    & $PsqlExe --version
    if ($LASTEXITCODE -ne 0) { throw "psql cannot execute." }
    $env:SCHOLYX_PG_ISREADY = $pgReady
    if (-not $env:SCHOLYX_LOCAL_DB_APPROVED) {
        $cfgDbHost = Get-EnvVar $beEnv "DB_HOST"
        if (-not $cfgDbHost) { $cfgDbHost = "127.0.0.1" }
        $cfgDbName = Get-EnvVar $beEnv "DB_DATABASE"
        if (-not $cfgDbName) { $cfgDbName = "scholyx" }
        if (($cfgDbHost -eq "127.0.0.1" -or $cfgDbHost -eq "::1") -and ($cfgDbName -notmatch "prod|live|staging")) {
            $env:SCHOLYX_LOCAL_DB_APPROVED = $cfgDbName
        }
    }
    $logPath = Join-Path $LogDir 'database-bootstrap.log'
    & $PhpExe @PhpExtArgs (Join-Path $RootDir 'scripts/bootstrap-database.php') 2>&1 | Tee-Object -FilePath $logPath -Append
    $dbExit = $LASTEXITCODE
    if ($dbExit -ne 0) { throw "Bootstrap failed (exit $dbExit). See $logPath." }
    # Python DB URL is not reconstructed from raw dotenv. Its local configuration must be supplied separately.
    if ($AiPython) {
        & $PhpExe @PhpExtArgs (Join-Path $RootDir 'scripts/bootstrap-database.php') --python-check
        if ($LASTEXITCODE -ne 0) { throw 'Python configured with an unverified database.' }
    }
} catch {
    Write-Host "[DB FAIL] $_ Services were not started." -ForegroundColor Red
    exit 1
}

# 4. Khoi chay 3 dich vu
Write-Host "`n[4/4] Dang khoi dong cac dich vu..." -ForegroundColor Cyan

if ($AiPython) {
    $aiPort = Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $aiPort) {
        & $AiPython -c "import uvicorn" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $pAi = Start-Process -FilePath $AiPython -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8001" -WorkingDirectory $AiDir -PassThru -WindowStyle Minimized
            Set-Content -Path (Join-Path $LogDir "ai-service.pid") -Value $pAi.Id
            Write-Host "[OK] Python AI Service: http://127.0.0.1:8001 (PID $($pAi.Id))" -ForegroundColor Green
        }
    } else {
        Write-Host "[OK] Python AI Service da chay san tren cong 8001." -ForegroundColor Green
    }
}

if ($PhpExe -and (Test-Path (Join-Path $BackendDir "vendor\autoload.php"))) {
    $bePort = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $bePort) {
        $serverScript = Join-Path $BackendDir "vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php"
        $caCert = Join-Path $AiDir ".venv\Lib\site-packages\certifi\cacert.pem"
        $phpSrvArgs = @(Get-ScholyxPhpExtArgs -PhpExe $PhpExe -ForProcessArgumentString)
        if (Test-Path $caCert) { $phpSrvArgs += @("-d `"curl.cainfo=$caCert`"", "-d `"openssl.cafile=$caCert`"") }
        $phpSrvArgs += @("-S 0.0.0.0:4000", "`"$serverScript`"")
        $pBe = Start-Process -FilePath $PhpExe -ArgumentList ($phpSrvArgs -join " ") -WorkingDirectory (Join-Path $BackendDir "public") -PassThru -WindowStyle Minimized
        Set-Content -Path (Join-Path $LogDir "backend-php.pid") -Value $pBe.Id
        Start-Sleep -Seconds 2
        Write-Host "[OK] Laravel Backend  : http://localhost:4000 (PID $($pBe.Id))" -ForegroundColor Green
    } else {
        Write-Host "[OK] Laravel Backend da chay san tren cong 4000." -ForegroundColor Green
    }
}

$fePort = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -eq $fePort) {
    $pFe = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm.cmd run dev" -WorkingDirectory $FrontendDir -PassThru -WindowStyle Minimized
    Set-Content -Path (Join-Path $LogDir "frontend-vite.pid") -Value $pFe.Id
    Start-Sleep -Seconds 3
    Write-Host "[OK] React Frontend   : http://localhost:3000 (PID $($pFe.Id))" -ForegroundColor Green
} else {
    Write-Host "[OK] React Frontend da chay san tren cong 3000." -ForegroundColor Green
}

Start-Process "http://localhost:3000"
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host " San sang! Mo trinh duyet tai: http://localhost:3000" -ForegroundColor Green
Write-Host " De dung he thong, chay: DUNG-DU-AN.bat" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Cyan
