# ==============================================================================
# resolve-php.ps1 - Shared PHP >= 8.4.1 discovery helper for Windows scripts
# Compatible with Windows PowerShell 5.1 and PowerShell 7+
# ==============================================================================

function Get-ScholyxMinPhpVersion {
    param(
        [string]$BackendDir = "",
        [version]$DefaultMin = [version]"8.4.1"
    )
    $min = $DefaultMin
    if ($BackendDir) {
        $platformCheck = Join-Path $BackendDir "vendor\composer\platform_check.php"
        if (Test-Path -LiteralPath $platformCheck -PathType Leaf) {
            $content = Get-Content -LiteralPath $platformCheck -Raw -ErrorAction SilentlyContinue
            if ($content -match 'PHP_VERSION_ID\s*>=\s*(\d{5,6})') {
                $id = [int]$Matches[1]
                $major = [int][math]::Floor($id / 10000)
                $minor = [int][math]::Floor(($id % 10000) / 100)
                $patch = $id % 100
                try {
                    $v = [version]("$major.$minor.$patch")
                    if ($v -gt $min) { $min = $v }
                } catch {}
            }
        }
        $composerLock = Join-Path $BackendDir "composer.lock"
        if (Test-Path -LiteralPath $composerLock -PathType Leaf) {
            $lineMatches = Select-String -LiteralPath $composerLock -Pattern '"php"\s*:\s*"(?:\^|>=)\s*(\d+\.\d+(?:\.\d+)?)"' -AllMatches -ErrorAction SilentlyContinue
            foreach ($lineMatch in $lineMatches) {
                foreach ($m in $lineMatch.Matches) {
                    $raw = $m.Groups[1].Value
                    if ($raw -match '^\d+\.\d+$') { $raw = "$raw.0" }
                    try {
                        $v = [version]$raw
                        if ($v -gt $min) { $min = $v }
                    } catch {}
                }
            }
        }
    }
    return $min
}

function Get-PhpCandidateInfo {
    param(
        [Parameter(Mandatory=$true)][string]$Path,
        [bool]$FromPath = $false,
        [bool]$FromOverride = $false
    )
    if (-not $Path) { return $null }
    try {
        if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
        $fullPath = [System.IO.Path]::GetFullPath($Path)
    } catch {
        return $null
    }
    $verRaw = $null
    try {
        $verRaw = (& $fullPath -n -r "echo PHP_VERSION;" 2>$null | Select-Object -First 1)
    } catch {
        return $null
    }
    if (-not $verRaw) { return $null }
    if ($verRaw.Trim() -match '^(\d+\.\d+\.\d+)') {
        try {
            $ver = [version]$Matches[1]
            return [PSCustomObject]@{
                Path          = $fullPath
                Version       = $ver
                VersionString = $ver.ToString()
                FromPath      = $FromPath
                FromOverride  = $FromOverride
            }
        } catch {
            return $null
        }
    }
    return $null
}

