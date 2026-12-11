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
$backendEnv = Join-Path $RootDir 'backend\.env'
$backendEnvExample = Join-Path $RootDir 'backend\.env.example'
$backendVendor = Join-Path $RootDir 'backend\vendor\autoload.php'
$frontendModules = Join-Path $RootDir 'frontend\node_modules'

Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host ' SCHOLYX - LOCAL ENVIRONMENT CHECK' -ForegroundColor Cyan
Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host ("Project root: {0}" -f $RootDir) -ForegroundColor Gray

# PHP CLI and version
$phpCmd = Get-Command php -ErrorAction SilentlyContinue
if ($null -ne $phpCmd) {
    $phpVersionRaw = (& php -v 2>$null | Select-Object -First 1)
    $phpVersion = 'Unknown'
    if ($phpVersionRaw -match 'PHP\s+(\d+\.\d+\.\d+)') { $phpVersion = $Matches[1] }
    $phpVersionOk = $false
    try { $phpVersionOk = ([version]$phpVersion -ge [version]'8.3.0') } catch { $phpVersionOk = $false }
    Report-Status 'PHP CLI (>= 8.3 for Laravel 13)' $phpVersionOk ("PHP {0} ({1})" -f $phpVersion, $phpCmd.Source)

    $requiredExts = @('pdo', 'pdo_pgsql', 'pgsql', 'mbstring', 'openssl', 'json', 'fileinfo', 'curl')
    $loadedExts = @((& php -m 2>$null) | ForEach-Object { $_.Trim().ToLowerInvariant() })
    foreach ($ext in $requiredExts) {
        $hasExt = $loadedExts -contains $ext.ToLowerInvariant()
        $extDetail = 'Missing or disabled in php.ini'
        if ($hasExt) { $extDetail = 'Enabled' }
        Report-Status ("PHP Extension: {0}" -f $ext) $hasExt $extDetail
    }
} else {
    Report-Status 'PHP CLI (>= 8.2)' $false 'php not found in PATH. Add XAMPP or Laragon PHP folder to PATH.'
}

# Composer
$composerCmd = Get-Command composer -ErrorAction SilentlyContinue
if ($null -ne $composerCmd) {
    $composerVersion = (& composer --version 2>$null | Select-Object -First 1)
    Report-Status 'Composer' $true $composerVersion
} else {
    Report-Status 'Composer' $false 'composer not found in PATH'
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

$exampleExists = Test-Path $backendEnvExample
$exampleDetail = 'Not found'
if ($exampleExists) { $exampleDetail = 'Available' }
Write-Host (" [INFO] {0,-32} : {1}" -f 'backend\.env.example', $exampleDetail) -ForegroundColor Yellow