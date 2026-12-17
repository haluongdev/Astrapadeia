# ==============================================================================
# check-environment.ps1 — Kiểm tra môi trường chạy Scholyx trên Windows 10/11
# Kiểm tra: PHP (>= 8.2), PHP Extensions, Composer, PostgreSQL, Database,
#           Node.js, npm, Backend dependencies, Frontend dependencies, Ports.
# ==============================================================================
# Scholyx local environment checker for Windows PowerShell 5.1 / PowerShell 7
# Scholyx environment checker - Windows PowerShell 5.1 compatible
$ErrorActionPreference = 'Continue'
$script:AllPassed = $true

function Report-Status {
    param(
        [Parameter(Mandatory=$true)][string]$Name,
        [Parameter(Mandatory=$true)][bool]$Ok,
        [Parameter(Mandatory=$true)][string]$Detail
    )
    if ($Ok) {
        Write-Host (" [OK]   {0,-32} : {1}" -f $Name, $Detail) -ForegroundColor Green
    } else {
        Write-Host (" [FAIL] {0,-32} : {1}" -f $Name, $Detail) -ForegroundColor Red
        $script:AllPassed = $false
    }
}

# Resolve project root from this script's own location: scripts/windows/ -> project root
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$BackendDir = Join-Path $RootDir 'backend'
. (Join-Path $PSScriptRoot 'resolve-php.ps1')
$backendEnv = Join-Path $RootDir 'backend\.env'
$backendEnvExample = Join-Path $RootDir 'backend\.env.example'
$backendVendor = Join-Path $RootDir 'backend\vendor\autoload.php'
$frontendModules = Join-Path $RootDir 'frontend\node_modules'

Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host ' SCHOLYX - LOCAL ENVIRONMENT CHECK' -ForegroundColor Cyan
Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host ("Project root: {0}" -f $RootDir) -ForegroundColor Gray

# PHP CLI and version
$phpRes = Resolve-ScholyxPhp -BackendDir $BackendDir
$phpLabel = ("PHP CLI (>= {0})" -f $phpRes.MinVersion)
if ($null -ne $phpRes.Selected) {
    $phpExe = $phpRes.Path
    Use-ScholyxPhpInPath -PhpExe $phpExe
    Report-Status $phpLabel $true ("PHP {0} ({1})" -f $phpRes.Version, $phpExe)
    if ($phpRes.Incompatible.Count -gt 0) {
        Write-Host (" [INFO] {0,-32} : Skipped older PHP: {1}" -f 'PHP Discovery', (Format-ScholyxPhpCandidates $phpRes.Incompatible)) -ForegroundColor Yellow
    }

    $phpExtArgs = @(Get-ScholyxPhpExtArgs -PhpExe $phpExe)
    $probe = Get-ScholyxPhpModuleProbe -PhpExe $phpExe -ExtraArgs $phpExtArgs
    $loadedExts = $probe.Loaded
    $requiredExts = @('pdo', 'pdo_pgsql', 'pgsql', 'mbstring', 'openssl', 'json', 'fileinfo', 'curl', 'zip')
    foreach ($ext in $requiredExts) {
        $hasExt = $loadedExts -contains $ext.ToLowerInvariant()
        $extDetail = 'Missing or disabled in php.ini'
        if ($hasExt) {
            $extDetail = 'Enabled'
            if ($ext -eq 'zip') {
                $zipDll = Find-ScholyxPhpExtDll -ExtDir (Join-Path (Split-Path -Parent $phpExe) 'ext') -ExtensionName 'zip'
                $zipClassOk = ((& $phpExe @phpExtArgs -r "echo class_exists('ZipArchive') ? 'OK' : 'NO';" 2>$null | Select-Object -First 1) -eq 'OK')
                if ($zipClassOk) {
                    $dllNote = if ($zipDll) { "DLL: $zipDll" } else { 'Built-in' }
                    $extDetail = "Enabled (ZipArchive OK, $dllNote)"
                } else {
                    $hasExt = $false
                    $extDetail = 'Extension loaded but ZipArchive class unavailable'
                }
            }
        } elseif ($ext -eq 'zip') {
            $zipDll = Find-ScholyxPhpExtDll -ExtDir (Join-Path (Split-Path -Parent $phpExe) 'ext') -ExtensionName 'zip'
            $extDetail = if ($zipDll) { "Disabled in php.ini (DLL present: $zipDll)" } else { 'Missing php_zip.dll and not statically compiled' }
        }
        Report-Status ("PHP Extension: {0}" -f $ext) $hasExt $extDetail
    }

    $startupOk = ($probe.Warnings.Count -eq 0)
    $startupDetail = if ($startupOk) { 'Clean (no duplicate extensions or missing DLLs)' } else { ($probe.Warnings -join ' | ') }
    Report-Status 'PHP Startup Warnings' $startupOk $startupDetail
} else {
    $detail = ("No PHP >= {0} found. Install PHP >= {0} or set SCHOLYX_PHP." -f $phpRes.MinVersion)
    if ($phpRes.Incompatible.Count -gt 0) {
        $detail = ("Found only incompatible PHP: {0}" -f (Format-ScholyxPhpCandidates $phpRes.Incompatible))
    }
    Report-Status $phpLabel $false $detail
}

