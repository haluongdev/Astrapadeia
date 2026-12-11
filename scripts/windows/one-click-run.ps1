# ==============================================================================
# one-click-run.ps1 — Cai dat & Khoi chay tron bo Astrapeidia (1 lenh duy nhat)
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
Write-Host "   ASTRAPEIDIA — KHOI CHAY HE THONG (AI + LARAVEL + REACT)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan

$PhpExe = Find-Exe @("php") @("$env:LOCALAPPDATA\Microsoft\WinGet\Packages\PHP*\php.exe", "$env:USERPROFILE\.config\herd\bin\php.exe", "D:\laragon\bin\php\*\php.exe", "C:\laragon\bin\php\*\php.exe", "C:\xampp\php\php.exe", "C:\php\php.exe")
$PyExe  = Find-Exe @("python", "python3") @("D:\laragon\bin\python\*\python.exe", "C:\laragon\bin\python\*\python.exe", "$env:LOCALAPPDATA\Programs\Python\*\python.exe", "C:\Python*\python.exe")
$PsqlExe = Find-Exe @("psql") @("C:\Program Files\PostgreSQL\*\bin\psql.exe", "D:\PostgreSQL\*\bin\psql.exe", "D:\laragon\bin\postgresql\*\bin\psql.exe", "C:\laragon\bin\postgresql\*\bin\psql.exe")
$NpmCmd = Find-Exe @("npm.cmd", "npm") @("C:\Program Files\nodejs\npm.cmd", "D:\laragon\bin\nodejs\*\npm.cmd")

if (-not $PhpExe) { Write-Host "[WARN] Khong tim thay php.exe (>=8.3). Chi co the chay Frontend." -ForegroundColor Yellow }
else { Write-Host "[OK] PHP: $PhpExe" -ForegroundColor Green }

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
    if (-not (Test-Path $file)) { return }
    $lines = Get-Content $file
    $found = $false
    $newLines = foreach ($line in $lines) {
        if ($line -match "^$([regex]::Escape($key))=") {
            $found = $true
            "$key=$val"
        } else { $line }
    }
    if (-not $found) { $newLines += "$key=$val" }
    Set-Content -Path $file -Value $newLines -Encoding UTF8
}

function Get-EnvVar($file, $key) {
    if (-not (Test-Path $file)) { return "" }
    $m = Select-String -Path $file -Pattern "^$([regex]::Escape($key))=(.*)$" | Select-Object -First 1
    if ($m) { return $m.Matches[0].Groups[1].Value.Trim() }
    return ""
}

