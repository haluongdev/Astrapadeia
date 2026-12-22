<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV VIP/PRE Management, Transactions, and Revenue Reports (`/api/admin/management/vip/*`).
 */
final class AdminQtvVipAndRevenueTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;

    /** @var array<int, string> */
    private array $createdPlanIds = [];

    /** @var array<int, string> */
    private array $createdTxIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV VIP Tester']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND VIP Tester']);
        $this->studentUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student VIP Tester']);
    }

    protected function tearDown(): void
    {
        foreach ($this->createdTxIds as $txId) {
            DB::connection('pgsql')->delete('DELETE FROM giao_dich WHERE id = ?::uuid', [$txId]);
        }
        foreach ($this->createdPlanIds as $planId) {
            DB::connection('pgsql')->delete('DELETE FROM goi_pre WHERE id = ?::uuid', [$planId]);
        }
        DB::connection('pgsql')->delete(
            "DELETE FROM audit_logs WHERE actor_id = ?::uuid AND action IN ('VIP_PLAN_CREATE', 'VIP_PLAN_UPDATE', 'PRE_PLAN_BENEFITS_UPDATE', 'VIP_TRANSACTION_RECONCILE_CHECK')",
            [$this->qtvUser['accountId']]
        );
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testVipAuthorizationPlansHistoryAndSubscriptions(): void
    {
        $unauth = $this->request('GET', '/api/admin/management/vip/plans');
        $this->assertSame(401, $unauth['status']);

        $qtndPlans = $this->request('GET', '/api/admin/management/vip/plans', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndPlans['status']);

        $studentSubs = $this->request('GET', '/api/admin/management/vip/subscriptions', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $studentSubs['status']);

        // Create plan
        $code = 'TEST_PRE_' . substr(str_replace('-', '', $this->qtvUser['accountId']), 0, 8);
        $createRes = $this->request('POST', '/api/admin/management/vip/plans', [], [
            'code' => $code,
            'name' => 'Gói Test QTV',
            'planType' => 'pre',
            'priceVnd' => 199000,
            'durationDays' => 30,
            'active' => true,
            'sortOrder' => 99,
            'benefits' => ['ai_unlimited' => true, 'mock_exams' => 10],
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(201, $createRes['status']);
        $this->assertArrayHasKey('id', $createRes['body']);
        $this->assertArrayHasKey('plan', $createRes['body']);
        $planId = (string)$createRes['body']['id'];
        $this->assertSame($planId, (string)$createRes['body']['plan']['id']);
        $this->createdPlanIds[] = $planId;

        // Plan history returns creation audit log
        $historyRes = $this->request('GET', "/api/admin/management/vip/plans/{$planId}/history", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $historyRes['status']);
        $this->assertNotEmpty($historyRes['body']['items']);

        // Subscriptions endpoint validates status & paginates
        $badSubStatus = $this->request('GET', '/api/admin/management/vip/subscriptions', ['status' => 'unknown'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badSubStatus['status']);

        $subsRes = $this->request('GET', '/api/admin/management/vip/subscriptions', ['page' => '1', 'limit' => '10'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $subsRes['status']);
        $this->assertArrayHasKey('items', $subsRes['body']);
        $this->assertArrayHasKey('total', $subsRes['body']);
    }

    public function testTransactionsDetailReconciliationAndRevenueSummary(): void
    {
        // Capture baseline revenue summary before inserting test transactions
        $baselineRes = $this->request('GET', '/api/admin/management/vip/reports', ['days' => '90'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $baselineRes['status']);
        $baselinePaidVnd = (int)$baselineRes['body']['summary']['paid_vnd'];
        $baselinePaidCount = (int)$baselineRes['body']['summary']['paid_count'];

        // Insert a non-demo paid transaction and a demo paid transaction
        $planRow = DB::connection('pgsql')->selectOne('SELECT id FROM goi_pre LIMIT 1');
        $this->assertNotNull($planRow);
        $planId = (string)$planRow->id;

        $suffix = substr(str_replace('-', '', $this->studentUser['accountId']), 0, 8);
        $paidTx = DB::connection('pgsql')->selectOne(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (?, ?::uuid, ?::uuid, 250000, 'paid', 'false', NOW() - interval '1 day', NOW() - interval '1 day')
             RETURNING id",
            ['TEST_PAID_' . $suffix, $this->studentUser['accountId'], $planId]
        );
        $this->createdTxIds[] = (string)$paidTx->id;

        $demoTx = DB::connection('pgsql')->selectOne(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (?, ?::uuid, ?::uuid, 999000, 'paid', 'true', NOW() - interval '1 day', NOW() - interval '1 day')
             RETURNING id",
            ['TEST_DEMO_' . $suffix, $this->studentUser['accountId'], $planId]
        );
        $this->createdTxIds[] = (string)$demoTx->id;

        // Transaction detail: 200 / 400 / 404
        $detailOk = $this->request('GET', "/api/admin/management/vip/transactions/{$paidTx->id}", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $detailOk['status']);
        $this->assertSame((string)$paidTx->id, $detailOk['body']['item']['id']);

        $detailBadUuid = $this->request('GET', '/api/admin/management/vip/transactions/not-a-uuid', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $detailBadUuid['status']);

        $detailNotFound = $this->request('GET', '/api/admin/management/vip/transactions/00000000-0000-4000-8000-000000000000', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(404, $detailNotFound['status']);

        // GET /reconciliation does NOT write audit log; POST /transactions/reconcile DOES
        $beforeReconcile = (int)DB::connection('pgsql')->selectOne(
            "SELECT COUNT(*) AS cnt FROM audit_logs WHERE actor_id = ?::uuid AND action = 'VIP_TRANSACTION_RECONCILE_CHECK'",
            [$this->qtvUser['accountId']]
        )->cnt;

        $getReconcile = $this->request('GET', '/api/admin/management/vip/reconciliation', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $getReconcile['status']);

        $afterGetReconcile = (int)DB::connection('pgsql')->selectOne(
            "SELECT COUNT(*) AS cnt FROM audit_logs WHERE actor_id = ?::uuid AND action = 'VIP_TRANSACTION_RECONCILE_CHECK'",
            [$this->qtvUser['accountId']]
        )->cnt;
        $this->assertSame($beforeReconcile, $afterGetReconcile);

        $postReconcile = $this->request('POST', '/api/admin/management/vip/transactions/reconcile', [], [], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $postReconcile['status']);

        $afterPostReconcile = (int)DB::connection('pgsql')->selectOne(
            "SELECT COUNT(*) AS cnt FROM audit_logs WHERE actor_id = ?::uuid AND action = 'VIP_TRANSACTION_RECONCILE_CHECK'",
            [$this->qtvUser['accountId']]
        )->cnt;
        $this->assertSame($beforeReconcile + 1, $afterPostReconcile);

        // Revenue report (/reports) delta proves paid transaction (+250000, +1) is included and demo (+999000) is excluded
        $reportRes = $this->request('GET', '/api/admin/management/vip/reports', ['days' => '90'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $reportRes['status']);
        $this->assertArrayHasKey('summary', $reportRes['body']);
        $this->assertArrayHasKey('paid_vnd', $reportRes['body']['summary']);
        $this->assertArrayHasKey('paid_count', $reportRes['body']['summary']);
        $this->assertSame($baselinePaidVnd + 250000, (int)$reportRes['body']['summary']['paid_vnd']);
        $this->assertSame($baselinePaidCount + 1, (int)$reportRes['body']['summary']['paid_count']);
    }
}