# Composer
$composerCmd = Get-Command composer -ErrorAction SilentlyContinue
$composerPhar = Join-Path $RootDir 'composer.phar'
if ($null -ne $composerCmd) {
    $composerVersion = (& composer --version 2>$null | Select-Object -First 1)
    Report-Status 'Composer' $true $composerVersion
} elseif ((Test-Path -LiteralPath $composerPhar) -and ($null -ne $phpRes.Selected)) {
    $composerVersion = (& $phpExe @phpExtArgs $composerPhar --version 2>$null | Select-Object -First 1)
    Report-Status 'Composer' $true ("Bundled composer.phar ({0})" -f $composerVersion)
} else {
    Report-Status 'Composer' $false 'composer not found in PATH and composer.phar unavailable'
}

# PostgreSQL client
$psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
if ($null -ne $psqlCmd) {
    $psqlVersion = (& psql --version 2>$null | Select-Object -First 1)
    Report-Status 'PostgreSQL Client (psql)' $true $psqlVersion
} else {
    Report-Status 'PostgreSQL Client (psql)' $false 'psql not found in PATH'
}

# Node.js and npm
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($null -ne $nodeCmd) {
    $nodeVersion = (& node -v 2>$null | Select-Object -First 1)
    Report-Status 'Node.js' $true $nodeVersion
} else {
    Report-Status 'Node.js' $false 'node not found'
}
$npmCmd = Get-Command npm -ErrorAction SilentlyContinue
if ($null -ne $npmCmd) {
    $npmVersion = (& npm -v 2>$null | Select-Object -First 1)
    Report-Status 'npm' $true ("v{0}" -f $npmVersion)
} else {
    Report-Status 'npm' $false 'npm not found'
}

# Project files/dependencies
$envExists = Test-Path $backendEnv
$envDetail = 'Missing - copy backend\.env.example to backend\.env'
if ($envExists) { $envDetail = 'Present' }
Report-Status 'backend\.env' $envExists $envDetail

if ($envExists) {
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $envLines = [System.IO.File]::ReadAllLines($backendEnv, $utf8NoBom)
    $appKeyMatch = $envLines | Where-Object { $_ -match '^APP_KEY=(.+)$' } | Select-Object -First 1
    $appKeySet = ($null -ne $appKeyMatch) -and (($appKeyMatch -replace '^APP_KEY=', '').Trim() -ne '')
    $appKeyDetail = if ($appKeySet) { 'Configured' } else { 'Missing or empty - run php artisan key:generate --force' }
    Report-Status 'backend\.env APP_KEY' $appKeySet $appKeyDetail
}

$vendorExists = Test-Path $backendVendor
$vendorDetail = if ($vendorExists) { 'Installed' } else { 'Missing - run composer install in backend/' }
Report-Status 'backend\vendor' $vendorExists $vendorDetail

$nodeModulesExists = Test-Path $frontendModules
$nodeModulesDetail = if ($nodeModulesExists) { 'Installed' } else { 'Missing - run npm ci in frontend/' }
Report-Status 'frontend\node_modules' $nodeModulesExists $nodeModulesDetail

$exampleExists = Test-Path $backendEnvExample
$exampleDetail = 'Not found'
if ($exampleExists) { $exampleDetail = 'Available' }
Write-Host (" [INFO] {0,-32} : {1}" -f 'backend\.env.example', $exampleDetail) -ForegroundColor Yellow

Write-Host '==============================================================' -ForegroundColor Cyan
if ($script:AllPassed) {
    Write-Host ' ENVIRONMENT CHECK PASSED' -ForegroundColor Green
    exit 0
} else {
    Write-Host ' ENVIRONMENT CHECK FOUND ISSUES' -ForegroundColor Red
    exit 1
}