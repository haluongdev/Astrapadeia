# ==============================================================================
# verify-db-bootstrap.ps1 — Kiểm thử độc lập DB-01..DB-04 trên PostgreSQL cô lập
#
# Khởi tạo một cụm PostgreSQL tạm hoàn toàn cô lập (initdb + pg_ctl trên cổng
# loopback tạm), KHÔNG BAO GIỜ chạm vào database thật của người dùng.
#
# Đảm bảo an toàn & không treo trên Windows PowerShell 5.1:
#   - Khởi động pg_ctl bằng Start-Process với RedirectStandardOutput/Error ra file
#     (không nối pipe `& $PgCtl ... 2>&1` tránh kế thừa pipe handle vô hạn).
#   - Xác minh sẵn sàng bằng pg_isready có timeout rõ ràng.
#   - Giới hạn timeout tối đa 120 giây cho mỗi kịch bản và 12 phút tổng thể.
#   - Nếu một kịch bản FAIL hoặc TIMEOUT -> ghi log, dừng sạch và báo cáo ngay.
# ==============================================================================
param(
    [int]$TempPort = 55486,
    [int]$ScenarioTimeoutSeconds = 120,
    [int]$TotalTimeoutSeconds = 720
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BackendDir = Join-Path $RootDir "backend"
. (Join-Path $PSScriptRoot "resolve-php.ps1")

function Find-PgBin {
    $psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($psqlCmd -and $psqlCmd.Source) {
        return Split-Path -Parent $psqlCmd.Source
    }
    foreach ($p in @(
        "C:\Program Files\PostgreSQL\*\bin\psql.exe",
        "D:\PostgreSQL\*\bin\psql.exe",
        "D:\laragon\bin\postgresql\*\bin\psql.exe",
        "C:\laragon\bin\postgresql\*\bin\psql.exe"
    )) {
        $found = Get-Item $p -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
        if ($found) { return Split-Path -Parent $found.FullName }
    }
    return $null
}

$phpRes = Resolve-ScholyxPhp -BackendDir $BackendDir
if (-not $phpRes.Path) {
    Write-Host "[FAIL] Khong tim thay PHP >= $($phpRes.MinVersion)." -ForegroundColor Red
    exit 1
}
$PhpExe = $phpRes.Path
Use-ScholyxPhpInPath -PhpExe $PhpExe
$PhpExtArgs = @(Get-ScholyxPhpExtArgs -PhpExe $PhpExe)

$PgBin = Find-PgBin
if (-not $PgBin) {
    Write-Host "[FAIL] Khong tim thay PostgreSQL bin (initdb/pg_ctl/psql)." -ForegroundColor Red
    exit 1
}
$InitDb    = Join-Path $PgBin "initdb.exe"
$PgCtl     = Join-Path $PgBin "pg_ctl.exe"
$PsqlExe   = Join-Path $PgBin "psql.exe"
$PgIsReady = Join-Path $PgBin "pg_isready.exe"
foreach ($tool in @($InitDb, $PgCtl, $PsqlExe, $PgIsReady)) {
    if (-not (Test-Path -LiteralPath $tool)) {
        Write-Host "[FAIL] Thieu cong cu PostgreSQL: $tool" -ForegroundColor Red
        exit 1
    }
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$TempRoot  = Join-Path ([System.IO.Path]::GetTempPath()) ("scholyx-db-verify-" + [System.Guid]::NewGuid().ToString("N").Substring(0, 10))
$DataDir   = Join-Path $TempRoot "data"
$LogFile   = Join-Path $TempRoot "pg.log"
$CmdLogDir = Join-Path $TempRoot "cmd-logs"
New-Item -ItemType Directory -Force -Path $CmdLogDir | Out-Null

$script:CmdCounter = 0
$script:TotalWatch = [System.Diagnostics.Stopwatch]::StartNew()
$script:ScenarioWatch = $null
$script:Results = New-Object System.Collections.Generic.List[object]

function Quote-WinArg {
    param([string]$Value)
    if ($null -eq $Value -or $Value -eq "") { return '""' }
    if ($Value -notmatch '[\s"]') { return $Value }
    $escaped = $Value -replace '(\\*)"', '$1$1\"'
    $escaped = $escaped -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}

function Get-RemainingBudgetMs {
    param([int]$CapSeconds = 120)
    $totalRem = ($TotalTimeoutSeconds * 1000) - $script:TotalWatch.ElapsedMilliseconds
    $capMs = $CapSeconds * 1000
    if ($null -ne $script:ScenarioWatch) {
        $scenRem = ($ScenarioTimeoutSeconds * 1000) - $script:ScenarioWatch.ElapsedMilliseconds
        $capMs = [Math]::Min($capMs, $scenRem)
    }
    $rem = [Math]::Min($capMs, $totalRem)
    if ($rem -le 0) {
        throw "TIMEOUT: Vuot gioi han thoi gian ($ScenarioTimeoutSeconds s/kich ban hoac $TotalTimeoutSeconds s tong)."
    }
    return [int]$rem
}

function Read-FileShared {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return "" }
    $fs = $null
    $sr = $null
    try {
        $fs = New-Object System.IO.FileStream($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, ([System.IO.FileShare]::ReadWrite -bor [System.IO.FileShare]::Delete))
        $sr = New-Object System.IO.StreamReader($fs, $Utf8NoBom)
        return $sr.ReadToEnd()
    } catch {
        return ""
    } finally {
        if ($null -ne $sr) { $sr.Dispose() }
        if ($null -ne $fs) { $fs.Dispose() }
    }
}

function Invoke-ProcessFileLogged {
    param(
        [Parameter(Mandatory=$true)][string]$FilePath,
        [Parameter(Mandatory=$true)][string[]]$Arguments,
        [Parameter(Mandatory=$true)][string]$Label,
        [int]$TimeoutSeconds = 120,
        [string]$WorkingDirectory = $RootDir
    )
    $script:CmdCounter++
    $prefix = Join-Path $CmdLogDir ("{0:D3}_{1}" -f $script:CmdCounter, ($Label -replace '[^a-zA-Z0-9_-]', '_'))
    $outPath = "$prefix.out.log"
    $errPath = "$prefix.err.log"

    $argLine = ($Arguments | ForEach-Object { Quote-WinArg $_ }) -join " "
    $budgetMs = Get-RemainingBudgetMs -CapSeconds $TimeoutSeconds

    $proc = Start-Process -FilePath $FilePath `
        -ArgumentList $argLine `
        -WorkingDirectory $WorkingDirectory `
        -RedirectStandardOutput $outPath `
        -RedirectStandardError $errPath `
        -NoNewWindow `
        -PassThru

    # PowerShell 5.1 requires caching Handle so Process.ExitCode is populated after WaitForExit
    $handle = $proc.Handle
    $exited = $proc.WaitForExit($budgetMs)
    if (-not $exited) {
        try { $proc.Kill() } catch {}
        $outTxt = Read-FileShared -Path $outPath
        $errTxt = Read-FileShared -Path $errPath
        throw "TIMEOUT ($Label sau $([math]::Round($budgetMs/1000.0,1))s). STDOUT: $outTxt | STDERR: $errTxt"
    }

    # Ensure OS flushes redirected files after WaitForExit
    $proc.WaitForExit()
    $exitCode = [int]$proc.ExitCode
    $null = $handle
    $stdout = Read-FileShared -Path $outPath
    $stderr = Read-FileShared -Path $errPath

    return [PSCustomObject]@{
        ExitCode = $exitCode
        Stdout   = $stdout.Trim()
        Stderr   = $stderr.Trim()
        OutPath  = $outPath
        ErrPath  = $errPath
    }
}

function Invoke-Psql {
    param(
        [Parameter(Mandatory=$true)][string]$Database,
        [string]$Sql = "",
        [string]$File = "",
        [string]$Label = "psql"
    )
    $sqlFileToUse = $File
    $tempSql = $null
    if (-not $sqlFileToUse) {
        $script:CmdCounter++
        $tempSql = Join-Path $CmdLogDir ("{0:D3}_{1}.sql" -f $script:CmdCounter, ($Label -replace '[^a-zA-Z0-9_-]', '_'))
        [System.IO.File]::WriteAllText($tempSql, $Sql, $Utf8NoBom)
        $sqlFileToUse = $tempSql
    }
    $argsList = @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "$TempPort", "-U", "fixture_owner", "-d", $Database, "-A", "-t", "-q", "-f", $sqlFileToUse)
    $res = Invoke-ProcessFileLogged -FilePath $PsqlExe -Arguments $argsList -Label $Label -TimeoutSeconds $ScenarioTimeoutSeconds
    if ($res.ExitCode -ne 0) {
        throw "psql failed on $Database (exit $($res.ExitCode)): $($res.Stderr) $($res.Stdout)"
    }
    return $res.Stdout
}