# Dong bo AI_INTERNAL_KEY ngau nhien neu van la chuoi mau
$curInternal = Get-EnvVar $beEnv "AI_INTERNAL_KEY"
if (-not $curInternal -or $curInternal -match "change-this|doi-thanh") {
    $randKey = -join ((48..57 + 97..102) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
    Set-EnvVar $beEnv "AI_INTERNAL_KEY" $randKey
    Set-EnvVar $aiEnv "AI_INTERNAL_KEY" $randKey
}

# Hoi GEMINI_API_KEY neu chua co trong backend\.env
$curGemini = Get-EnvVar $beEnv "GEMINI_API_KEY"
$curOpenAi = Get-EnvVar $beEnv "OPENAI_API_KEY"
if (-not $curGemini -and -not $curOpenAi) {
    Write-Host "`n[AI] Chua thay GEMINI_API_KEY / OPENAI_API_KEY trong backend\.env." -ForegroundColor Yellow
    $inputKey = Read-Host "Dan GEMINI_API_KEY cua ban tai day (hoac nhan Enter de bo qua va nhap sau trong QTV Web)"
    if ($inputKey -and $inputKey.Trim() -ne "") {
        Set-EnvVar $beEnv "GEMINI_API_KEY" $inputKey.Trim()
        Set-EnvVar $aiEnv "GEMINI_API_KEY" $inputKey.Trim()
        Write-Host "[OK] Da luu GEMINI_API_KEY vao backend\.env va ai_service\.env." -ForegroundColor Green
    }
} elseif ($curGemini) {
    Set-EnvVar $aiEnv "GEMINI_API_KEY" $curGemini
}
if ($curOpenAi) {
    Set-EnvVar $aiEnv "OPENAI_API_KEY" $curOpenAi
}

# Dong bo DATABASE_URL & STORAGE_ROOT cho Python AI Service
$curDbUrl = Get-EnvVar $beEnv "DATABASE_URL"
if ($curDbUrl) {
    Set-EnvVar $aiEnv "DATABASE_URL" $curDbUrl
} else {
    $dbHost = Get-EnvVar $beEnv "DB_HOST"; if (-not $dbHost) { $dbHost = "127.0.0.1" }
    $dbPort = Get-EnvVar $beEnv "DB_PORT"; if (-not $dbPort) { $dbPort = "5432" }
    $dbNameSync = Get-EnvVar $beEnv "DB_DATABASE"; if (-not $dbNameSync) { $dbNameSync = "scholyx" }
    $dbUserSync = Get-EnvVar $beEnv "DB_USERNAME"; if (-not $dbUserSync) { $dbUserSync = "postgres" }
    $dbPassSync = Get-EnvVar $beEnv "DB_PASSWORD"
    $authPart = if ($dbPassSync) { "$dbUserSync`:$([uri]::EscapeDataString($dbPassSync))" } else { $dbUserSync }
    Set-EnvVar $aiEnv "DATABASE_URL" "postgresql://$authPart@${dbHost}:${dbPort}/$dbNameSync"
}
Set-EnvVar $aiEnv "STORAGE_ROOT" (Join-Path $BackendDir "storage\app")
Set-EnvVar $aiEnv "EMBED_PROVIDER" "gemini"

# 2. Tao thu muc cache/storage can thiet & cai dat dependencies (chi chay lan dau khi thieu)
foreach ($d in @("bootstrap\cache", "storage\app\public", "storage\framework\cache\data", "storage\framework\sessions", "storage\framework\views", "storage\logs")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $BackendDir $d) | Out-Null
}
$PhpExtDir = if ($PhpExe) { Join-Path (Split-Path -Parent $PhpExe) "ext" } else { "" }
$PhpExtArgs = @()
if ($PhpExtDir -and (Test-Path $PhpExtDir)) { $PhpExtArgs += @("-d", "extension_dir=$PhpExtDir") }
$PhpExtArgs += @("-d", "extension=curl", "-d", "extension=fileinfo", "-d", "extension=mbstring", "-d", "extension=openssl", "-d", "extension=pdo_pgsql", "-d", "extension=pgsql", "-d", "extension=zip")
if ($PhpExe -and -not (Test-Path (Join-Path $BackendDir "vendor\autoload.php"))) {
    Write-Host "`n[1/4] Dang cai dat Backend dependencies (composer install)..." -ForegroundColor Cyan
    Push-Location $BackendDir
    if (Test-Path $ComposerPhar) {
        & $PhpExe @PhpExtArgs $ComposerPhar install --no-interaction --prefer-dist
        if ($LASTEXITCODE -ne 0) {
            & $PhpExe @PhpExtArgs $ComposerPhar update --no-interaction --prefer-dist
        }
    } else {
        & composer install --no-interaction --prefer-dist
    }
    Pop-Location
}

if ($PhpExe -and (Test-Path $beEnv)) {
    $appKey = Get-EnvVar $beEnv "APP_KEY"
    if (-not $appKey) {
        Push-Location $BackendDir
        & $PhpExe @PhpExtArgs artisan key:generate --force
        Pop-Location
    }
}

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "`n[2/4] Dang cai dat Frontend dependencies (npm install)..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    & $NpmCmd install --no-audit --no-fund
    Pop-Location
}

