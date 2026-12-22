<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV Audit Log (`/api/admin/sys/audit`, `/api/admin/sys/audit.csv`).
 */
final class AdminQtvAuditLogTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;

    /** @var array<int, string> */
    private array $createdLogIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Audit Tester']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Audit Tester']);
        $this->studentUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Audit Tester']);
    }

    protected function tearDown(): void
    {
        foreach ($this->createdLogIds as $id) {
            DB::connection('pgsql')->delete('DELETE FROM audit_logs WHERE id = ?::bigint', [$id]);
        }
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testAuditAuthorizationAndReadOnlyBehavior(): void
    {
        $unauth = $this->request('GET', '/api/admin/sys/audit');
        $this->assertSame(401, $unauth['status']);

        $studentRes = $this->request('GET', '/api/admin/sys/audit', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $studentRes['status']);

        $qtndRes = $this->request('GET', '/api/admin/sys/audit', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndRes['status']);

        $qtndCsv = $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndCsv['status']);

        $beforeCount = (int)DB::connection('pgsql')->selectOne('SELECT COUNT(*) AS cnt FROM audit_logs')->cnt;

        $qtvRes = $this->request('GET', '/api/admin/sys/audit', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $qtvRes['status']);
        $this->assertArrayHasKey('items', $qtvRes['body']);
        $this->assertArrayHasKey('total', $qtvRes['body']);
        $this->assertArrayHasKey('page', $qtvRes['body']);
        $this->assertArrayHasKey('limit', $qtvRes['body']);

        $afterCount = (int)DB::connection('pgsql')->selectOne('SELECT COUNT(*) AS cnt FROM audit_logs')->cnt;
        $this->assertSame($beforeCount, $afterCount, 'GET audit log must not write new audit entries');
    }

    public function testAuditFiltersAndCsvFormulaEscape(): void
    {
        $row = DB::connection('pgsql')->selectOne(
            "INSERT INTO audit_logs (actor_id, action, target_id, details, created_at)
             VALUES (?::uuid, 'TEST_AUDIT_ACTION', '=CMD|calc', ?::jsonb, '2026-06-15T10:00:00Z')
             RETURNING id",
            [
                $this->qtvUser['accountId'],
                json_encode(['result' => 'denied', 'note' => 'formula=test']),
            ]
        );
        $this->createdLogIds[] = (string)$row->id;

        // Invalid date range -> 400
        $badDate = $this->request('GET', '/api/admin/sys/audit', [
            'start' => '2026-06-20',
            'end' => '2026-06-10',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badDate['status']);

        // Filter by actor UUID, action, target, result, date range
        $filtered = $this->request('GET', '/api/admin/sys/audit', [
            'actor' => $this->qtvUser['accountId'],
            'action' => 'TEST_AUDIT_ACTION',
            'target' => '=CMD',
            'result' => 'denied',
            'start' => '2026-06-14',
            'end' => '2026-06-16',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $filtered['status']);
        $this->assertGreaterThanOrEqual(1, $filtered['body']['total']);
        $this->assertSame('TEST_AUDIT_ACTION', $filtered['body']['items'][0]['action']);

        // CSV export contains UTF-8 BOM and escapes leading '=' formula
        $csvRes = $this->request('GET', '/api/admin/sys/audit.csv', [
            'actor' => $this->qtvUser['accountId'],
            'action' => 'TEST_AUDIT_ACTION',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $csvRes['status']);
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csvRes['rawBody']);
        $this->assertStringContainsString("'=CMD|calc", $csvRes['rawBody']);
    }
}