function Invoke-Bootstrap {
    param(
        [Parameter(Mandatory=$true)][string]$Database,
        [string[]]$ExtraArgs = @(),
        [switch]$ExpectFailure,
        [string]$Label = "bootstrap"
    )
    $prevEnv = @{}
    $overrides = @{
        "APP_ENV"                   = "testing"
        "DB_CONNECTION"             = "pgsql"
        "DB_HOST"                   = "127.0.0.1"
        "DB_PORT"                   = "$TempPort"
        "DB_DATABASE"               = $Database
        "DB_USERNAME"               = "fixture_owner"
        "DB_PASSWORD"               = ""
        "DB_SSLMODE"                = "disable"
        "DATABASE_URL"              = ""
        "DB_URL"                    = ""
        "SCHOLYX_LOCAL_DB_APPROVED" = $Database
        "SCHOLYX_PG_ISREADY"        = $PgIsReady
        "SCHOLYX_SEED_DEMO"         = ""
    }
    foreach ($k in $overrides.Keys) {
        $prevEnv[$k] = [Environment]::GetEnvironmentVariable($k, "Process")
        [Environment]::SetEnvironmentVariable($k, $overrides[$k], "Process")
    }
    try {
        $scriptPath = Join-Path $RootDir "scripts\bootstrap-database.php"
        $allArgs = @()
        if ($PhpExtArgs.Count -gt 0) { $allArgs += $PhpExtArgs }
        $allArgs += $scriptPath
        if ($ExtraArgs.Count -gt 0) { $allArgs += $ExtraArgs }
        $res = Invoke-ProcessFileLogged -FilePath $PhpExe -Arguments $allArgs -Label $Label -TimeoutSeconds $ScenarioTimeoutSeconds
        $combined = ($res.Stdout + "`n" + $res.Stderr).Trim()
        if ($ExpectFailure) {
            if ($res.ExitCode -eq 0) {
                throw "Expected bootstrap failure on $Database but succeeded:`n$combined"
            }
            return $combined
        }
        if ($res.ExitCode -ne 0) {
            throw "Bootstrap failed on $Database (exit $($res.ExitCode)):`n$combined"
        }
        return $combined
    } finally {
        foreach ($k in $prevEnv.Keys) {
            [Environment]::SetEnvironmentVariable($k, $prevEnv[$k], "Process")
        }
    }
}

