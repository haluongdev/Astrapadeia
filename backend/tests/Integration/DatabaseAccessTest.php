<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Database\DatabaseManager;
use PDO;
use PDOException;
use RuntimeException;
use Scholyx\Modules\Course\Repositories\CourseRepository;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Tests\TestCaseHelper;

final class DatabaseAccessTest extends TestCaseHelper
{
    protected function setUp(): void
    {
        parent::setUp();
        $config = config('database.connections.pgsql');
        if (!is_string($config['database'] ?? null)
            || !preg_match('/\Ascholyx_(?:option1|test)_[a-z0-9_]+\z/', $config['database'])
            || ($config['host'] ?? null) !== '/var/run/postgresql'
            || !empty($config['url']) || isset($config['read']) || isset($config['write'])) {
            throw new RuntimeException('G6 requires an isolated PostgreSQL fixture over the local Unix socket');
        }
        $this->assertSame($config['database'] . '|local', DatabaseConnection::getInstance()
            ->query("SELECT current_database() || '|' || CASE WHEN inet_server_addr() IS NULL THEN 'local' ELSE 'tcp' END")->fetchColumn());
        config(['database.connections.g6_observer' => $config]);
    }

    public function testNamedConnectionIdentityLifecycleAndHealthFailure(): void
    {
        $db = app(DatabaseManager::class);
        $config = config('database.connections.pgsql');
        $original = $db->connection('pgsql');
        $pdo = $original->getPdo();
        self::assertSame('pgsql', $pdo->getAttribute(PDO::ATTR_DRIVER_NAME));
        self::assertSame($pdo, DatabaseConnection::getInstance());
        self::assertSame($pdo, app(PDO::class));
        self::assertTrue(DatabaseConnection::checkHealth()['connected']);

        try {
            $db->purge('pgsql');
            config(['database.connections.pgsql' => array_replace($config, ['host' => '/nonexistent-g6-postgres-socket'])]);
            $health = DatabaseConnection::checkHealth();
            self::assertSame(['connected', 'latencyMs', 'error'], array_keys($health));
            self::assertFalse($health['connected']);
            self::assertIsInt($health['latencyMs']);
            self::assertSame('Database connection failed', $health['error']);
        } finally {
            $db->purge('pgsql');
            config(['database.connections.pgsql' => $config]);
        }
        $replacement = $db->connection('pgsql');
        self::assertNotSame($original, $replacement);
        self::assertNotSame($pdo, $replacement->getPdo());
        self::assertSame($replacement->getPdo(), app(PDO::class));
        self::assertSame($replacement->getPdo(), DatabaseConnection::getInstance());
        self::assertTrue(DatabaseConnection::checkHealth()['connected']);
    }

    public function testQuestionAndCourseReadsMatchLegacyPdoResultsAndApiTypes(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new QuestionRepository($pdo);
        $rows = $repo->listPublished(['limit' => 3]);
        self::assertNotEmpty($rows, 'The V2 fixture must contain published questions');
        $first = $rows[0];
        $filters = ['topicId' => $first['ma_chu_de'], 'subjectId' => $first['ma_mon'],
            'format' => $first['dinh_dang_cau'], 'level' => $first['muc_do'], 'limit' => 2];
        foreach ([['limit' => 3], $filters, ['topicId' => "G6'no-match", 'limit' => 1]] as $query) {
            $response = $this->request('GET', '/api/questions', $query + ['includeAnswers' => 'true']);
            self::assertSame(200, $response['status']);
            self::assertSame(json_encode(['items' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'],
                $repo->listPublished($query))], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION), $response['rawBody']);
        }
        $courses = new CourseRepository($pdo);
        $response = $this->request('GET', '/api/courses/catalog', ['grade' => 12]);
        self::assertSame(200, $response['status']);
        self::assertSame(json_encode(['courses' => $courses->listCourses(12), 'subjects' => $courses->listSubjects(),
            'topics' => $courses->listTopics(null, 12), 'enrollments' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION), $response['rawBody']);
    }