function Resolve-ScholyxPhp {
    param(
        [string]$BackendDir = "",
        [version]$MinVersion = $null
    )
    if ($null -eq $MinVersion) {
        $MinVersion = Get-ScholyxMinPhpVersion -BackendDir $BackendDir
    }

    $seen = @{}
    $entries = New-Object System.Collections.Generic.List[object]

    $addCandidate = {
        param([string]$CandidatePath, [bool]$IsFromPath, [bool]$IsFromOverride)
        if (-not $CandidatePath) { return }
        $trimmed = $CandidatePath.Trim().Trim('"')
        if (-not $trimmed) { return }
        try {
            if (Test-Path -LiteralPath $trimmed -PathType Container) {
                $trimmed = Join-Path $trimmed "php.exe"
            }
            if (-not (Test-Path -LiteralPath $trimmed -PathType Leaf)) { return }
            $norm = [System.IO.Path]::GetFullPath($trimmed)
        } catch {
            return
        }
        $key = $norm.ToLowerInvariant()
        if ($seen.ContainsKey($key)) {
            if ($IsFromPath) { $seen[$key].FromPath = $true }
            if ($IsFromOverride) { $seen[$key].FromOverride = $true }
            return
        }
        $item = [PSCustomObject]@{
            Path         = $norm
            FromPath     = $IsFromPath
            FromOverride = $IsFromOverride
        }
        $seen[$key] = $item
        $entries.Add($item)
    }

    # 1. Explicit environment overrides (highest priority if compatible)
    foreach ($envName in @("SCHOLYX_PHP", "PHP_EXE")) {
        $envVal = [Environment]::GetEnvironmentVariable($envName)
        if ($envVal) {
            & $addCandidate $envVal $false $true
        }
    }

    # 2. All php binaries currently on PATH
    $pathCmds = @(Get-Command php -All -CommandType Application -ErrorAction SilentlyContinue)
    foreach ($cmd in $pathCmds) {
        if ($cmd -and $cmd.Source) {
            & $addCandidate $cmd.Source $true $false
        }
    }

    # 3. Standard Windows PHP installation locations
    $patterns = @(
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\php.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\PHP*\php.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\PHP*\*\php.exe",
        "$env:USERPROFILE\.config\herd\bin\php.exe",
        "$env:USERPROFILE\.config\herd\bin\php*\php.exe",
        "$env:USERPROFILE\.config\herd-lite\bin\php.exe",
        "$env:USERPROFILE\scoop\shims\php.exe",
        "$env:USERPROFILE\scoop\apps\php\current\php.exe",
        "$env:USERPROFILE\scoop\apps\php\*\php.exe",
        "D:\PHP*\php.exe",
        "D:\php\php.exe",
        "D:\php*\*\php.exe",
        "C:\PHP*\php.exe",
        "C:\php\php.exe",
        "C:\php*\*\php.exe",
        "D:\laragon\bin\php\*\php.exe",
        "C:\laragon\bin\php\*\php.exe",
        "C:\Program Files\PHP*\php.exe",
        "D:\Program Files\PHP*\php.exe",
        "C:\tools\php*\php.exe",
        "D:\tools\php*\php.exe",
        "D:\xampp\php\php.exe",
        "C:\xampp\php\php.exe"
    )

    foreach ($pattern in $patterns) {
        try {
            $found = @(Get-Item -Path $pattern -ErrorAction SilentlyContinue)
            foreach ($f in $found) {
                if ($f -and $f.FullName) {
                    & $addCandidate $f.FullName $false $false
                }
            }
        } catch {}
    }

    $compatible = @()
    $incompatible = @()

    foreach ($entry in $entries) {
        $info = Get-PhpCandidateInfo -Path $entry.Path -FromPath $entry.FromPath -FromOverride $entry.FromOverride
        if ($null -eq $info) { continue }
        if ($info.Version -ge $MinVersion) {
            $compatible += $info
        } else {
            $incompatible += $info
        }
    }

    $sortedCompatible = @(
        $compatible | Sort-Object `
            @{ Expression = { if ($_.FromOverride) { 1 } else { 0 } }; Descending = $true }, `
            @{ Expression = { $_.Version }; Descending = $true }, `
            @{ Expression = { if ($_.FromPath) { 1 } else { 0 } }; Descending = $true }, `
            @{ Expression = { $_.Path }; Descending = $false }
    )

    $sortedIncompatible = @(
        $incompatible | Sort-Object `
            @{ Expression = { $_.Version }; Descending = $true }, `
            @{ Expression = { $_.Path }; Descending = $false }
    )

    $selected = if ($sortedCompatible.Count -gt 0) { $sortedCompatible[0] } else { $null }

    return [PSCustomObject]@{
        Selected     = $selected
        Path         = if ($selected) { $selected.Path } else { $null }
        Version      = if ($selected) { $selected.Version } else { $null }
        MinVersion   = $MinVersion
        Compatible   = $sortedCompatible
        Incompatible = $sortedIncompatible
    }
}