function Get-DbDigest {
    param([string]$Database)
    $sql = @"
SELECT md5(COALESCE((SELECT jsonb_agg(to_jsonb(b) ORDER BY ma_bai_giang) FROM bai_giang b)::text,''))
    || '|' || md5(COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM scholyx_bootstrap_history h)::text,''))
    || '|' || md5(COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM accounts a)::text,''))
    || '|' || md5(COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY ma_tai_lieu) FROM tai_lieu_tri_thuc r)::text,''))
    || '|' || (SELECT count(*)::text FROM laravel_migrations);
"@
    return Invoke-Psql -Database $Database -Sql $sql -Label "digest_$Database"
}

function Get-SchemaFingerprint {
    param([string]$Database)
    $sql = @"
WITH objs AS (
  SELECT 'table:' || tablename AS k FROM pg_tables WHERE schemaname='public'
  UNION ALL
  SELECT 'view:' || viewname FROM pg_views WHERE schemaname='public'
  UNION ALL
  SELECT 'col:' || table_name || '.' || column_name || ':' || udt_name || ':' || is_nullable || ':' || COALESCE(column_default,'')
    FROM information_schema.columns WHERE table_schema='public'
  UNION ALL
  SELECT 'con:' || conrelid::regclass::text || ':' || contype::text || ':' || pg_get_constraintdef(oid)
    FROM pg_constraint WHERE connamespace='public'::regnamespace
  UNION ALL
  SELECT 'idx:' || indexname || ':' || indexdef
    FROM pg_indexes WHERE schemaname='public'
  UNION ALL
  SELECT 'trg:' || tgrelid::regclass::text || ':' || tgname || ':' || pg_get_triggerdef(oid)
    FROM pg_trigger
    WHERE NOT tgisinternal
      AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)
)
SELECT md5(string_agg(k, E'\n' ORDER BY k COLLATE "C")) FROM objs;
"@
    return Invoke-Psql -Database $Database -Sql $sql -Label "schema_fp_$Database"
}

