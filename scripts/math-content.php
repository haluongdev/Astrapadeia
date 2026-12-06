<?php

declare(strict_types=1);

use Scholyx\Shared\Validation\MathContent;

require __DIR__ . '/../backend/app/Shared/Validation/MathContent.php';

// Standalone maintenance CLI; needs only PHP PDO pgsql. Never loads the web app's .env.
$domains = [
    'questions' => ['cau_hoi', 'ma_cau_hoi', "JOIN public.ngan_hang_cau_hoi b USING (ma_ngan_hang)", 'b.ma_mon', 'r.loi_giai, r.du_lieu_cau_hoi::text AS nested'],
    'lessons' => ['bai_giang', 'ma_bai_giang', 'JOIN public.chu_de b USING (ma_chu_de)', 'b.ma_mon', 'NULL AS loi_giai, NULL AS nested'],
    'rag' => ['tai_lieu_tri_thuc', 'ma_tai_lieu', '', 'r.ma_mon', 'NULL AS loi_giai, NULL AS nested'],
];

function domainRows(PDO $pdo, array $spec, string $kind, ?string $id = null, bool $lock = false): iterable
{
    [$table, $key, $join, $subject, $extra] = $spec;
    $sql = "SELECT r.{$key} AS id, r.noi_dung, {$extra}, {$subject} AS subject,
               CASE WHEN EXISTS (SELECT 1 FROM public.cms_documents c WHERE c.kind = :kind AND c.content_id = r.{$key})
                    THEN 1 ELSE 0 END AS cms_linked
            FROM public.{$table} r {$join}";
    $sql .= $id === null ? " ORDER BY r.{$key}" : " WHERE r.{$key} = :id";
    if ($lock) $sql .= ' FOR UPDATE OF r';
    $stmt = $pdo->prepare($sql);
    $stmt->execute(['kind' => $kind] + ($id === null ? [] : ['id' => $id]));
    yield from $stmt;
}

function documentFromRow(array $row, string $kind): array
{
    $doc = ['noi_dung' => $row['noi_dung']];
    if ($kind === 'questions') {
        $doc['loi_giai'] = $row['loi_giai'];
        $doc['du_lieu_cau_hoi'] = json_decode((string)$row['nested'], false, 512, JSON_THROW_ON_ERROR);
    }
    return $doc;
}

function changeValue(array $doc, array $path): mixed
{
    $val = $doc;
    foreach ($path as $key) $val = ((array)$val)[$key] ?? null;
    return $val;
}

function applyField(PDO $pdo, array $spec, string $id, array $path, string $replacement): void
{
    [$table, $key] = $spec;
    $column = array_shift($path);
    if (in_array($column, ['noi_dung', 'loi_giai'], true) && !$path) {
        $stmt = $pdo->prepare("UPDATE public.{$table} SET {$column}=:value WHERE {$key}=:id");
        $stmt->execute(['value' => $replacement, 'id' => $id]);
    } elseif ($table === 'cau_hoi' && $column === 'du_lieu_cau_hoi' && (
        (count($path) === 2 && $path[0] === 'phuong_an' && is_int($path[1])) ||
        (count($path) === 3 && $path[0] === 'menh_de' && is_int($path[1]) && in_array($path[2], ['text', 'noi_dung'], true))
    )) {
        $stmt = $pdo->prepare("UPDATE public.cau_hoi SET du_lieu_cau_hoi=jsonb_set(du_lieu_cau_hoi, CAST(:path AS text[]), to_jsonb(CAST(:value AS text)), false) WHERE {$key}=:id");
        $stmt->execute(['path' => '{' . implode(',', $path) . '}', 'value' => $replacement, 'id' => $id]);
    } else {
        throw new RuntimeException('Path not writable by this tool.');
    }
    if ($stmt->rowCount() !== 1) throw new RuntimeException('Expected exactly one updated row.');
}