function Use-ScholyxPhpInPath {
    param(
        [Parameter(Mandatory=$true)][string]$PhpExe
    )
    $phpDir = Split-Path -Parent $PhpExe
    if (-not $phpDir) { return }
    $parts = @($env:PATH -split ';' | Where-Object { $_ -and ($_.Trim() -ne "") })
    $filtered = @($parts | Where-Object { $_.TrimEnd('\').ToLowerInvariant() -ne $phpDir.TrimEnd('\').ToLowerInvariant() })
    $env:PATH = (@($phpDir) + $filtered) -join ';'
}

function Get-ScholyxPhpModuleProbe {
    param(
        [Parameter(Mandatory=$true)][string]$PhpExe,
        [string[]]$ExtraArgs = @()
    )
    $loaded = @()
    $warnings = @()
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $rawLines = @(& $PhpExe @ExtraArgs -m 2>&1 | ForEach-Object { $_.ToString() })
        foreach ($line in $rawLines) {
            $trimmed = $line.Trim()
            if (-not $trimmed) { continue }
            if ($trimmed -match '^(PHP\s+)?(Warning|Fatal error|Notice|Deprecated)\s*:' -or $trimmed -match 'already loaded|Unable to load dynamic library') {
                $warnings += $trimmed
                continue
            }
            if ($trimmed -match '^\[.*\]$') { continue }
            $loaded += $trimmed.ToLowerInvariant()
        }
    } catch {
        $warnings += $_.Exception.Message
    } finally {
        $ErrorActionPreference = $prevEap
    }
    return [PSCustomObject]@{
        Loaded   = @($loaded | Select-Object -Unique)
        Warnings = @($warnings | Select-Object -Unique)
    }
}

function Find-ScholyxPhpExtDll {
    param(
        [Parameter(Mandatory=$true)][string]$ExtDir,
        [Parameter(Mandatory=$true)][string]$ExtensionName
    )
    if (-not $ExtDir -or -not (Test-Path -LiteralPath $ExtDir -PathType Container)) {
        return $null
    }
    foreach ($candidate in @("php_$ExtensionName.dll", "$ExtensionName.dll")) {
        $dllPath = Join-Path $ExtDir $candidate
        if (Test-Path -LiteralPath $dllPath -PathType Leaf) {
            return $dllPath
        }
    }
    return $null
}

function Get-ScholyxPhpExtArgs {
    param(
        [Parameter(Mandatory=$true)][string]$PhpExe,
        [string[]]$RequiredExtensions = @("curl", "fileinfo", "mbstring", "openssl", "pdo_pgsql", "pgsql", "zip"),
        [switch]$ForProcessArgumentString
    )
    $baseProbe = Get-ScholyxPhpModuleProbe -PhpExe $PhpExe
    $missing = @($RequiredExtensions | Where-Object { $baseProbe.Loaded -notcontains $_.ToLowerInvariant() })
    if ($missing.Count -eq 0) {
        return @()
    }

    $phpDir = Split-Path -Parent $PhpExe
    $extDir = Join-Path $phpDir "ext"
    $hasExtDir = ($extDir -and (Test-Path -LiteralPath $extDir -PathType Container))

    # Re-probe with extension_dir only before adding any -d extension=... flags.
    # If php.ini already enables the extensions but had an unset/wrong extension_dir,
    # setting extension_dir alone loads them without causing duplicate-load warnings (ENV-02).
    $needExtDirArg = $false
    $stillMissing = $missing
    if ($hasExtDir) {
        $dirProbe = Get-ScholyxPhpModuleProbe -PhpExe $PhpExe -ExtraArgs @("-d", "extension_dir=$extDir")
        $afterDirMissing = @($RequiredExtensions | Where-Object { $dirProbe.Loaded -notcontains $_.ToLowerInvariant() })
        if ($afterDirMissing.Count -lt $missing.Count) {
            $needExtDirArg = $true
            $stillMissing = $afterDirMissing
        }
    }

    # Resolve the effective extension directory for checking whether each DLL actually exists (ENV-03).
    $effectiveExtDir = if ($hasExtDir) { $extDir } else { $null }
    if (-not $effectiveExtDir) {
        try {
            $iniExtDir = (& $PhpExe -r "echo ini_get('extension_dir');" 2>$null | Select-Object -First 1)
            if ($iniExtDir) {
                $iniExtDir = $iniExtDir.Trim()
                if (-not [System.IO.Path]::IsPathRooted($iniExtDir)) {
                    $iniExtDir = Join-Path $phpDir $iniExtDir
                }
                if (Test-Path -LiteralPath $iniExtDir -PathType Container) {
                    $effectiveExtDir = $iniExtDir
                }
            }
        } catch {}
    }

    # Only request -d extension=<ext> when the DLL actually exists on disk (prevents missing-DLL warnings).
    $loadableMissing = @()
    foreach ($ext in $stillMissing) {
        if ($effectiveExtDir -and (Find-ScholyxPhpExtDll -ExtDir $effectiveExtDir -ExtensionName $ext)) {
            $loadableMissing += $ext
        }
    }

    if (-not $needExtDirArg -and $loadableMissing.Count -eq 0) {
        return @()
    }

    $argsList = @()
    if ($ForProcessArgumentString) {
        if ($hasExtDir -and ($needExtDirArg -or $loadableMissing.Count -gt 0)) {
            $argsList += "-d `"extension_dir=$extDir`""
        }
        foreach ($ext in $loadableMissing) {
            $argsList += "-d extension=$ext"
        }
    } else {
        if ($hasExtDir -and ($needExtDirArg -or $loadableMissing.Count -gt 0)) {
            $argsList += @("-d", "extension_dir=$extDir")
        }
        foreach ($ext in $loadableMissing) {
            $argsList += @("-d", "extension=$ext")
        }
    }
    return $argsList
}

function Format-ScholyxPhpCandidates {
    param(
        [object[]]$Candidates
    )
    if (-not $Candidates -or $Candidates.Count -eq 0) { return "(none)" }
    return (($Candidates | ForEach-Object { "$($_.Path) (PHP $($_.VersionString))" }) -join ", ")
}