function Assert-Eq {
    param($Actual, $Expected, [string]$Label)
    if ("$Actual" -ne "$Expected") {
        throw "Assertion failed [$Label]: expected '$Expected', got '$Actual'"
    }
}

function Run-Scenario {
    param(
        [Parameter(Mandatory=$true)][string]$Id,
        [Parameter(Mandatory=$true)][string]$Title,
        [Parameter(Mandatory=$true)][scriptblock]$Body
    )
    Write-Host "`n[$Id] $Title..." -ForegroundColor Cyan
    $script:ScenarioWatch = [System.Diagnostics.Stopwatch]::StartNew()
    try {
        $evidence = & $Body
        $elapsed = [math]::Round($script:ScenarioWatch.Elapsed.TotalSeconds, 2)
        $script:Results.Add([PSCustomObject]@{
            Id       = $Id
            Title    = $Title
            Status   = "PASS"
            Seconds  = $elapsed
            Evidence = "$evidence"
        })
        Write-Host "[PASS] [$Id] (${elapsed}s) $evidence" -ForegroundColor Green
        return $true
    } catch {
        $elapsed = [math]::Round($script:ScenarioWatch.Elapsed.TotalSeconds, 2)
        $msg = $_.Exception.Message
        $status = if ($msg -match '^TIMEOUT') { "TIMEOUT" } else { "FAIL" }
        $script:Results.Add([PSCustomObject]@{
            Id       = $Id
            Title    = $Title
            Status   = $status
            Seconds  = $elapsed
            Evidence = $msg
        })
        Write-Host "[$status] [$Id] (${elapsed}s) $msg" -ForegroundColor Red
        return $false
    } finally {
        $script:ScenarioWatch = $null
    }
}

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host " SCHOLYX - KIEM THU CO LAP DB-01..DB-04 (POSTGRESQL TAM)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "[INFO] PHP        : $PhpExe (v$($phpRes.Version))" -ForegroundColor Gray
Write-Host "[INFO] PostgreSQL : $PgBin (port $TempPort)" -ForegroundColor Gray
Write-Host "[INFO] Temp dir   : $TempRoot" -ForegroundColor Gray
Write-Host "[INFO] Timeouts   : ${ScenarioTimeoutSeconds}s/kich ban, ${TotalTimeoutSeconds}s tong" -ForegroundColor Gray

$overallOk = $false
$pgStarted = $false

