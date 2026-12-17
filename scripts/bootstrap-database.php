<?php

declare(strict_types=1);

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Console\Output\StreamOutput;

$step = 'configuration';
$name = '(unverified)';
try {
    $root = dirname(__DIR__);
    require "$root/backend/vendor/autoload.php";
    $app = require "$root/backend/bootstrap/app.php";
    $kernel = $app->make(Kernel::class);
    $kernel->bootstrap();
    if ($app->configurationIsCached() || !$app->environment('local', 'development', 'testing') || config('database.default') !== 'pgsql') {
        throw new RuntimeException('Requires local/development/testing, uncached configuration and default pgsql.');
    }
    $db = DB::connection('pgsql'); // Laravel resolves DATABASE_URL/DB_URL here, not a second dotenv parser.
    $cfg = $db->getConfig();
    $target = $cfg['database'] ?? '';
    $host = $cfg['host'] ?? '';
    $port = (string) ($cfg['port'] ?? '5432');
    $socketFixture = $app->environment('testing') && is_string($host) && preg_match('~^/tmp/sxf\.[a-zA-Z0-9]+$~D', $host) && str_ends_with((string)$target, '_test');
    if (!is_string($target) || !preg_match('/^[a-z][a-z0-9_]{0,62}$/D', $target)
        || preg_match('/prod|live|staging/i', $target) || (!$socketFixture && $host !== '127.0.0.1' && $host !== '::1')
        || !ctype_digit($port) || (int)$port < 1 || (int)$port > 65535 || isset($cfg['read']) || isset($cfg['write'])
        || getenv('SCHOLYX_LOCAL_DB_APPROVED') !== $target) {
        throw new RuntimeException('Refusing unapproved target. Use a literal loopback host and set SCHOLYX_LOCAL_DB_APPROVED to the exact local database name.');
    }
    $name = $target;
    $args = array_slice($argv, 1);
    if (in_array('--python-check', $args, true)) {
        $pythonEnv = is_file("$root/ai_service/.env") ? Dotenv\Dotenv::parse(file_get_contents("$root/ai_service/.env")) : [];
        $urlItUses = getenv('DATABASE_URL') ?: ($pythonEnv['DATABASE_URL'] ?? '');
        $parsed = parse_url($urlItUses);
        if (!$parsed || !in_array($parsed['scheme'] ?? '', ['postgres','postgresql','postgresql+psycopg2'],true)
            || ($parsed['host'] ?? '') !== $host || (string)($parsed['port'] ?? 5432) !== $port
            || ($parsed['path'] ?? '') !== '/'.$name || isset($parsed['query']) || isset($parsed['fragment'])) {
            throw new RuntimeException('Python DATABASE_URL does not match verified local host, port and database. Set ai_service/.env explicitly.');
        }
        echo "[AI OK] Python database target matches Laravel.\n";
        exit(0);
    }
    $envSeedDemo = getenv('SCHOLYX_SEED_DEMO');
    $noDemoSeed = in_array('--no-demo-seed', $args, true)
        || ($envSeedDemo !== false && in_array(strtolower(trim($envSeedDemo)), ['0', 'false', 'no', 'off'], true));
    $forceSeedDemo = in_array('--seed-demo', $args, true)
        || ($envSeedDemo !== false && in_array(strtolower(trim($envSeedDemo)), ['1', 'true', 'yes', 'on'], true));
    if ($noDemoSeed && $forceSeedDemo) {
        throw new RuntimeException('Conflicting options: cannot combine --no-demo-seed and --seed-demo.');
    }
    $seedDemoOnFresh = !$noDemoSeed;
    $step = 'local PostgreSQL connectivity';
    $ready = getenv('SCHOLYX_PG_ISREADY') ?: 'pg_isready';
    $proc = proc_open([$ready,'-h',$host,'-p',$port,'-t','3'],[0=>STDIN,1=>STDOUT,2=>STDERR],$pipes);
    if (!is_resource($proc) || proc_close($proc) !== 0) throw new RuntimeException('pg_isready failed; start the configured local PostgreSQL service.');
    foreach (['PGSERVICE','PGSERVICEFILE','PGOPTIONS'] as $key) {
        if (getenv($key)) throw new RuntimeException("Unset $key before running local bootstrap.");
    }
    $actual = static function (PDO $pdo, string $expected) use ($socketFixture,$host): void {
        $row = $pdo->query('SELECT current_database() AS db, inet_server_addr()::text AS addr, current_setting(\'server_encoding\') AS encoding, current_setting(\'data_directory\', true) AS data_dir')->fetch(PDO::FETCH_ASSOC);
        if ($row['db'] !== $expected || $row['encoding'] !== 'UTF8'
            || ($socketFixture ? ($row['addr'] !== null || $row['data_dir'] !== "$host/data") : !in_array($row['addr'], ['127.0.0.1/32','::1/128','127.0.0.1','::1'],true))) {
            throw new RuntimeException('Unexpected database/server identity or encoding.');
        }
    };
    // Maintenance connection uses the same effective Laravel host/port/credentials.
    $admin = $cfg;
    unset($admin['url'], $admin['name']);
    $admin['database'] = 'postgres';
    config(['database.connections.bootstrap_maintenance'=>$admin]);
    $maintenance=DB::connection('bootstrap_maintenance')->getPdo();
    $actual($maintenance,'postgres');
    $maintenance->exec('SELECT pg_advisory_lock(1633842036, 117)');
    try {
        $stmt=$maintenance->prepare('SELECT 1 FROM pg_database WHERE datname = ?');
        $stmt->execute([$name]);
        if (!$stmt->fetchColumn()) {
            $step = 'CREATE DATABASE';
            $maintenance->exec('CREATE DATABASE "'.$name.'" ENCODING \'UTF8\' TEMPLATE template0');
        }
    } finally {
        $maintenance->exec('SELECT pg_advisory_unlock(1633842036,117)');
    }
    $pdo=$db->getPdo(); $actual($pdo,$name);
    $read = static function(string $path) use ($root): string {
        $data=file_get_contents("$root/$path");
        if ($data === false || $data === '') throw new RuntimeException("Missing migration payload: $path");
        return $data;
    };
    $exists = static function(string $relation) use($db): bool {
        return $db->selectOne('SELECT to_regclass(?) IS NOT NULL AS present',['public.'.$relation],false)->present;
    };
    $db->transaction(function() use($db,$pdo,$kernel,$root,$read,$exists,$seedDemoOnFresh,$forceSeedDemo,&$step): void {
        $db->statement('SET LOCAL search_path TO public, pg_catalog');
        $db->statement("SET LOCAL lock_timeout TO '10s'");
        $db->selectOne('SELECT pg_advisory_xact_lock(1633842036,118)',[],false);
        $empty = !$db->selectOne("SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')) AS present",[],false)->present;
        $base='database/scholyx_database.sql';
        $demoSeed='database/seeds/020_seed_mock_exam_and_test_data.sql';
        if ($empty) {
            $step=$base;
            $text=str_replace("\r\n","\n",$read($base));
            if (!preg_match('/\\\\set ON_ERROR_STOP on\n\s*BEGIN;\n(.*)\nCOMMIT;\s*\z/s',$text,$m)) throw new RuntimeException('Unexpected canonical SQL envelope');
            $db->unprepared($m[1]);
            echo "[DB] Applied $base (fresh database)\n";
        }
        $step='base schema prerequisites';
        foreach (['accounts','bai_giang','chu_de','cms_documents','cau_hoi','ngan_hang_cau_hoi','khuon_mau_de','tieu_chi_ma_tran','de_thi','cau_hoi_trong_de','tai_lieu_tri_thuc','tai_lieu_tri_thuc_doan','de_thi_day_du'] as $required) {
            if (!$exists($required)) throw new RuntimeException("Missing public.$required; legacy schema is not compatible. No automatic reimport.");
        }
        $db->unprepared("CREATE TABLE IF NOT EXISTS scholyx_bootstrap_history (id text PRIMARY KEY, version integer NOT NULL, sha256 text NOT NULL CHECK (length(sha256)=64), status text NOT NULL CHECK (status IN ('applied','adopted')), executed_at timestamptz NOT NULL DEFAULT now(), result text NOT NULL)");
        $note = static function(string $id,string $sha,string $status,string $result) use($db): void {
            $db->insert('INSERT INTO scholyx_bootstrap_history(id,version,sha256,status,result) VALUES (?,1,?,?,?)',[$id,$sha,$status,$result]);
        };
        $done = static function(string $id,string $sha) use($db): bool {
            $saved=$db->selectOne('SELECT sha256 FROM scholyx_bootstrap_history WHERE id = ?',[$id],false);
            if ($saved && !hash_equals($saved->sha256,$sha)) throw new RuntimeException("Checksum changed for $id; no automatic replay.");
            return $saved !== null;
        };
        $sql=[
            '023-ai-additive'=>'database/schema/023_ai_additive.sql',
            '023-rag-seed-insert-only'=>'database/schema/023_rag_seed_insert_only.sql',
            '024-curriculum-insert-only'=>'database/schema/024_curriculum_insert_only.sql',
        ];
        $deps=[
            '2026_12_08_000001_add_cms_assets'=>['cms_assets.sql','cms_signature.sql','cms_signature.json'],
            '2026_12_08_000002_retain_cms_video_versions'=>['cms_video_versions.sql','cms_signature.sql','cms_signature.json'],
            '2026_12_09_000001_reconcile_cms_schema'=>['cms_assets.sql','cms_video_versions.sql','cms_signature.sql','cms_signature.json'],
            '2026_12_15_000001_add_cms_lesson_revisions'=>['cms_lesson_revisions.sql'],
            '2026_12_16_000002_add_rag_generation'=>['qtnd_rag_versions.sql'],
        ];
        $migrations=[];
        $prior=$exists('laravel_migrations') ? array_column($db->select('SELECT migration FROM laravel_migrations',[],false),'migration') : [];
        foreach(glob("$root/backend/database/migrations/*.php") as $file) {
            $id=basename($file,'.php');
            $parts=[hash_file('sha256',$file)];
            foreach($deps[$id]??[] as $part) $parts[]=hash('sha256',$read('database/schema/'.$part));
            $sha=hash('sha256',implode(':',$parts));
            $step=$id;
            if ($done('laravel:'.$id,$sha) && !in_array($id,$prior,true)) throw new RuntimeException('Laravel migration history disagrees with bootstrap ledger.');
            $migrations[$id]=$sha;
        }
        $baseSha=hash('sha256',$read($base));
        $step=$base;
        if (!$done('base',$baseSha)) $note('base',$baseSha,$empty?'applied':'adopted',$empty?'New empty database':'Existing base; import not run; hash describes release reference only');
        $demoSeedApplied = false;
        $shouldRunDemoSeed = ($empty && $seedDemoOnFresh) || (!$empty && $forceSeedDemo);
        if ($shouldRunDemoSeed) {
            $step = $demoSeed;
            $demoRaw = $read($demoSeed);
            $demoSha = hash('sha256', $demoRaw);
            if (!$done('seed:020-demo', $demoSha)) {
                $demoText = str_replace("\r\n", "\n", $demoRaw);
                if (!preg_match('/\\\\set ON_ERROR_STOP on\n\s*BEGIN;\n(.*)\nCOMMIT;\s*\z/s', $demoText, $dm)) {
                    throw new RuntimeException('Unexpected demo seed SQL envelope');
                }
                $db->unprepared($dm[1]);
                $note('seed:020-demo', $demoSha, 'applied', $empty ? 'Applied demo seed on fresh database' : 'Applied demo seed via explicit --seed-demo');
                echo "[DB] Applied $demoSeed\n";
            }
            $demoSeedApplied = true;
        } else {
            $savedDemo = $db->selectOne('SELECT sha256 FROM scholyx_bootstrap_history WHERE id = ?', ['seed:020-demo'], false);
            if ($savedDemo !== null) {
                $demoSha = hash('sha256', $read($demoSeed));
                if (!hash_equals($savedDemo->sha256, $demoSha)) {
                    throw new RuntimeException('Checksum changed for seed:020-demo; no automatic replay.');
                }
            }
        }
        foreach($sql as $id=>$file) {
            $step=$file; $body=$read($file); $sha=hash('sha256',$body);
            if (!$done('sql:'.$id,$sha)) {
                if ($id === '024-curriculum-insert-only' && $empty) {
                    $fullCurriculumPath = 'database/migrations/024_grade12_tai_lieu_content.sql';
                    $step = $fullCurriculumPath;
                    $fullText = str_replace("\r\n", "\n", $read($fullCurriculumPath));
                    if (!preg_match('/\bBEGIN;\n(.*)\nCOMMIT;\s*\z/s', $fullText, $cm)) {
                        throw new RuntimeException('Unexpected 024 curriculum SQL envelope');
                    }
                    $db->unprepared($cm[1]);
                    $note('sql:'.$id,$sha,'applied','Executed full 024 curriculum on fresh database');
                    echo "[DB] Applied $fullCurriculumPath (fresh database)\n";
                } else {
                    $db->unprepared($body);
                    $note('sql:'.$id,$sha,'applied','Executed atomically');
                    echo "[DB] Applied $file\n";
                }
            }
        }
        $step='php artisan migrate --force --database=pgsql';
        $out=new StreamOutput(STDOUT);
        if ($kernel->call('migrate',['--force'=>true,'--database'=>'pgsql','--no-interaction'=>true],$out)!==0 || !$pdo->inTransaction()) throw new RuntimeException('Laravel migration failed or left bootstrap transaction.');
        $step='database/schema/verify_bootstrap.sql';
        $db->unprepared($read($step));
        $signature=$read('database/schema/cms_signature.sql');
        $expected=json_decode($read('database/schema/cms_signature.json'),true,flags:JSON_THROW_ON_ERROR);
        foreach($db->select($signature,[],false) as $row) {
            if (($expected[$row->object]??null)!==json_decode($row->definitions,true,flags:JSON_THROW_ON_ERROR)) throw new RuntimeException('CMS signature differs: '.$row->object);
            unset($expected[$row->object]);
        }
        if ($expected) throw new RuntimeException('Missing CMS signature objects: '.implode(', ',array_keys($expected)));
        if ($empty) {
            $step = 'fresh database data-equivalence verification';
            $counts = [
                'mon_hoc' => 7,
                'chu_de' => 43,
                'bai_giang' => 169,
                'tai_lieu_tri_thuc' => 21,
                'tai_lieu_tri_thuc_doan' => 7,
            ];
            if ($demoSeedApplied) {
                $counts += [
                    'accounts' => 10,
                    'cau_hoi' => 49,
                    'de_thi' => 9,
                    'bai_lam' => 90,
                    'so_cau_sai' => 4,
                ];
            } else {
                foreach (['accounts', 'bai_lam'] as $demoOnlyTable) {
                    $actualDemoRows = (int) $db->selectOne("SELECT count(*) AS c FROM public.$demoOnlyTable", [], false)->c;
                    if ($actualDemoRows !== 0) {
                        throw new RuntimeException("Clean base DB check failed for public.$demoOnlyTable: expected 0 with --no-demo-seed, found $actualDemoRows");
                    }
                }
            }
            foreach ($counts as $tbl => $minExpected) {
                $actualCount = (int) $db->selectOne("SELECT count(*) AS c FROM public.$tbl", [], false)->c;
                if ($actualCount < $minExpected) {
                    throw new RuntimeException("Fresh DB data check failed for public.$tbl: expected >= $minExpected, found $actualCount");
                }
            }
            $hasVideo = (bool) $db->selectOne(
                "SELECT EXISTS (
                    SELECT 1 FROM public.bai_giang_tai_nguyen link
                    JOIN public.cms_assets a ON a.id = link.tai_nguyen_id
                    WHERE link.bai_giang_id = 'BG_TOAN_KSHS_01'
                      AND a.loai_tai_nguyen = 'video'
                      AND a.trang_thai = 'active'
                ) AS ok",
                [],
                false
            )->ok;
            if (!$hasVideo) {
                throw new RuntimeException('Fresh DB data check failed: BG_TOAN_KSHS_01 missing migrated CMS video asset link.');
            }
            $migratedAssets = (int) $db->selectOne("SELECT count(*) AS c FROM public.cms_assets WHERE trang_thai = 'active'", [], false)->c;
            $migratedLinks = (int) $db->selectOne('SELECT count(*) AS c FROM public.bai_giang_tai_nguyen', [], false)->c;
            if ($migratedAssets < 167 || $migratedLinks < 169) {
                throw new RuntimeException("Fresh DB CMS asset migration check failed: expected >= 167 assets and >= 169 lesson links, found {$migratedAssets} assets and {$migratedLinks} links.");
            }
        }
        $after=array_column($db->select('SELECT migration FROM laravel_migrations',[],false),'migration');
        foreach($migrations as $id=>$sha) {
            if (!in_array($id,$after,true)) throw new RuntimeException("Missing Laravel tracking row for $id");
            if (!$done('laravel:'.$id,$sha)) $note('laravel:'.$id,$sha,in_array($id,$prior,true)?'adopted':'applied',in_array($id,$prior,true)?'Historical checksum unknown; current reference registered after verification':'Laravel migration completed');
        }
    });
    echo "[DB OK] $name: bootstrap and schema verified.\n";
} catch (Throwable $error) {
    $reason = $error instanceof PDOException ? preg_split('/\R/', $error->getMessage())[0] : ($error instanceof RuntimeException ? $error->getMessage() : $error::class);
    fwrite(STDERR,"[DB FAIL] database=$name; step=$step; $reason\nServices must not start. Check local configuration, schema and backup; do not reimport an existing database.\n");
    exit(1);
}