try {
    $mode = $argv[1] ?? '';
    $file = $argv[2] ?? '';
    if (!in_array($mode, ['audit', 'apply', 'rollback'], true) || !str_starts_with($file, '/')) {
        throw new RuntimeException('Usage: php scripts/math-content.php audit /absolute/report.json | (apply|rollback) /absolute/report.json SHA256 kind id');
    }
    $dsn = getenv('SCHOLYX_MATH_DSN') ?: '';
    if (!str_starts_with($dsn, 'pgsql:')) throw new RuntimeException('Set SCHOLYX_MATH_DSN to an explicit PostgreSQL PDO DSN.');
    $pdo = new PDO($dsn, getenv('SCHOLYX_MATH_DB_USER') ?: null, getenv('SCHOLYX_MATH_DB_PASSWORD') ?: null, [
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
    $pdo->beginTransaction();
    $pdo->exec($mode === 'audit' ? 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
    if ($mode !== 'audit') {
        // Take the lock before the first snapshot so concurrent CMS creation cannot be missed.
        $pdo->exec("SET LOCAL lock_timeout = '5s'");
        $pdo->exec('LOCK TABLE public.cms_documents IN SHARE MODE');
    }
    $target = $pdo->query("SELECT current_database() AS db, inet_server_addr()::text AS host, inet_server_port() AS port, extract(epoch FROM pg_postmaster_start_time())::text AS instance")->fetch();
    if ($mode === 'audit') {
        $counts = array_fill_keys([MathContent::CANONICAL, MathContent::NORMALIZE, MathContent::REVIEW, 'NO_MATH_MARKER'], 0);
        $records = [];
        $add = static function (string $kind, string $id, array $result, bool $writable) use (&$counts, &$records): void {
            $status = $result['status'] === MathContent::CANONICAL && !$result['hasMath'] ? 'NO_MATH_MARKER' : $result['status'];
            ++$counts[$status];
            $records[] = ['kind' => $kind, 'id' => $id, 'status' => $status, 'issues' => $result['issues'],
                'changes' => $result['changes'], 'writable' => $writable && $status === MathContent::NORMALIZE];
        };
        foreach ($domains as $kind => $spec) {
            foreach (domainRows($pdo, $spec, $kind) as $row) {
                $add($kind, (string)$row['id'], MathContent::document($kind, documentFromRow($row, $kind), $row['subject'] === 'TOAN'), !$row['cms_linked']);
            }
        }
        foreach ($pdo->query("SELECT kind, content_id, payload FROM public.cms_documents WHERE kind IN ('questions','lessons','rag') ORDER BY kind, content_id") as $row) {
            $doc = (array)json_decode($row['payload'], false, 512, JSON_THROW_ON_ERROR);
            $add('cms:' . $row['kind'], $row['content_id'], MathContent::document($row['kind'], $doc, in_array($doc['subjectId'] ?? $doc['ma_mon'] ?? null, ['toan','TOAN'], true)), false);
        }
        foreach ($pdo->query("SELECT ma_tin_nhan::text AS id, noi_dung FROM public.tin_nhan_ai WHERE ben_gui = 'ai' ORDER BY ma_tin_nhan") as $row) {
            // Do not expose historic message text in reports or offer to rewrite it.
            $r = MathContent::inspect($row['noi_dung']);
            $add('ai', $row['id'], $r + ['changes' => []], false);
        }
        $pdo->commit();
        umask(0077);
        $json = json_encode(['version' => 1, 'database' => $target, 'counts' => $counts, 'records' => $records], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        $handle = fopen($file, 'xb');
        if ($handle === false) throw new RuntimeException('Report file must not exist.');
        try {
            if (fwrite($handle, $json) !== strlen($json)) throw new RuntimeException('Incomplete report write.');
        } finally {
            fclose($handle);
        }
        echo json_encode(['counts' => $counts, 'total' => count($records), 'sha256' => hash('sha256', $json)], JSON_THROW_ON_ERROR) . PHP_EOL;
        exit(0);
    }

    [$approvedSha, $kind, $id] = array_pad(array_slice($argv, 3, 3), 3, '');
    if (!isset($domains[$kind]) || $id === '' || getenv('SCHOLYX_MATH_WRITE_DATABASE') !== $target['db']) {
        throw new RuntimeException('Writes require kind, id and SCHOLYX_MATH_WRITE_DATABASE equal to current_database().');
    }
    $raw = file_get_contents($file);
    if ($raw === false || !hash_equals(hash('sha256', $raw), $approvedSha)) throw new RuntimeException('Reviewed report digest does not match.');
    $plan = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    if (($plan['version'] ?? null) !== 1 || ($plan['database'] ?? null) !== $target) throw new RuntimeException('Report was generated for a different database/instance.');
    $entry = null;
    foreach ($plan['records'] as $r) if ($r['kind'] === $kind && $r['id'] === $id) { $entry = $r; break; }
    if (!$entry || !$entry['writable'] || !$entry['changes']) throw new RuntimeException('Record is not approved for automatic conversion.');
    $rows = iterator_to_array(domainRows($pdo, $domains[$kind], $kind, $id, true), false);
    $row = $rows[0] ?? null;
    if (!$row || $row['cms_linked']) throw new RuntimeException('Record missing or linked to a CMS document.');
    $doc = documentFromRow($row, $kind);
    $changes = $entry['changes'];
    $same = true;
    $from = $mode === 'apply' ? 'before' : 'after';
    $to = $mode === 'apply' ? 'after' : 'before';
    foreach ($changes as $change) {
        $verify = MathContent::inspect($change['before'], $row['subject'] === 'TOAN');
        if ($verify['status'] !== MathContent::NORMALIZE || $verify['after'] !== $change['after']) throw new RuntimeException('Report contains a change outside supported normalization.');
        $same = $same && changeValue($doc, $change['path']) === $change[$to];
    }
    if (!$same) {
        foreach ($changes as $change) {
            if (changeValue($doc, $change['path']) !== $change[$from]) throw new RuntimeException('Stale report; at least one field changed since review. No writes made.');
        }
        if ($mode === 'apply' && MathContent::document($kind, $doc, $row['subject'] === 'TOAN')['changes'] !== $changes) {
            throw new RuntimeException('The current record no longer has the reviewed normalization plan.');
        }
        foreach ($changes as $change) applyField($pdo, $domains[$kind], $id, $change['path'], $change[$to]);
        $after = documentFromRow(iterator_to_array(domainRows($pdo, $domains[$kind], $kind, $id), false)[0], $kind);
        foreach ($changes as $change) if (changeValue($after, $change['path']) !== $change[$to]) throw new RuntimeException('Verification failed.');
    }
    $pdo->commit();
    echo ($same ? '0 records changed (already in requested state)' : '1 record changed and verified') . PHP_EOL;
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, 'Math maintenance stopped: ' . ($e instanceof PDOException ? 'PostgreSQL operation failed (' . $e->getCode() . ')' : $e->getMessage()) . PHP_EOL);
    exit(1);
}