try {
    # 0. Initialize & start isolated temporary PostgreSQL 17 instance (file-redirected Start-Process, no pipe hang)
    $initRes = Invoke-ProcessFileLogged -FilePath $InitDb `
        -Arguments @("-D", $DataDir, "-U", "fixture_owner", "--auth=trust", "--encoding=UTF8", "--no-locale") `
        -Label "initdb" -TimeoutSeconds 60
    if ($initRes.ExitCode -ne 0) {
        throw "initdb failed (exit $($initRes.ExitCode)): $($initRes.Stderr) $($initRes.Stdout)"
    }

    $startRes = Invoke-ProcessFileLogged -FilePath $PgCtl `
        -Arguments @("-D", $DataDir, "-o", "-c listen_addresses=127.0.0.1 -p $TempPort", "-l", $LogFile, "-w", "-t", "30", "start") `
        -Label "pg_ctl_start" -TimeoutSeconds 45
    if ($startRes.ExitCode -ne 0) {
        throw "pg_ctl start failed (exit $($startRes.ExitCode)): $($startRes.Stderr) $($startRes.Stdout)"
    }
    $pgStarted = $true

    # Explicitly confirm readiness with pg_isready (bounded 30s)
    $readyOk = $false
    $readyWatch = [System.Diagnostics.Stopwatch]::StartNew()
    while ($readyWatch.Elapsed.TotalSeconds -lt 30) {
        $r = Invoke-ProcessFileLogged -FilePath $PgIsReady -Arguments @("-h", "127.0.0.1", "-p", "$TempPort", "-U", "fixture_owner", "-t", "3") -Label "pg_isready" -TimeoutSeconds 10
        if ($r.ExitCode -eq 0) {
            $readyOk = $true
            break
        }
        Start-Sleep -Milliseconds 300
    }
    if (-not $readyOk) {
        throw "TIMEOUT: pg_isready did not report ready within 30s on 127.0.0.1:$TempPort."
    }

    $pgVer = Invoke-Psql -Database "postgres" -Sql "SELECT version();" -Label "pg_version"
    Write-Host "[INFO] Server     : $pgVer" -ForegroundColor Gray

    $script:fpNew = ""
    $baseFile = Join-Path $RootDir "database\scholyx_database.sql"
    $seedFile = Join-Path $RootDir "database\seeds\020_seed_mock_exam_and_test_data.sql"

    # Scenario 1/6: Fresh DB with default demo seed + 3-run idempotency (DB-02, DB-03, DB-04)
    $ok = Run-Scenario -Id "1/6" -Title "Fresh DB (mac dinh demo seed) + cms_signature/verify_bootstrap + 3-run idempotency" -Body {
        $out1 = Invoke-Bootstrap -Database "f_new_test" -Label "s1_run1"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM accounts;" -Label "s1_accounts") "10" "accounts"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM mon_hoc;" -Label "s1_mon") "7" "mon_hoc"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM chu_de;" -Label "s1_chude") "43" "chu_de"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM bai_giang;" -Label "s1_bg") "169" "bai_giang"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM cau_hoi;" -Label "s1_ch") "49" "cau_hoi"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM de_thi;" -Label "s1_dt") "9" "de_thi"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM bai_lam;" -Label "s1_bl") "90" "bai_lam"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM so_cau_sai;" -Label "s1_scs") "4" "so_cau_sai"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM tai_lieu_tri_thuc;" -Label "s1_rag") "21" "tai_lieu_tri_thuc"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM tai_lieu_tri_thuc_doan;" -Label "s1_chunk") "7" "tai_lieu_tri_thuc_doan"
        Assert-Eq (Invoke-Psql -Database "f_new_test" -Sql "SELECT count(*) FROM scholyx_bootstrap_history WHERE id='seed:020-demo';" -Label "s1_ledger") "1" "seed:020-demo ledger"
        $d1 = Get-DbDigest -Database "f_new_test"
        $null = Invoke-Bootstrap -Database "f_new_test" -Label "s1_run2"
        $d2 = Get-DbDigest -Database "f_new_test"
        Assert-Eq $d2 $d1 "2nd run digest"
        $null = Invoke-Bootstrap -Database "f_new_test" -Label "s1_run3"
        $d3 = Get-DbDigest -Database "f_new_test"
        Assert-Eq $d3 $d1 "3rd run digest"
        $script:fpNew = Get-SchemaFingerprint -Database "f_new_test"
        return "accounts=10, mon=7, chude=43, bg=169, ch=49, de=9, bl=90, scs=4, rag=21/7, 3-run digest=$d1, schema_fp=$($script:fpNew)"
    }
    if (-not $ok) { throw "Stopped after scenario 1/6 failure." }

    # Scenario 2/6: Clean base DB (--no-demo-seed) & schema fingerprint equivalence (DB-01, DB-04)
    $ok = Run-Scenario -Id "2/6" -Title "Fresh DB sach (--no-demo-seed) & so sanh schema fingerprint (DB-01, DB-04)" -Body {
        $null = Invoke-Bootstrap -Database "f_clean_test" -ExtraArgs @("--no-demo-seed") -Label "s2_clean"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM accounts;" -Label "s2_acc") "0" "clean accounts=0"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM bai_lam;" -Label "s2_bl") "0" "clean bai_lam=0"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM mon_hoc;" -Label "s2_mon") "7" "clean mon_hoc=7"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM chu_de;" -Label "s2_chude") "43" "clean chu_de=43"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM bai_giang;" -Label "s2_bg") "169" "clean bai_giang=169"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM tai_lieu_tri_thuc;" -Label "s2_rag") "21" "clean rag_docs=21"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM tai_lieu_tri_thuc_doan;" -Label "s2_chunk") "7" "clean rag_chunks=7"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM scholyx_bootstrap_history WHERE id='seed:020-demo';" -Label "s2_ledger") "0" "clean no demo ledger"
        $fpClean = Get-SchemaFingerprint -Database "f_clean_test"
        Assert-Eq $fpClean $script:fpNew "schema fingerprint (clean vs demo)"
        return "accounts=0, bai_lam=0, rag=21/7, schema_fp=$fpClean (MATCHES fresh demo DB)"
    }
    if (-not $ok) { throw "Stopped after scenario 2/6 failure." }

    # Scenario 3/6: Standalone demo seed 020 non-destructive idempotency (DB-01, DB-03)
    $ok = Run-Scenario -Id "3/6" -Title "Chay doc lap seed 020 2 lan lien tiep (non-destructive idempotency)" -Body {
        $null = Invoke-Psql -Database "f_clean_test" -File $seedFile -Label "s3_seed1"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM accounts;" -Label "s3_acc1") "10" "after 1st direct seed accounts"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM bai_lam;" -Label "s3_bl1") "90" "after 1st direct seed bai_lam"
        $ctl1 = Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM cau_tra_loi;" -Label "s3_ctl1"
        $null = Invoke-Psql -Database "f_clean_test" -File $seedFile -Label "s3_seed2"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM accounts;" -Label "s3_acc2") "10" "after 2nd direct seed accounts"
        Assert-Eq (Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM bai_lam;" -Label "s3_bl2") "90" "after 2nd direct seed bai_lam"
        $ctl2 = Invoke-Psql -Database "f_clean_test" -Sql "SELECT count(*) FROM cau_tra_loi;" -Label "s3_ctl2"
        Assert-Eq $ctl2 $ctl1 "after 2nd direct seed cau_tra_loi"
        return "run1/run2 identical: accounts=10, bai_lam=90, cau_tra_loi=$ctl2"
    }
    if (-not $ok) { throw "Stopped after scenario 3/6 failure." }

    # Scenario 4/6: Upgrade from existing base SQL + preserve edited row + schema equivalence (DB-04)
    $ok = Run-Scenario -Id "4/6" -Title "Nang cap tu DB nen co san (bao toan du lieu + dong nhat schema)" -Body {
        $null = Invoke-Psql -Database "postgres" -Sql "CREATE DATABASE f_old_test ENCODING 'UTF8' TEMPLATE template0;" -Label "s4_create"
        $null = Invoke-Psql -Database "f_old_test" -File $baseFile -Label "s4_import_base"
        $null = Invoke-Psql -Database "f_old_test" -Sql "UPDATE bai_giang SET tieu_de='Existing fixture', noi_dung='Preserved fixture' WHERE ma_bai_giang='BG_TOAN_KSHS_01';" -Label "s4_edit"
        $beforeRow = Invoke-Psql -Database "f_old_test" -Sql "SELECT md5(to_jsonb(b)::text) FROM bai_giang b WHERE ma_bai_giang='BG_TOAN_KSHS_01';" -Label "s4_before"
        $null = Invoke-Bootstrap -Database "f_old_test" -Label "s4_up1"
        $afterRow = Invoke-Psql -Database "f_old_test" -Sql "SELECT md5((to_jsonb(b)-'mo_ta'-'updated_by'-'cms_published_key_points')::text) FROM bai_giang b WHERE ma_bai_giang='BG_TOAN_KSHS_01';" -Label "s4_after"
        Assert-Eq $afterRow $beforeRow "preserved edited BG_TOAN_KSHS_01"
        Assert-Eq (Invoke-Psql -Database "f_old_test" -Sql "SELECT count(*) FROM accounts;" -Label "s4_acc") "0" "upgrade does not inject demo accounts"
        $fpOld = Get-SchemaFingerprint -Database "f_old_test"
        Assert-Eq $fpOld $script:fpNew "schema fingerprint (upgraded vs fresh)"
        $dOld1 = Get-DbDigest -Database "f_old_test"
        $null = Invoke-Bootstrap -Database "f_old_test" -Label "s4_up2"
        $dOld2 = Get-DbDigest -Database "f_old_test"
        Assert-Eq $dOld2 $dOld1 "upgraded 2nd run digest"
        return "BG_TOAN_KSHS_01 preserved ($afterRow), accounts=0, schema_fp=$fpOld (MATCHES fresh DB)"
    }
    if (-not $ok) { throw "Stopped after scenario 4/6 failure." }

    # Scenario 5/6: Atomic rollback on migration fault + repair rerun (DB-04)
    $ok = Run-Scenario -Id "5/6" -Title "Rollback nguyen tu khi migration loi & chay lai sau khi go loi" -Body {
        $null = Invoke-Psql -Database "postgres" -Sql "CREATE DATABASE f_fault_test ENCODING 'UTF8' TEMPLATE template0;" -Label "s5_create"
        $null = Invoke-Psql -Database "f_fault_test" -File $baseFile -Label "s5_import_base"
        $null = Invoke-Psql -Database "f_fault_test" -Sql "ALTER TABLE tai_lieu_tri_thuc ADD COLUMN rag_version text;" -Label "s5_fault"
        $errMsg = Invoke-Bootstrap -Database "f_fault_test" -ExpectFailure -Label "s5_expect_fail"
        $rolledBack = Invoke-Psql -Database "f_fault_test" -Sql "SELECT to_regclass('public.scholyx_bootstrap_history') IS NULL AND to_regclass('public.laravel_migrations') IS NULL AND to_regclass('public.cms_lesson_revisions') IS NULL;" -Label "s5_check_rb"
        Assert-Eq $rolledBack "t" "atomic rollback"
        $null = Invoke-Psql -Database "f_fault_test" -Sql "ALTER TABLE tai_lieu_tri_thuc DROP COLUMN rag_version;" -Label "s5_repair"
        $null = Invoke-Bootstrap -Database "f_fault_test" -Label "s5_rerun"
        $fpFault = Get-SchemaFingerprint -Database "f_fault_test"
        Assert-Eq $fpFault $script:fpNew "repaired fault DB schema"
        return "rollback verified (ledger/migrations/revisions NULL), repaired rerun schema_fp=$fpFault"
    }
    if (-not $ok) { throw "Stopped after scenario 5/6 failure." }

    # Scenario 6/6: Checksum drift rejection on seed:020-demo (DB-02, DB-04)
    $ok = Run-Scenario -Id "6/6" -Title "Tu choi replay khi lech checksum seed:020-demo trong ledger" -Body {
        $null = Invoke-Psql -Database "f_new_test" -Sql "UPDATE scholyx_bootstrap_history SET sha256=repeat('a',64) WHERE id='seed:020-demo';" -Label "s6_tamper"
        $errMsg = Invoke-Bootstrap -Database "f_new_test" -ExpectFailure -Label "s6_expect_fail"
        if ($errMsg -notmatch 'Checksum changed for seed:020-demo') {
            throw "Unexpected failure reason (expected checksum drift): $errMsg"
        }
        return "Rejected safely: Checksum changed for seed:020-demo"
    }
    if (-not $ok) { throw "Stopped after scenario 6/6 failure." }

    $overallOk = $true
} catch {
    Write-Host "`n[STOP] $($_.Exception.Message)" -ForegroundColor Red
} finally {
    if ($pgStarted -and (Test-Path -LiteralPath $DataDir)) {
        try {
            $null = Invoke-ProcessFileLogged -FilePath $PgCtl `
                -Arguments @("-D", $DataDir, "-m", "fast", "-w", "-t", "15", "stop") `
                -Label "pg_ctl_stop" -TimeoutSeconds 20
        } catch {}
    }

    $totalSec = [math]::Round($script:TotalWatch.Elapsed.TotalSeconds, 2)
    Write-Host "`n==============================================================" -ForegroundColor Cyan
    Write-Host " TONG KET KIEM THU DB-01..DB-04 (Tong thoi gian: ${totalSec}s)" -ForegroundColor Cyan
    Write-Host "==============================================================" -ForegroundColor Cyan
    foreach ($r in $script:Results) {
        $color = if ($r.Status -eq "PASS") { "Green" } else { "Red" }
        Write-Host (" [{0,-7}] {1} ({2,6}s) - {3}" -f $r.Status, $r.Id, $r.Seconds, $r.Title) -ForegroundColor $color
    }
    Write-Host "[INFO] Logs luu tai: $TempRoot" -ForegroundColor Gray

    if ($overallOk) {
        # Clean up this run's temporary cluster only after all 6 scenarios passed; never touch older temp dirs.
        Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "`n TAT CA 6 KICH BAN KIEM THU DB-01..DB-04 DEU DAT (PASS 100%)!" -ForegroundColor Green
        exit 0
    } else {
        Write-Host "`n KIEM THU DUNG DO CO LOI/TIMEOUT. Giu nguyen thu muc log: $TempRoot" -ForegroundColor Yellow
        exit 1
    }
}