    public function testEnrollmentAndAuditShareCommitAndRollbackAcrossSessions(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $course = (new CourseRepository($pdo))->listCourses()[0]['ma_khoa'];
        $fixture = $this->createAuthenticatedUser();
        $id = $fixture['accountId'];
        $call = fn () => $this->request('POST', '/api/courses/enroll', body: ['courseId' => $course], cookies: $fixture['cookies']);
        $counts = static function (PDO $session) use ($id): array {
            $stmt = $session->prepare("SELECT (SELECT count(*) FROM dang_ky_khoa_hoc WHERE ma_tai_khoan = :enrollment),
                (SELECT count(*) FROM audit_logs WHERE actor_id = :actor AND action = 'COURSE_ENROLLED')");
            $stmt->execute(['enrollment' => $id, 'actor' => $id]);
            return $stmt->fetch(PDO::FETCH_NUM);
        };
        $db = app(DatabaseManager::class);
        try {
            $other = $db->connection('g6_observer')->getPdo();
            self::assertNotSame($pdo->query('SELECT pg_backend_pid()')->fetchColumn(), $other->query('SELECT pg_backend_pid()')->fetchColumn());
            try {
                UnitOfWork::withTransaction(function () use ($call, $pdo, $other, $counts): void {
                    self::assertSame(201, $call()['status']);
                    self::assertSame([1, 1], $counts($pdo));
                    self::assertSame([0, 0], $counts($other));
                    self::assertSame(1, app(DatabaseManager::class)->connection('pgsql')->transactionLevel());
                    throw new RuntimeException('G6 rollback');
                });
                self::fail('Expected rollback');
            } catch (RuntimeException $e) {
                self::assertSame('G6 rollback', $e->getMessage());
            }
            self::assertSame([0, 0], $counts($other));
            $created = $call();
            self::assertSame(201, $created['status']);
            self::assertTrue($created['body']['ok']);
            self::assertNull($created['body']['enrollment']['ngay_het_han']);
            self::assertSame([1, 1], $counts($other));
            $duplicate = $call();
            self::assertSame(201, $duplicate['status']);
            self::assertSame($created['body'], $duplicate['body']);
            self::assertSame([1, 2], $counts($other));
            $listing = $this->request('GET', '/api/courses/enrollments/me', cookies: $fixture['cookies']);
            self::assertSame(200, $listing['status']);
            self::assertSame([$created['body']['enrollment']], $listing['body']['items']);
            self::assertSame(0, $db->connection('pgsql')->transactionLevel());
        } finally {
            $db->purge('g6_observer');
            $this->cleanupTestAccount($id);
        }
    }

    public function testPostgresBindingsAndRollbackToSavepointWithData(): void
    {
        $fixture = $this->createAuthenticatedUser();
        $id = $fixture['accountId'];
        try {
            UnitOfWork::withTransaction(function (PDO $pdo) use ($id): void {
                $update = $pdo->prepare('UPDATE accounts SET full_name = :name WHERE id = :id RETURNING full_name');
                $update->execute(['name' => 'G6 outer', 'id' => $id]);
                self::assertSame('G6 outer', $update->fetchColumn());
                try {
                    UnitOfWork::withTransaction(function (PDO $inner) use ($id, $pdo, $update): void {
                        self::assertSame($pdo, $inner);
                        $update->execute(['name' => 'G6 inner', 'id' => $id]);
                        self::assertSame('G6 inner', $update->fetchColumn());
                        $duplicate = $inner->prepare("INSERT INTO account_roles(account_id, role_id) VALUES (:id, 'student')");
                        $duplicate->execute(['id' => $id]);
                    });
                    self::fail('Expected unique constraint violation');
                } catch (PDOException $e) {
                    self::assertTrue(DatabaseConnection::isUniqueViolation($e));
                }
                $select = $pdo->prepare('WITH actor AS (SELECT full_name, id FROM accounts WHERE id = :id)
                    SELECT actor.full_name, p.target_scores, p.selected_subjects, p.account_id
                    FROM actor JOIN student_profiles p ON p.account_id = actor.id');
                $select->execute(['id' => $id]);
                $row = $select->fetch(PDO::FETCH_ASSOC);
                self::assertSame('G6 outer', $row['full_name']);
                self::assertSame($id, $row['account_id']);
                self::assertSame(8.25, DatabaseConnection::decodeJson($row['target_scores'])['vat_ly']);
                self::assertContains('toan', DatabaseConnection::parsePgTextArray($row['selected_subjects']));
                $upsert = $pdo->prepare("INSERT INTO account_roles(account_id, role_id) VALUES (:id, 'student') ON CONFLICT DO NOTHING");
                $upsert->execute(['id' => $id]);
                self::assertSame(0, $upsert->rowCount());
            });
        } finally {
            $this->cleanupTestAccount($id);
        }
    }

    public function testTransactionAdvisoryLockContentionTimeoutAndRelease(): void
    {
        $db = app(DatabaseManager::class);
        $key = [20261205, random_int(1, 2147483647)];
        try {
            $otherConnection = $db->connection('g6_observer');
            $other = $otherConnection->getPdo();
            $probe = static function () use ($other, $key): bool {
                $stmt = $other->prepare('SELECT pg_try_advisory_xact_lock(?, ?)');
                $stmt->execute($key);
                return $stmt->fetchColumn();
            };
            foreach ([false, true] as $rollback) {
                try {
                    UnitOfWork::withTransaction(function (PDO $owner) use ($other, $otherConnection, $key, $probe, $rollback): void {
                        self::assertNotSame($owner->query('SELECT pg_backend_pid()')->fetchColumn(), $other->query('SELECT pg_backend_pid()')->fetchColumn());
                        self::assertFalse($probe());
                        try {
                            $otherConnection->transaction(static function () use ($other, $key): void {
                                $other->exec("SET LOCAL lock_timeout = '100ms'");
                                UnitOfWork::acquireAdvisoryLock($other, ...$key);
                            });
                            self::fail('Expected lock timeout');
                        } catch (PDOException $e) {
                            self::assertSame('55P03', $e->errorInfo[0]);
                        }
                        self::assertFalse($other->inTransaction());
                        if ($rollback) {
                            throw new RuntimeException('G6 lock rollback');
                        }
                    }, $key);
                    self::assertFalse($rollback);
                } catch (RuntimeException $e) {
                    self::assertTrue($rollback);
                    self::assertSame('G6 lock rollback', $e->getMessage());
                }
                self::assertTrue($probe());
            }
        } finally {
            $db->purge('g6_observer');
        }
    }

    protected function tearDown(): void
    {
        config(['database.connections.g6_observer' => null]);
        parent::tearDown();
    }

}
