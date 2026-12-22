<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV Dashboard (`GET /api/admin/sys/overview`).
 */
final class AdminQtvDashboardTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd']);
        $this->studentUser = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->studentUser['accountId']);
        parent::tearDown();
    }

    public function testOverviewAuthorizationMatrix(): void
    {
        $unauth = $this->request('GET', '/api/admin/sys/overview');
        $this->assertSame(401, $unauth['status']);

        $studentRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $studentRes['status']);

        $qtndRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndRes['status']);

        $qtvRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $qtvRes['status']);
    }

    public function testOverviewDateValidationAndCompatibility(): void
    {
        // Valid boundaries
        $res7 = $this->request('GET', '/api/admin/sys/overview', ['days' => '7'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $res7['status']);
        $this->assertSame(7, $res7['body']['range']['days']);
        $this->assertCount(7, $res7['body']['dailyActivity']);
        $this->assertCount(7, $res7['body']['dailyRevenue']);

        $res365 = $this->request('GET', '/api/admin/sys/overview', ['days' => '365'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $res365['status']);
        $this->assertSame(365, $res365['body']['range']['days']);

        // Default (no filter) keeps legacy keys & types
        $defaultRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $defaultRes['status']);
        foreach (['accounts', 'roles', 'loginAccountsToday', 'pendingDeletionRequests', 'learningAttempts', 'examAttempts', 'aiQuestions', 'metricsNote', 'range', 'revenue', 'conversion', 'dailyActivity', 'dailyRevenue'] as $key) {
            $this->assertArrayHasKey($key, $defaultRes['body']);
        }
        $this->assertIsInt($defaultRes['body']['loginAccountsToday']);
        $this->assertIsInt($defaultRes['body']['learningAttempts']);
        $this->assertIsString($defaultRes['body']['metricsNote']);

        // Invalid cases -> 400
        $invalidCases = [
            ['days' => '6'],
            ['days' => '366'],
            ['days' => 'abc'],
            ['start' => '2026-02-30', 'end' => '2026-03-01'],
            ['start' => '2026-05-10', 'end' => '2026-05-01'],
            ['end' => '2026-05-10'],
            ['start' => '2025-01-01', 'end' => '2026-01-02'],
        ];
        foreach ($invalidCases as $query) {
            $bad = $this->request('GET', '/api/admin/sys/overview', $query, null, [], $this->qtvUser['cookies']);
            $this->assertSame(400, $bad['status'], 'Expected 400 for query: ' . json_encode($query));
        }
    }

    public function testRevenueActivityConversionTimezoneAndIsolation(): void
    {
        $conn = DB::connection('pgsql');
        $pdo = $conn->getPdo();
        $initialTxLevel = $conn->transactionLevel();
        $conn->beginTransaction();
        try {
            // Isolate to a fixed 7-day window in Vietnam timezone
            $start = '2026-11-01';
            $end = '2026-11-07';

            // Clear any pre-existing test noise inside rollback-only transaction for that future window
            $pdo->exec("DELETE FROM hoat_dong_hoc_tap WHERE created_at >= '2026-10-31T00:00:00Z'");
            $pdo->exec("DELETE FROM giao_dich WHERE created_at >= '2026-10-31T00:00:00Z' OR paid_at >= '2026-10-31T00:00:00Z'");

            // Ensure a plan exists
            $planStmt = $pdo->query('SELECT id, ma_goi, so_ngay FROM goi_pre LIMIT 1');
            $plan = $planStmt ? $planStmt->fetch(\PDO::FETCH_ASSOC) : null;
            if (!$plan) {
                $pdo->exec("INSERT INTO goi_pre(ma_goi, ten_goi, so_ngay, gia_vnd) VALUES ('VIP_DASH_TEST', 'VIP Test', 30, 199000)");
                $plan = $pdo->query("SELECT id, ma_goi, so_ngay FROM goi_pre WHERE ma_goi = 'VIP_DASH_TEST'")->fetch(\PDO::FETCH_ASSOC);
            }

            // 1. Paid real transaction at 2026-11-01T17:30:00Z == 2026-11-02 00:30:00+07 (must land on 2026-11-02 VN!)
            $insTx = $pdo->prepare(
                "INSERT INTO giao_dich(ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, la_demo, so_tien_vnd, trang_thai, created_at, paid_at)
                 VALUES (:code, :acc, :gid, :mgoi, 'VIP Test', :demo, :amt, :st, :cat, :pat)"
            );
            $insTx->execute([
                ':code' => 'GD_DASH_PAID_' . bin2hex(random_bytes(3)),
                ':acc' => $this->studentUser['accountId'],
                ':gid' => $plan['id'],
                ':mgoi' => $plan['ma_goi'],
                ':demo' => 'false',
                ':amt' => 199000,
                ':st' => 'paid',
                ':cat' => '2026-11-01T17:30:00Z',
                ':pat' => '2026-11-01T17:30:00Z',
            ]);

            // Excluded transactions: pending, failed, cancelled, refunded, demo
            foreach ([
                ['pending', false, 100000, null],
                ['failed', false, 100000, null],
                ['cancelled', false, 100000, null],
                ['refunded', false, 100000, '2026-11-02T05:00:00Z'],
                ['paid', true, 500000, '2026-11-02T05:00:00Z'],
            ] as [$st, $isDemo, $amt, $pat]) {
                $insTx->execute([
                    ':code' => 'GD_DASH_EXCL_' . bin2hex(random_bytes(3)),
                    ':acc' => $this->studentUser['accountId'],
                    ':gid' => $plan['id'],
                    ':mgoi' => $plan['ma_goi'],
                    ':demo' => $isDemo ? 'true' : 'false',
                    ':amt' => $amt,
                    ':st' => $st,
                    ':cat' => '2026-11-02T05:00:00Z',
                    ':pat' => $pat,
                ]);
            }

            // 2. Two activities by the same student on 2026-11-03 VN -> activeAccounts must be 1, totalEvents 2
            $insAct = $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap(ma_tai_khoan, loai_hoat_dong, created_at) VALUES (:acc, :loai, :cat)"
            );
            $insAct->execute([':acc' => $this->studentUser['accountId'], ':loai' => 'luyen_tap', ':cat' => '2026-11-03T02:00:00Z']);
            $insAct->execute([':acc' => $this->studentUser['accountId'], ':loai' => 'hoi_ai', ':cat' => '2026-11-03T04:00:00Z']);

            // 3. Duplicate PRE records (both dang_ky_pre and paid giao_dich) must count student only once
            $pdo->prepare(
                "INSERT INTO dang_ky_pre(ma_dang_ky, ma_tai_khoan, ma_goi, ngay_het_han, trang_thai)
                 VALUES (:dk, :acc, :mgoi, now() + interval '10 days', 'active')"
            )->execute([
                ':dk' => 'DK_DASH_' . bin2hex(random_bytes(3)),
                ':acc' => $this->studentUser['accountId'],
                ':mgoi' => $plan['ma_goi'],
            ]);

            $auditBefore = (int)$pdo->query('SELECT count(*) FROM audit_logs')->fetchColumn();

            $res = $this->request('GET', '/api/admin/sys/overview', [
                'start' => $start,
                'end' => $end,
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $res['status']);

            // Isolation: GET dashboard must not write audit_logs
            $auditAfter = (int)$pdo->query('SELECT count(*) FROM audit_logs')->fetchColumn();
            $this->assertSame($auditBefore, $auditAfter);

            // Revenue assertions
            $this->assertSame(199000, $res['body']['revenue']['paidVnd']);
            $this->assertSame(1, $res['body']['revenue']['paidTransactions']);
            $this->assertSame(100000, $res['body']['revenue']['pendingVnd']);
            $this->assertSame(1, $res['body']['revenue']['pendingTransactions']);

            // Daily revenue timezone & zero-fill assertions
            $byRevDate = array_column($res['body']['dailyRevenue'], null, 'date');
            $this->assertSame(0, $byRevDate['2026-11-01']['revenueVnd']);
            $this->assertSame(199000, $byRevDate['2026-11-02']['revenueVnd']);
            $this->assertSame(1, $byRevDate['2026-11-02']['transactions']);
            $this->assertSame(0, $byRevDate['2026-11-07']['revenueVnd']);

            // Daily activity deduplication & zero-fill assertions
            $byActDate = array_column($res['body']['dailyActivity'], null, 'date');
            $this->assertSame(0, $byActDate['2026-11-01']['activeAccounts']);
            $this->assertSame(1, $byActDate['2026-11-03']['activeAccounts']);
            $this->assertSame(2, $byActDate['2026-11-03']['totalEvents']);
            $this->assertSame(1, $byActDate['2026-11-03']['learning']);
            $this->assertSame(1, $byActDate['2026-11-03']['ai']);

            // Conversion sanity
            $this->assertGreaterThanOrEqual(1, $res['body']['conversion']['active_pre']);
            $this->assertLessThanOrEqual($res['body']['conversion']['total_students'], $res['body']['conversion']['active_pre']);
        } finally {
            while ($conn->transactionLevel() > $initialTxLevel) {
                $conn->rollBack();
            }
        }
    }

    public function testVietnamTimezoneMidnightBoundaries(): void
    {
        $conn = DB::connection('pgsql');
        $pdo = $conn->getPdo();
        $initialTxLevel = $conn->transactionLevel();
        $conn->beginTransaction();
        try {
            $pdo->exec("DELETE FROM hoat_dong_hoc_tap WHERE created_at >= '2026-11-03T17:00:00Z' AND created_at < '2026-11-05T17:00:00Z'");
            $pdo->exec("DELETE FROM giao_dich WHERE (created_at >= '2026-11-03T17:00:00Z' AND created_at < '2026-11-05T17:00:00Z') OR (paid_at >= '2026-11-03T17:00:00Z' AND paid_at < '2026-11-05T17:00:00Z')");

            $planStmt = $pdo->query('SELECT id, ma_goi FROM goi_pre LIMIT 1');
            $plan = $planStmt ? $planStmt->fetch(\PDO::FETCH_ASSOC) : null;
            if (!$plan) {
                $pdo->exec("INSERT INTO goi_pre(ma_goi, ten_goi, so_ngay, gia_vnd) VALUES ('VIP_TZ_TEST', 'VIP TZ Test', 30, 50000)");
                $plan = $pdo->query("SELECT id, ma_goi FROM goi_pre WHERE ma_goi = 'VIP_TZ_TEST'")->fetch(\PDO::FETCH_ASSOC);
            }

            // 16:59:59Z = 23:59:59+07 (2026-11-04 VN) | 17:00:00Z = 00:00:00+07 (2026-11-05 VN)
            $insAct = $pdo->prepare("INSERT INTO hoat_dong_hoc_tap(ma_tai_khoan, loai_hoat_dong, created_at) VALUES (:acc, :loai, :cat)");
            $insAct->execute([':acc' => $this->studentUser['accountId'], ':loai' => 'luyen_tap', ':cat' => '2026-11-04T16:59:59Z']);
            $insAct->execute([':acc' => $this->studentUser['accountId'], ':loai' => 'luyen_tap', ':cat' => '2026-11-04T17:00:00Z']);

            $insTx = $pdo->prepare(
                "INSERT INTO giao_dich(ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, la_demo, so_tien_vnd, trang_thai, created_at, paid_at)
                 VALUES (:code, :acc, :gid, :mgoi, 'VIP TZ Test', 'false', :amt, 'paid', :cat, :pat)"
            );
            $insTx->execute([
                ':code' => 'GD_TZ_DAY1_' . bin2hex(random_bytes(3)),
                ':acc' => $this->studentUser['accountId'],
                ':gid' => $plan['id'],
                ':mgoi' => $plan['ma_goi'],
                ':amt' => 50000,
                ':cat' => '2026-11-04T16:59:59Z',
                ':pat' => '2026-11-04T16:59:59Z',
            ]);
            $insTx->execute([
                ':code' => 'GD_TZ_DAY2_' . bin2hex(random_bytes(3)),
                ':acc' => $this->studentUser['accountId'],
                ':gid' => $plan['id'],
                ':mgoi' => $plan['ma_goi'],
                ':amt' => 75000,
                ':cat' => '2026-11-04T17:00:00Z',
                ':pat' => '2026-11-04T17:00:00Z',
            ]);

            $res = $this->request('GET', '/api/admin/sys/overview', [
                'start' => '2026-11-04',
                'end' => '2026-11-05',
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $res['status']);

            $byAct = array_column($res['body']['dailyActivity'], null, 'date');
            $this->assertSame(1, $byAct['2026-11-04']['activeAccounts']);
            $this->assertSame(1, $byAct['2026-11-04']['totalEvents']);
            $this->assertSame(1, $byAct['2026-11-05']['activeAccounts']);
            $this->assertSame(1, $byAct['2026-11-05']['totalEvents']);

            $byRev = array_column($res['body']['dailyRevenue'], null, 'date');
            $this->assertSame(50000, $byRev['2026-11-04']['revenueVnd']);
            $this->assertSame(1, $byRev['2026-11-04']['transactions']);
            $this->assertSame(75000, $byRev['2026-11-05']['revenueVnd']);
            $this->assertSame(1, $byRev['2026-11-05']['transactions']);
        } finally {
            while ($conn->transactionLevel() > $initialTxLevel) {
                $conn->rollBack();
            }
        }
    }

    public function testOverviewSimultaneousDaysAndStartEndPrecedence(): void
    {
        // 1. Valid days + valid start/end -> start/end takes precedence
        $res = $this->request('GET', '/api/admin/sys/overview', [
            'days' => '7',
            'start' => '2026-11-01',
            'end' => '2026-11-10',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $res['status']);
        $this->assertSame('2026-11-01', $res['body']['range']['start']);
        $this->assertSame('2026-11-10', $res['body']['range']['end']);
        $this->assertSame(10, $res['body']['range']['days']);

        // 2. Invalid days + valid start/end -> must still reject (400)
        foreach (['6', '366'] as $badDays) {
            $bad = $this->request('GET', '/api/admin/sys/overview', [
                'days' => $badDays,
                'start' => '2026-11-01',
                'end' => '2026-11-10',
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(400, $bad['status']);
        }

        // 3. Valid days + start > end -> 400
        $badOrder = $this->request('GET', '/api/admin/sys/overview', [
            'days' => '7',
            'start' => '2026-11-10',
            'end' => '2026-11-01',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badOrder['status']);

        // 4. Valid days + span > 365 days -> 400
        $badSpan = $this->request('GET', '/api/admin/sys/overview', [
            'days' => '7',
            'start' => '2025-01-01',
            'end' => '2026-01-02',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badSpan['status']);

        // 5. Only start provided without end -> end defaults to today in Asia/Ho_Chi_Minh
        $tz = new \DateTimeZone('Asia/Ho_Chi_Minh');
        $todayVn = (new \DateTimeImmutable('now', $tz))->format('Y-m-d');
        $startVn = (new \DateTimeImmutable($todayVn, $tz))->modify('-2 days')->format('Y-m-d');
        $onlyStart = $this->request('GET', '/api/admin/sys/overview', [
            'start' => $startVn,
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $onlyStart['status']);
        $this->assertSame($startVn, $onlyStart['body']['range']['start']);
        $this->assertSame($todayVn, $onlyStart['body']['range']['end']);
        $this->assertSame(3, $onlyStart['body']['range']['days']);
    }
}
