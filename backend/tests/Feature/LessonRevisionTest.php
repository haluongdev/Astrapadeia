<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Scholyx\Shared\Database\UnitOfWork;
use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class LessonRevisionTest extends TestCaseHelper
{
    private PDO $pdo;
    private string $lesson;
    private string $topic;
    private string $initialVideoAsset;
    private array $teacher;
    private array $other;
    private array $student;
    private bool $installedBarrierTrigger = false;

    protected function setUp(): void
    {
        parent::setUp();
        $config = config('database.connections.pgsql');
        $host = strtolower(trim((string) ($config['host'] ?? '')));
        $isLoopbackOrSocket = str_starts_with($host, '/')
            || in_array($host, ['127.0.0.1', 'localhost', '::1'], true);
        if (getenv('QTND_G4_DISPOSABLE') !== 'yes' || !$isLoopbackOrSocket
            || !str_ends_with((string) ($config['database'] ?? ''), '_test') || !empty($config['url'])) {
            self::markTestSkipped('Requires explicit opt-in to an isolated local loopback or socket PostgreSQL *_test fixture database.');
        }
        $this->pdo = DatabaseConnection::getInstance();
        $serverAddr = $this->pdo->query('SELECT inet_server_addr()::text')->fetchColumn();
        self::assertTrue(
            $serverAddr === false || $serverAddr === null || $serverAddr === ''
                || in_array((string) $serverAddr, ['127.0.0.1', '127.0.0.1/32', '::1', '::1/128'], true),
            'Expected Unix socket or loopback PostgreSQL server, got: ' . var_export($serverAddr, true)
        );
        $hasTrigger = (bool) $this->pdo->query(
            "SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'g4_test_publish_barrier' AND tgrelid = 'public.cms_lesson_revisions'::regclass AND NOT tgisinternal)"
        )->fetchColumn();
        if (!$hasTrigger) {
            $this->pdo->exec(<<<'SQL'
                CREATE OR REPLACE FUNCTION g4_test_publish_barrier() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
                 IF NEW.state = 'published' THEN
                   IF NEW.snapshot #>> '{document,title}' = 'G4 TEST: fail after projection' THEN
                     RAISE EXCEPTION 'fixture: fail after projection';
                   ELSIF NEW.snapshot #>> '{document,title}' = 'Bản mới' THEN
                     PERFORM pg_advisory_xact_lock(20261215, 401);
                   END IF;
                 END IF;
                 RETURN NEW;
                END $$;
                CREATE TRIGGER g4_test_publish_barrier BEFORE UPDATE ON cms_lesson_revisions
                 FOR EACH ROW EXECUTE FUNCTION g4_test_publish_barrier();
            SQL);
            $this->installedBarrierTrigger = true;
        }
        $this->teacher = $this->createAuthenticatedUser(['qtnd']);
        $this->other = $this->createAuthenticatedUser(['qtnd']);
        $this->student = $this->createAuthenticatedUser();
        $this->lesson = 'g4-' . Str::lower((string) Str::uuid());
        $this->topic = $this->lesson . '-topic';
        $this->pdo->exec("INSERT INTO mon_hoc(ma_mon,ten_mon) VALUES ('toan','Fixture') ON CONFLICT DO NOTHING");
        $this->sql("INSERT INTO chu_de(ma_chu_de,ma_mon,ten_chu_de,khoi_lop) VALUES (?,'toan','Fixture',12)", [$this->topic]);
        $this->sql("INSERT INTO bai_giang(ma_bai_giang,ma_chu_de,tieu_de,noi_dung,trang_thai,muc_truy_cap)
            VALUES (?,?,'Bản cũ','Nội dung cũ','published','public')", [$this->lesson, $this->topic]);
        $this->initialVideoAsset = $this->asset('abcdefghijk', 'Video ban đầu');
        $this->sql("INSERT INTO bai_giang_tai_nguyen(bai_giang_id,tai_nguyen_id,vai_tro,thu_tu) VALUES (?,?,'video',0)", [$this->lesson, $this->initialVideoAsset]);
    }

    protected function tearDown(): void
    {
        if ($this->installedBarrierTrigger && isset($this->pdo)) {
            $this->pdo->exec('DROP TRIGGER IF EXISTS g4_test_publish_barrier ON cms_lesson_revisions');
            $this->pdo->exec('DROP FUNCTION IF EXISTS g4_test_publish_barrier()');
            $this->installedBarrierTrigger = false;
        }
        parent::tearDown();
    }

    private function sql(string $sql, array $args = []): mixed
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($args);
        return $stmt->columnCount() ? $stmt->fetchColumn() : null;
    }

    private function revision(string $method, string $path, ?array $body = null, ?array $user = null): array
    {
        return $this->request($method, '/api/cms/lessons/' . $this->lesson . '/revisions/' . $path,
            body: $body, cookies: ($user ?? $this->teacher)['cookies']);
    }

    private function ok(array $response): array
    {
        self::assertSame(200, $response['status'], $response['rawBody']);
        return $response['body'];
    }

    private function open(): array
    {
        return $this->ok($this->revision('POST', 'draft', ['expectedVersion' => 1]))['draft'];
    }

    private function cas(array $draft): array
    {
        return ['draftId' => $draft['id'], 'expectedVersion' => $draft['version']];
    }

    private function studentDetail(): array
    {
        return $this->ok($this->request('GET', '/api/lessons/' . $this->lesson,
            ['includeKeyPoints' => '1'], cookies: $this->student['cookies']))['lesson'];
    }

    private function asset(string $videoId = 'mnopqrstuvw', string $title = 'Fixture video'): string
    {
        $id = (string) Str::uuid();
        $this->sql("INSERT INTO cms_assets(id,ten_tai_nguyen,loai_tai_nguyen,nguon_tai_nguyen,dinh_dang,url_nguon,video_id)
            VALUES (?,?,'video','youtube','youtube',?,?)", [$id, $title, 'https://www.youtube.com/watch?v=' . $videoId, $videoId]);
        return $id;
    }

    /** Independent CLI process, kernel, connection and authenticated session. */
    private function worker(string $method, string $path, array $body, array $user): array
    {
        $code = <<<'PHP'
            require 'tests/bootstrap.php';
            [$method, $uri, $body, $cookies] = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
            $pdo = \Illuminate\Support\Facades\DB::connection('pgsql')->getPdo();
            $pdo->exec("SET application_name = 'qtnd_g4_worker'; SET lock_timeout = '7s'");
            $req = \Illuminate\Http\Request::create($uri, $method, [], $cookies, [], [
                'HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => 'http://localhost:5173',
            ], json_encode($body, JSON_THROW_ON_ERROR));
            $kernel = app(\Illuminate\Contracts\Http\Kernel::class);
            $response = $kernel->handle($req);
            $kernel->terminate($req, $response);
            echo json_encode([$response->getStatusCode(), json_decode($response->getContent(), true)], JSON_THROW_ON_ERROR);
            PHP;
        $process = proc_open([PHP_BINARY, '-r', $code], [['pipe','r'], ['pipe','w'], ['pipe','w']], $pipes, dirname(__DIR__, 2));
        self::assertIsResource($process);
        fwrite($pipes[0], json_encode([$method, '/api/cms/lessons/' . $this->lesson . '/revisions/' . $path, $body, $user['cookies']], JSON_THROW_ON_ERROR));
        fclose($pipes[0]);
        return [$process, $pipes];
    }

    private function waitForWorkerLock(): void
    {
        $cfg = config('database.connections.pgsql');
        $observer = new PDO('pgsql:host=' . $cfg['host'] . ';port=' . $cfg['port'] . ';dbname=' . $cfg['database'], $cfg['username'], $cfg['password']);
        $deadline = hrtime(true) + 5_000_000_000;
        do {
            if ($observer->query("SELECT count(*) FROM pg_stat_activity WHERE application_name='qtnd_g4_worker' AND wait_event_type='Lock' AND wait_event='advisory'")->fetchColumn()) return;
            usleep(20_000);
        } while (hrtime(true) < $deadline);
        self::fail('Second Laravel request did not reach its PostgreSQL advisory lock');
    }

    private function collect(array $worker): array
    {
        [$process, $pipes] = $worker;
        $out = stream_get_contents($pipes[1]);
        $err = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        self::assertSame(0, proc_close($process), $err);
        return json_decode($out, true, flags: JSON_THROW_ON_ERROR);
    }

    public function testParallelEditorsCannotOverwriteWinningSave(): void
    {
        $draft = $this->open();
        $doc = $draft['document'];
        $doc['content'] = 'Nội dung thắng';
        $edit = $this->cas($draft) + ['document' => $doc, 'keyPoints' => [], 'assetLinks' => []];
        $db = DB::connection('pgsql');
        $db->beginTransaction();
        try {
            UnitOfWork::acquireAdvisoryLock($this->pdo, 20261208, UnitOfWork::hashStringToInt($this->lesson));
            $stale = $edit;
            $stale['document']['content'] = 'Ghi đè thất bại';
            $worker = $this->worker('PUT', 'draft', $stale, $this->other);
            $this->waitForWorkerLock();
            $this->ok($this->revision('PUT', 'draft', $edit));
            $db->commit();
        } finally {
            if ($db->transactionLevel()) $db->rollBack();
        }
        [$status, $body] = $this->collect($worker);
        self::assertSame(409, $status, json_encode($body));
        self::assertSame('LESSON_REVISION_CONFLICT', $body['code']);
        self::assertSame('Nội dung thắng', $this->ok($this->revision('GET', 'draft'))['draft']['document']['content']);
    }

    public function testIsolationInvalidSaveTwoEditorsAndRbac(): void
    {
        $before = $this->studentDetail();
        $draft = $this->open();
        self::assertSame('Nội dung cũ', $draft['document']['content']);
        self::assertSame($this->teacher['accountId'], $draft['createdBy']);
        self::assertSame(409, $this->revision('POST', 'draft', ['expectedVersion' => 1], $this->other)['status']);
        $otherCopy = $this->ok($this->revision('GET', 'draft', user: $this->other))['draft'];
        self::assertSame($draft, $otherCopy);
        $bad = $this->revision('PUT', 'draft', $this->cas($draft) + ['document' => ['title' => '']], $this->teacher);
        self::assertSame(400, $bad['status'], $bad['rawBody']);
        self::assertSame($draft, $this->ok($this->revision('GET', 'draft'))['draft']);
        $doc = $draft['document'];
        $doc['content'] = 'Chỉ trong nháp';
        $edit = ['document' => $doc, 'keyPoints' => [], 'assetLinks' => []];
        $saved = $this->ok($this->revision('PUT', 'draft', $this->cas($draft) + $edit))['draft'];
        self::assertSame(2, $saved['version']);
        self::assertSame($saved, $this->ok($this->revision('GET', 'draft'))['draft']);
        $lost = $this->revision('PUT', 'draft', $this->cas($otherCopy) + $edit, $this->other);
        self::assertSame(409, $lost['status'], $lost['rawBody']);
        self::assertSame('LESSON_REVISION_CONFLICT', $lost['body']['code']);
        self::assertSame($before, $this->studentDetail());
        foreach ([['GET','draft'], ['POST','draft'], ['PUT','draft'], ['DELETE','draft'], ['GET','history'],
            ['GET','history/' . $draft['id']], ['POST','restore'], ['POST','publish']] as [$method,$path]) {
            self::assertSame(401, $this->revision($method, $path, user: ['cookies' => []])['status']);
            self::assertSame(403, $this->revision($method, $path, user: $this->student)['status']);
        }
        $this->ok($this->revision('DELETE', 'draft', $this->cas($saved)));
        self::assertNull($this->ok($this->revision('GET', 'draft'))['draft']);
        self::assertSame($before, $this->studentDetail());
    }

    public function testAtomicPublishHistoryRestoreUnlinkAndAssetRemoval(): void
    {
        $asset = $this->asset();
        $missing = $this->asset();
        $old = $this->studentDetail();
        $draft = $this->open();
        $doc = $draft['document'];
        $doc['content'] = 'Nội dung mới';
        $links = [['id' => $asset, 'vai_tro' => 'video'], ['id' => $missing, 'vai_tro' => 'video']];
        $edit = ['document' => $doc, 'assetLinks' => $links,
            'keyPoints' => [['id' => 'point-1', 'title' => 'Điểm mới', 'content' => 'Định nghĩa', 'category' => 'khai_niem', 'formulas' => ['x^2']]]];
        $draft = $this->ok($this->revision('PUT', 'draft', $this->cas($draft) + $edit))['draft'];
        self::assertSame($old, $this->studentDetail());
        $file = '/api/lessons/' . $this->lesson . '/assets/' . $asset . '/file';
        self::assertSame(404, $this->request('GET', $file, cookies: $this->student['cookies'])['status']);
        $deleteBlocked = $this->request('DELETE', '/api/cms/assets/' . $missing, cookies: $this->teacher['cookies']);
        self::assertSame(409, $deleteBlocked['status'], $deleteBlocked['rawBody']);
        self::assertSame('ASSET_IN_USE', $deleteBlocked['body']['code'] ?? null);
        // Simulate out-of-band deactivation to verify publish-time defense-in-depth guard as well.
        $this->sql("UPDATE cms_assets SET trang_thai = 'archived' WHERE id = ?", [$missing]);
        $invalid = $this->revision('POST', 'publish', $this->cas($draft));
        self::assertSame(409, $invalid['status'], $invalid['rawBody']);
        self::assertSame('REVISION_ASSET_CHANGED', $invalid['body']['code']);
        $edit['assetLinks'] = [$links[0]];
        $draft = $this->ok($this->revision('PUT', 'draft', $this->cas($draft) + $edit))['draft'];
        // Runtime DB role cannot add triggers; the fixture script installs this test-only switch.
        $doc['title'] = 'G4 TEST: fail after projection';
        $edit['document'] = $doc;
        $fail = $this->ok($this->revision('PUT', 'draft', $this->cas($draft) + $edit))['draft'];
        $auditBefore = $this->sql('SELECT count(*) FROM audit_logs WHERE actor_id=?', [$this->teacher['accountId']]);
        $failed = $this->revision('POST', 'publish', $this->cas($fail));
        self::assertSame(500, $failed['status'], $failed['rawBody']);
        self::assertSame($old, $this->studentDetail());
        self::assertSame($fail, $this->ok($this->revision('GET', 'draft'))['draft']);
        self::assertSame([], $this->ok($this->revision('GET', 'history'))['items']);
        self::assertSame(0, $this->sql('SELECT count(*) FROM cms_documents WHERE content_id=?', [$this->lesson]));
        self::assertSame($auditBefore, $this->sql('SELECT count(*) FROM audit_logs WHERE actor_id=?', [$this->teacher['accountId']]));
        $edit['document']['title'] = 'Bản mới';
        $saved = $this->ok($this->revision('PUT', 'draft', $this->cas($fail) + $edit))['draft'];
        // Pause publish after writing the projection but before committing.
        $this->pdo->query('SELECT pg_advisory_lock(20261215, 401)')->closeCursor();
        try {
            $worker = $this->worker('POST', 'publish', $this->cas($saved), $this->teacher);
            $this->waitForWorkerLock();
            self::assertSame($old, $this->studentDetail());
        } finally {
            $this->pdo->query('SELECT pg_advisory_unlock(20261215, 401)')->closeCursor();
        }
        self::assertSame([200, ['draft' => null, 'publishedVersion' => 2]], $this->collect($worker));
        $new = $this->studentDetail();
        self::assertSame('Bản mới', $new['tieu_de']);
        self::assertSame('Nội dung mới', $new['noi_dung']);
        self::assertSame('https://www.youtube-nocookie.com/embed/mnopqrstuvw', $new['video_url']);
        self::assertSame(['x^2'], $new['key_formulas']);
        self::assertSame('Điểm mới', $new['published_key_points'][0]['title']);
        self::assertSame($asset, $new['assets'][0]['id']);
        self::assertSame(409, $this->request('DELETE', '/api/cms/assets/' . $asset, cookies: $this->teacher['cookies'])['status']);
        $history = $this->ok($this->revision('GET', 'history'))['items'];
        $byVersion = array_column($history, 'id', 'published_version');
        $historic = $this->ok($this->revision('GET', 'history/' . $byVersion[1]))['revision'];
        self::assertSame('Nội dung cũ', $historic['document']['content']);
        self::assertSame($new, $this->studentDetail());
        $restored = $this->ok($this->revision('POST', 'restore', ['expectedVersion' => 2, 'revisionId' => $byVersion[1]]))['draft'];
        self::assertSame('Nội dung cũ', $restored['document']['content']);
        self::assertSame($new, $this->studentDetail());
        $this->ok($this->revision('POST', 'publish', $this->cas($restored)));
        $rolledForward = $this->studentDetail();
        self::assertSame(3, $rolledForward['phien_ban']);
        self::assertSame('Nội dung cũ', $rolledForward['noi_dung']);
        self::assertSame($old['video_url'], $rolledForward['video_url']);
        self::assertSame([], $rolledForward['published_key_points']);
        self::assertCount(1, $rolledForward['assets']);
        self::assertSame($this->initialVideoAsset, $rolledForward['assets'][0]['id']);
        self::assertSame(1, $this->sql('SELECT count(*) FROM cms_assets WHERE id=?', [$asset]));
        $this->ok($this->request('DELETE', '/api/cms/assets/' . $asset, cookies: $this->teacher['cookies']));
        self::assertSame(409, $this->revision('POST', 'restore', ['expectedVersion' => 3, 'revisionId' => $byVersion[2]])['status']);
        self::assertSame(2, $this->sql("SELECT count(*) FROM audit_logs WHERE actor_id=? AND action='CMS_REVISION_PUBLISH'", [$this->teacher['accountId']]));
    }
}