$AiPython = $PyExe
if ($PyExe) {
    $venvPy = Join-Path $AiDir ".venv\Scripts\python.exe"
    if (-not (Test-Path $venvPy)) {
        Write-Host "`n[3/4] Dang tao moi truong Python nhe cho AI Service (requirements-lite.txt)..." -ForegroundColor Cyan
        & $PyExe -m venv (Join-Path $AiDir ".venv")
        if (Test-Path $venvPy) {
            & $venvPy -m pip install --upgrade pip -q
            & $venvPy -m pip install -r (Join-Path $AiDir "requirements-lite.txt")
        }
    }
    if (Test-Path $venvPy) { $AiPython = $venvPy }
}

# 3. Kiem tra PostgreSQL (:5432) & tu dong khoi tao DB neu rong
$pgConn = Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($curDbUrl) {
    Write-Host "`n[OK] Dang su dung DATABASE_URL cau hinh san trong backend\.env." -ForegroundColor Green
} elseif ($null -eq $pgConn) {
    Write-Host "`n[WARN] PostgreSQL chua chay tren cong 5432. Hay bat dich vu PostgreSQL (hoac dien DATABASE_URL Cloud trong backend\.env)." -ForegroundColor Yellow
} else {
    Write-Host "`n[OK] PostgreSQL dang chay tren cong 5432." -ForegroundColor Green
    if ($PsqlExe) {
        $dbName = Get-EnvVar $beEnv "DB_DATABASE"; if (-not $dbName) { $dbName = "scholyx" }
        $dbUser = Get-EnvVar $beEnv "DB_USERNAME"; if (-not $dbUser) { $dbUser = "postgres" }
        $dbPass = Get-EnvVar $beEnv "DB_PASSWORD"
        if ($dbPass) { $env:PGPASSWORD = $dbPass }
        $dbExists = & $PsqlExe -h 127.0.0.1 -U $dbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName';" 2>$null
        if ($LASTEXITCODE -eq 0 -and (-not $dbExists -or $dbExists.Trim() -ne "1")) {
            Write-Host "[DB] Dang tao database PostgreSQL '$dbName'..." -ForegroundColor Cyan
            & $PsqlExe -h 127.0.0.1 -U $dbUser -d postgres -c "CREATE DATABASE $dbName;" 2>$null | Out-Null
        }
        $hasTbl = & $PsqlExe -h 127.0.0.1 -U $dbUser -d $dbName -tAc "SELECT to_regclass('public.accounts');" 2>$null
        if ($LASTEXITCODE -eq 0 -and (-not $hasTbl -or $hasTbl.Trim() -eq "")) {
            Write-Host "[DB] Dang khoi tao schema PostgreSQL ($dbName)..." -ForegroundColor Cyan
            & $PsqlExe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U $dbUser -d $dbName -f (Join-Path $RootDir "database\scholyx_database.sql")
            & $PsqlExe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U $dbUser -d $dbName -f (Join-Path $RootDir "database\migrations\023_ai_service_integration.sql")
            & $PsqlExe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U $dbUser -d $dbName -f (Join-Path $RootDir "database\migrations\024_grade12_tai_lieu_content.sql")
        } elseif ($LASTEXITCODE -eq 0) {
            & $PsqlExe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U $dbUser -d $dbName -f (Join-Path $RootDir "database\migrations\023_ai_service_integration.sql") 2>$null | Out-Null
            & $PsqlExe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U $dbUser -d $dbName -f (Join-Path $RootDir "database\migrations\024_grade12_tai_lieu_content.sql") 2>$null | Out-Null
        }
        Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
    }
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
        $phpSrvArgs = @()
        if ($PhpExtDir -and (Test-Path $PhpExtDir)) { $phpSrvArgs += "-d `"extension_dir=$PhpExtDir`"" }
        $phpSrvArgs += @("-d extension=curl", "-d extension=fileinfo", "-d extension=mbstring", "-d extension=openssl", "-d extension=pdo_pgsql", "-d extension=pgsql", "-d extension=zip")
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
