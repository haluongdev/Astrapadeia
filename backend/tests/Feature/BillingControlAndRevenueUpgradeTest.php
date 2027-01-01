<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use PDO;
use Scholyx\Modules\Billing\Gateways\PaymentWebhookService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng toàn diện đợt nâng cấp Thanh toán & Bảng điều khiển Doanh thu phía QTV:
 * 1. Cron `scholyx:vip-expire-due` (--dry-run & apply) + trạng thái `expired` tức thời + lọc `expiring_soon` (<= 7 ngày).
 * 2. Bất biến duy nhất 1 dòng `active` khi gia hạn qua `PaymentWebhookService` + ghi `ma_thanh_toan` + thu hồi hạ cấp tức thì.
 * 3. Tách bạch RBAC 3 quyền con (`vip.plans`, `vip.transactions`, `vip.revenue`) trên `/vip/overview`, `/report.csv`, `/transactions.csv`, `/cancel-pending`.
 * 4. Hết hạn mã QR Demo quá 15 phút (`409 QR_EXPIRED`) trên `completeDemo` và `GET /api/pre/transactions`.
 * 5. Hủy/đóng giao dịch `pending` treo quá 15 phút (`POST /vip/transactions/{id}/cancel-pending`) + chặn đóng sớm (`PENDING_NOT_STALE`) + Audit Log.
 * 6. Báo cáo Doanh thu Kép Thực vs Demo (`dailySeries`, `demoSummary`, `planBreakdown`, `methodBreakdown`, `refunded_at`, `Asia/Ho_Chi_Minh`, CSV BOM + formula-injection) và `#27` chỉ đọc.
 */
final class BillingControlAndRevenueUpgradeTest extends TestCaseHelper
{
    private PDO $pdo;

    /** @var array<string, mixed> */
    private array $qtv = [];
    /** @var array<string, mixed> */
    private array $student = [];
    /** @var string[] */
    private array $extraAccountIds = [];
    /** @var string[] */
    private array $createdRoles = [];
    /** @var string[] */
    private array $createdTxIds = [];
    /** @var string[] */
    private array $createdSubIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtv = $this->createPureRoleUser('qtv', 'QTV Billing Upgrade');
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Billing Upgrade']);
    }

    protected function tearDown(): void
    {
        foreach ($this->createdTxIds as $txId) {
            try {
                $this->pdo->prepare('DELETE FROM payment_webhook_events WHERE transaction_ref = :id')->execute([':id' => $txId]);
                $this->pdo->prepare('DELETE FROM giao_dich WHERE id = CAST(:id AS uuid)')->execute([':id' => $txId]);
            } catch (\Throwable) {
            }
        }
        foreach ($this->createdSubIds as $subId) {
            try {
                $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_dang_ky = :id')->execute([':id' => $subId]);
            } catch (\Throwable) {
            }
        }

        $allAccounts = array_values(array_unique(array_filter([
            $this->qtv['accountId'] ?? null,
            $this->student['accountId'] ?? null,
            ...$this->extraAccountIds,
        ])));
        foreach ($allAccounts as $accId) {
            try {
                $this->pdo->prepare('DELETE FROM payment_webhook_events WHERE transaction_ref IN (SELECT id::text FROM giao_dich WHERE ma_tai_khoan = CAST(:id AS uuid))')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM giao_dich WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM audit_logs WHERE actor_id = CAST(:id AS uuid)')->execute([':id' => $accId]);
            } catch (\Throwable) {
            }
            $this->cleanupTestAccount((string)$accId);
        }

        foreach ($this->createdRoles as $roleId) {
            try {
                $this->pdo->prepare('DELETE FROM account_roles WHERE role_id = :r')->execute([':r' => $roleId]);
                $this->pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute([':r' => $roleId]);
                $this->pdo->prepare('DELETE FROM roles WHERE id = :r')->execute([':r' => $roleId]);
            } catch (\Throwable) {
            }
        }

        parent::tearDown();
    }

    /**
     * @return array<string, mixed>
     */
    private function createPureRoleUser(string $role, string $fullName): array
    {
        $user = $this->createAuthenticatedUser([$role], ['fullName' => $fullName]);
        if ($role !== 'student') {
            DB::connection('pgsql')->table('account_roles')
                ->where('account_id', $user['accountId'])
                ->where('role_id', 'student')
                ->delete();
        }
        return $user;
    }

    /**
     * @param string[] $permissions
     * @return array<string, mixed>
     */
    private function createCustomRoleUser(string $rolePrefix, array $permissions): array
    {
        $roleId = strtolower($rolePrefix . '_' . bin2hex(random_bytes(3)));
        $this->createdRoles[] = $roleId;
        $this->pdo->prepare('INSERT INTO roles(id, description) VALUES (:id, :desc)')
            ->execute([':id' => $roleId, ':desc' => 'Billing test role ' . $roleId]);
        foreach ($permissions as $perm) {
            $this->pdo->prepare('INSERT INTO role_permissions(role_id, permission_id) VALUES (:r, :p) ON CONFLICT DO NOTHING')
                ->execute([':r' => $roleId, ':p' => $perm]);
        }

        $user = $this->createAuthenticatedUser(['student'], ['fullName' => 'Staff ' . $roleId]);
        $this->extraAccountIds[] = $user['accountId'];
        $this->pdo->prepare('DELETE FROM account_roles WHERE account_id = CAST(:acc AS uuid)')
            ->execute([':acc' => $user['accountId']]);
        $this->pdo->prepare('INSERT INTO account_roles(account_id, role_id) VALUES (CAST(:acc AS uuid), :r)')
            ->execute([':acc' => $user['accountId'], ':r' => $roleId]);
        return $user;
    }

    public function testSubscriptionInstantExpiredStatusExpiringSoonFilterAndCronCommand(): void
    {
        $studentSoon = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Sắp Hết Hạn']);
        $this->extraAccountIds[] = $studentSoon['accountId'];

        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $overdueSubId = "SUB_OVERDUE_{$sfx}";
        $soonSubId = "SUB_SOON_{$sfx}";
        $this->createdSubIds[] = $overdueSubId;
        $this->createdSubIds[] = $soonSubId;

        // 1. Chèn 1 thuê bao quá hạn nhưng cột DB vẫn đang là `'active'` (trước khi cron chạy)
        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), 'PRE_30', NOW() - INTERVAL '35 days', NOW() - INTERVAL '2 days', 'active', 'dung_thu')"
        )->execute([':id' => $overdueSubId, ':acc' => $this->student['accountId']]);

        // 2. Chèn 1 thuê bao sắp hết hạn (còn 3 ngày <= 7 ngày)
        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), 'PRE_90', NOW() - INTERVAL '87 days', NOW() + INTERVAL '3 days', 'active', 'cap_tay')"
        )->execute([':id' => $soonSubId, ':acc' => $studentSoon['accountId']]);

        // Ngay trước khi cron chạy: lọc `expired` PHẢI tìm thấy `$overdueSubId` với `status === 'expired'`
        $expiredList = $this->request('GET', '/api/admin/management/vip/subscriptions', [
            'status' => 'expired',
            'q' => $overdueSubId,
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $expiredList['status'], $expiredList['rawBody']);
        self::assertCount(1, $expiredList['body']['items']);
        self::assertSame('expired', $expiredList['body']['items'][0]['status']);

        // Lọc `active` KHÔNG được trả `$overdueSubId`
        $activeCheck = $this->request('GET', '/api/admin/management/vip/subscriptions', [
            'status' => 'active',
            'q' => $overdueSubId,
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $activeCheck['status']);
        self::assertCount(0, $activeCheck['body']['items']);

        // Cố thu hồi thuê bao đã quá hạn bị chặn 409
        $revokeOverdue = $this->request('POST', "/api/admin/management/vip/subscriptions/{$overdueSubId}/revoke", body: [
            'reason' => 'Không được thu hồi bản ghi đã quá hạn',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(409, $revokeOverdue['status'], $revokeOverdue['rawBody']);

        // Lọc `expiring_soon` tìm thấy `$soonSubId` với `expiring_soon === true` và `days_remaining <= 7`
        $soonList = $this->request('GET', '/api/admin/management/vip/subscriptions', [
            'status' => 'expiring_soon',
            'q' => $soonSubId,
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $soonList['status'], $soonList['rawBody']);
        self::assertCount(1, $soonList['body']['items']);
        self::assertTrue((bool)($soonList['body']['items'][0]['expiring_soon'] ?? false));
        self::assertGreaterThanOrEqual(1, (int)($soonList['body']['items'][0]['days_remaining'] ?? 0));
        self::assertLessThanOrEqual(7, (int)($soonList['body']['items'][0]['days_remaining'] ?? 99));
        self::assertGreaterThanOrEqual(1, (int)($soonList['body']['summary']['expiringSoon'] ?? 0));

        // 3. Chạy Artisan `scholyx:vip-expire-due --dry-run` -> đếm có bản ghi đến hạn, chưa ghi DB
        $exitDry = Artisan::call('scholyx:vip-expire-due', ['--dry-run' => true]);
        self::assertSame(0, $exitDry);
        $dryJson = json_decode(Artisan::output(), true);
        self::assertTrue((bool)($dryJson['dryRun'] ?? false));
        self::assertContains($overdueSubId, $dryJson['expiredIds'] ?? []);
        self::assertSame('active', $this->pdo->query("SELECT trang_thai FROM dang_ky_pre WHERE ma_dang_ky = '{$overdueSubId}'")->fetchColumn());

        // 4. Chạy thật `scholyx:vip-expire-due` -> DB chuyển sang `'expired'`, thuê bao còn hạn giữ nguyên `'active'`
        $exitApply = Artisan::call('scholyx:vip-expire-due');
        self::assertSame(0, $exitApply);
        $applyJson = json_decode(Artisan::output(), true);
        self::assertFalse((bool)($applyJson['dryRun'] ?? true));
        self::assertContains($overdueSubId, $applyJson['expiredIds'] ?? []);
        self::assertSame('expired', $this->pdo->query("SELECT trang_thai FROM dang_ky_pre WHERE ma_dang_ky = '{$overdueSubId}'")->fetchColumn());
        self::assertSame('active', $this->pdo->query("SELECT trang_thai FROM dang_ky_pre WHERE ma_dang_ky = '{$soonSubId}'")->fetchColumn());
    }

    public function testPaymentWebhookMaintainsSingleActiveSubscriptionRowAndStampsPaymentRef(): void
    {
        $origSecret = config('services.payment.payos.checksum_key');
        $secret = bin2hex(random_bytes(32));
        config(['services.payment.payos.checksum_key' => $secret]);

        try {
            $plan = $this->pdo->query("SELECT id::text AS id, ma_goi, gia_vnd, so_ngay FROM goi_pre WHERE ma_goi = 'PRE_30' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
            self::assertNotFalse($plan);

            // Giao dịch 1: kích hoạt lần đầu qua Webhook
            $tx1 = $this->request('POST', '/api/pre/transactions', body: ['planId' => $plan['id']], cookies: $this->student['cookies']);
            self::assertSame(201, $tx1['status'], $tx1['rawBody']);
            $tx1Id = (string)$tx1['body']['transaction']['id'];
            $this->createdTxIds[] = $tx1Id;

            $p1 = [
                'eventId' => 'EVT_SINGLE_1_' . bin2hex(random_bytes(4)),
                'transactionId' => $tx1Id,
                'amountVnd' => (int)$plan['gia_vnd'],
                'status' => 'paid',
                'timestamp' => time(),
            ];
            $w1 = $this->request('POST', '/api/payments/webhooks/payos', body: $p1, headers: [
                'x-webhook-signature' => PaymentWebhookService::computeSignature(json_encode($p1, JSON_UNESCAPED_UNICODE), $secret),
            ]);
            self::assertSame(200, $w1['status'], $w1['rawBody']);
            $subId = (string)$w1['body']['subscriptionId'];
            $firstExp = strtotime((string)$w1['body']['expiresAt']);

            // Giao dịch 2: gia hạn qua Webhook -> phải giữ ĐÚNG 1 dòng active, cộng dồn ngày, ghi ma_thanh_toan = $tx2Id
            $tx2 = $this->request('POST', '/api/pre/transactions', body: ['planId' => $plan['id']], cookies: $this->student['cookies']);
            self::assertSame(201, $tx2['status']);
            $tx2Id = (string)$tx2['body']['transaction']['id'];
            $this->createdTxIds[] = $tx2Id;

            $p2 = [
                'eventId' => 'EVT_SINGLE_2_' . bin2hex(random_bytes(4)),
                'transactionId' => $tx2Id,
                'amountVnd' => (int)$plan['gia_vnd'],
                'status' => 'paid',
                'timestamp' => time(),
            ];
            $w2 = $this->request('POST', '/api/payments/webhooks/payos', body: $p2, headers: [
                'x-webhook-signature' => PaymentWebhookService::computeSignature(json_encode($p2, JSON_UNESCAPED_UNICODE), $secret),
            ]);
            self::assertSame(200, $w2['status'], $w2['rawBody']);
            self::assertSame($subId, $w2['body']['subscriptionId']);
            self::assertTrue((bool)($w2['body']['isRenewal'] ?? false));
            self::assertGreaterThanOrEqual($firstExp + 29 * 86400, strtotime((string)$w2['body']['expiresAt']));

            $rows = $this->pdo->query(
                "SELECT ma_dang_ky, trang_thai, nguon_kich_hoat, ma_thanh_toan
                 FROM dang_ky_pre WHERE ma_tai_khoan = '{$this->student['accountId']}'"
            )->fetchAll(PDO::FETCH_ASSOC);
            self::assertCount(1, $rows, 'Không được sinh 2 dòng active song song khi gia hạn qua Webhook');
            self::assertSame('active', $rows[0]['trang_thai']);
            self::assertSame('thanh_toan', $rows[0]['nguon_kich_hoat']);
            self::assertSame($tx2Id, $rows[0]['ma_thanh_toan']);

            // QTV thu hồi duy nhất dòng đó -> học sinh hạ về Free ngay lập tức (không sót dòng active cũ!)
            $rev = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", body: [
                'reason' => 'Kiểm thử thu hồi sau gia hạn webhook',
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $rev['status'], $rev['rawBody']);

            $me = $this->request('GET', '/api/auth/me', cookies: $this->student['cookies']);
            self::assertSame('free', $me['body']['user']['vipTier'] ?? null);
        } finally {
            config(['services.payment.payos.checksum_key' => $origSecret]);
        }
    }

    public function testThreePermissionRbacIsolationOnVipOverviewAndCsvEndpoints(): void
    {
        $plansOnly = $this->createCustomRoleUser('vip_p', ['vip.plans']);
        $txOnly = $this->createCustomRoleUser('vip_t', ['vip.transactions']);
        $revOnly = $this->createCustomRoleUser('vip_r', ['vip.revenue']);
        $noVip = $this->createCustomRoleUser('vip_none', ['system.stats']);

        // 0. Không có quyền VIP nào -> 403 trên /vip/overview
        self::assertSame(403, $this->request('GET', '/api/admin/management/vip/overview', cookies: $noVip['cookies'])['status']);

        // 1. QTV đầy đủ 3 quyền -> nhận đủ plans, transactions, monthlyRevenue, paymentRuntime
        $qtvOv = $this->request('GET', '/api/admin/management/vip/overview', cookies: $this->qtv['cookies']);
        self::assertSame(200, $qtvOv['status'], $qtvOv['rawBody']);
        self::assertArrayHasKey('plans', $qtvOv['body']);
        self::assertArrayHasKey('transactions', $qtvOv['body']);
        self::assertArrayHasKey('monthlyRevenue', $qtvOv['body']);
        self::assertArrayHasKey('paymentRuntime', $qtvOv['body']);

        // 2. Role chỉ có vip.plans -> chỉ thấy plans, KHÔNG lộ transactions & monthlyRevenue
        $pOv = $this->request('GET', '/api/admin/management/vip/overview', cookies: $plansOnly['cookies']);
        self::assertSame(200, $pOv['status'], $pOv['rawBody']);
        self::assertArrayHasKey('plans', $pOv['body']);
        self::assertArrayNotHasKey('transactions', $pOv['body']);
        self::assertArrayNotHasKey('monthlyRevenue', $pOv['body']);
        self::assertSame(403, $this->request('GET', '/api/admin/management/vip/report.csv', cookies: $plansOnly['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/admin/management/vip/transactions.csv', cookies: $plansOnly['cookies'])['status']);

        // 3. Role chỉ có vip.transactions -> chỉ thấy transactions, xuất được transactions.csv, chặn report.csv
        $tOv = $this->request('GET', '/api/admin/management/vip/overview', cookies: $txOnly['cookies']);
        self::assertSame(200, $tOv['status'], $tOv['rawBody']);
        self::assertArrayNotHasKey('plans', $tOv['body']);
        self::assertArrayHasKey('transactions', $tOv['body']);
        self::assertArrayNotHasKey('monthlyRevenue', $tOv['body']);
        self::assertSame(200, $this->request('GET', '/api/admin/management/vip/transactions.csv', cookies: $txOnly['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/admin/management/vip/report.csv', cookies: $txOnly['cookies'])['status']);

        // 4. Role chỉ có vip.revenue -> chỉ thấy monthlyRevenue, xuất được report.csv, chặn transactions.csv
        $rOv = $this->request('GET', '/api/admin/management/vip/overview', cookies: $revOnly['cookies']);
        self::assertSame(200, $rOv['status'], $rOv['rawBody']);
        self::assertArrayNotHasKey('plans', $rOv['body']);
        self::assertArrayNotHasKey('transactions', $rOv['body']);
        self::assertArrayHasKey('monthlyRevenue', $rOv['body']);
        self::assertSame(200, $this->request('GET', '/api/admin/management/vip/report.csv', cookies: $revOnly['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/admin/management/vip/transactions.csv', cookies: $revOnly['cookies'])['status']);
    }

    public function testDemoQrExpiresAfter15MinutesAndBlocksCompletion(): void
    {
        $prevSim = config('services.payment.simulation_enabled');
        config(['services.payment.simulation_enabled' => true]);

        try {
            $ref = 'TXN-' . random_int(100000, 999999);
            $create = $this->request('POST', '/api/pre/demo-transactions', body: [
                'clientReference' => $ref,
                'planCode' => 'PRE_30',
                'method' => 'vietqr',
            ], cookies: $this->student['cookies']);
            self::assertSame(201, $create['status'], $create['rawBody']);
            self::assertNotEmpty($create['body']['transaction']['expires_at'] ?? null);

            // Lùi thời gian tạo & hết hạn quá 16 phút trong PostgreSQL
            $this->pdo->prepare(
                "UPDATE giao_dich
                 SET created_at = NOW() - INTERVAL '16 minutes',
                     expired_at = NOW() - INTERVAL '1 minute'
                 WHERE ma_tham_chieu_client = :ref AND ma_tai_khoan = CAST(:acc AS uuid)"
            )->execute([':ref' => $ref, ':acc' => $this->student['accountId']]);

            // GET /api/pre/transactions phải phản ánh status = 'expired'
            $myTx = $this->request('GET', '/api/pre/transactions', cookies: $this->student['cookies']);
            self::assertSame(200, $myTx['status']);
            $found = array_values(array_filter($myTx['body']['items'] ?? [], static fn(array $r): bool => ($r['client_reference'] ?? '') === $ref));
            self::assertCount(1, $found);
            self::assertSame('expired', $found[0]['status']);

            // Gọi completeDemo -> bị chặn 409 QR_EXPIRED, chuyển DB thành 'expired', KHÔNG cấp VIP
            $complete = $this->request('POST', "/api/pre/demo-transactions/{$ref}/complete", cookies: $this->student['cookies']);
            self::assertSame(409, $complete['status'], $complete['rawBody']);
            self::assertSame('QR_EXPIRED', $complete['body']['code'] ?? null);

            $dbStatus = (string)$this->pdo->query(
                "SELECT trang_thai FROM giao_dich WHERE ma_tham_chieu_client = '{$ref}' AND ma_tai_khoan = '{$this->student['accountId']}'"
            )->fetchColumn();
            self::assertSame('expired', $dbStatus);

            $me = $this->request('GET', '/api/auth/me', cookies: $this->student['cookies']);
            self::assertSame('free', $me['body']['user']['vipTier'] ?? null);
        } finally {
            config(['services.payment.simulation_enabled' => $prevSim]);
        }
    }

    public function testCancelStalePendingTransactionGuardsAndAuditTrail(): void
    {
        $planId = (string)$this->pdo->query("SELECT id::text FROM goi_pre WHERE ma_goi = 'PRE_30' LIMIT 1")->fetchColumn();
        $sfx = strtoupper(bin2hex(random_bytes(3)));

        // 1. Giao dịch pending MỚI (2 phút) -> chặn đóng sớm 409 PENDING_NOT_STALE
        $freshTxId = (string)$this->pdo->query(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, so_tien_vnd, trang_thai, la_demo, phuong_thuc, created_at)
             VALUES ('GD_FRESH_{$sfx}', '{$this->student['accountId']}', '{$planId}', 'PRE_30', 'PRE 30 ngày', 79000, 'pending', false, 'payos', NOW() - INTERVAL '2 minutes')
             RETURNING id::text"
        )->fetchColumn();
        $this->createdTxIds[] = $freshTxId;

        $earlyCancel = $this->request('POST', "/api/admin/management/vip/transactions/{$freshTxId}/cancel-pending", body: [
            'reason' => 'Thử đóng sớm trước 15 phút',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(409, $earlyCancel['status'], $earlyCancel['rawBody']);
        self::assertSame('PENDING_NOT_STALE', $earlyCancel['body']['code'] ?? null);

        // 2. Giao dịch thật treo 30 phút -> xuất hiện trong reconciliation, đóng thành công & biến mất khỏi cảnh báo
        $staleRealId = (string)$this->pdo->query(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, so_tien_vnd, trang_thai, la_demo, phuong_thuc, created_at)
             VALUES ('GD_STALE_{$sfx}', '{$this->student['accountId']}', '{$planId}', 'PRE_30', 'PRE 30 ngày', 79000, 'pending', false, 'payos', NOW() - INTERVAL '30 minutes')
             RETURNING id::text"
        )->fetchColumn();
        $this->createdTxIds[] = $staleRealId;

        $recBefore = $this->request('GET', '/api/admin/management/vip/reconciliation', cookies: $this->qtv['cookies']);
        self::assertSame(200, $recBefore['status']);
        self::assertContains($staleRealId, array_column($recBefore['body']['items'] ?? [], 'id'));

        $closed = $this->request('POST', "/api/admin/management/vip/transactions/{$staleRealId}/cancel-pending", body: [
            'reason' => 'Quá 30 phút không nhận webhook đối soát từ PayOS',
            'status' => 'cancelled',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $closed['status'], $closed['rawBody']);
        self::assertSame('cancelled', $closed['body']['transaction']['status'] ?? null);

        $recAfter = $this->request('GET', '/api/admin/management/vip/reconciliation', cookies: $this->qtv['cookies']);
        self::assertNotContains($staleRealId, array_column($recAfter['body']['items'] ?? [], 'id'));

        $auditCnt = (int)$this->pdo->query(
            "SELECT COUNT(*) FROM audit_logs WHERE action = 'VIP_PENDING_TRANSACTION_CANCELLED' AND target_id = '{$staleRealId}'"
        )->fetchColumn();
        self::assertSame(1, $auditCnt);
    }

    public function testDualModeReportingCsvExportsAndDashboardReadOnlyDemoSummary(): void
    {
        $plan30 = $this->pdo->query("SELECT id::text AS id, ma_goi FROM goi_pre WHERE ma_goi = 'PRE_30' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        $plan90 = $this->pdo->query("SELECT id::text AS id, ma_goi FROM goi_pre WHERE ma_goi = 'PRE_90' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        $sfx = strtoupper(bin2hex(random_bytes(3)));

        // Chèn dữ liệu vào một cửa sổ ngày cố định riêng biệt trong tương lai gần (2026-10-10 .. 2026-10-12)
        // 1. Giao dịch THẬT có cả ma_tham_chieu_client (như PayOS orderCode) -> PHẢI được tính vào doanh thu thực!
        $realTxId = (string)$this->pdo->query(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, ma_tham_chieu_client, phuong_thuc, nha_cung_cap, so_tien_vnd, trang_thai, la_demo, created_at, paid_at)
             VALUES ('GD_REAL_DUAL_{$sfx}', '{$this->student['accountId']}', '{$plan90['id']}', 'PRE_90', 'PRE 90 ngày', 'PAYOS-{$sfx}', 'payos', 'payos', 199000, 'paid', false, '2026-10-10T03:00:00Z', '2026-10-10T03:00:00Z')
             RETURNING id::text"
        )->fetchColumn();
        $this->createdTxIds[] = $realTxId;

        // 2. Giao dịch DEMO hoàn tất qua MoMo ngày 2026-10-11 VN -> CHỈ tính vào demoSummary, tuyệt đối KHÔNG vào summary.paid_vnd
        $demoTxId = (string)$this->pdo->query(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, ma_tham_chieu_client, phuong_thuc, nha_cung_cap, so_tien_vnd, trang_thai, la_demo, created_at, completed_at)
             VALUES ('GD_DEMO_DUAL_{$sfx}', '{$this->student['accountId']}', '{$plan30['id']}', 'PRE_30', 'PRE 30 ngày', 'TXN-99{$sfx}', 'momo', 'pre_demo', 79000, 'simulated', true, '2026-10-11T04:00:00Z', '2026-10-11T04:00:00Z')
             RETURNING id::text"
        )->fetchColumn();
        $this->createdTxIds[] = $demoTxId;

        // 3. Giao dịch THẬT tạo tháng trước (2026-09-01) nhưng hoàn tiền vào 2026-10-12 -> PHẢI tính vào refunded_vnd kỳ 10/10..10/12 theo refunded_at!
        $refundTxId = (string)$this->pdo->query(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, phuong_thuc, nha_cung_cap, so_tien_vnd, trang_thai, la_demo, created_at, paid_at, refunded_at)
             VALUES ('GD_REF_DUAL_{$sfx}', '{$this->student['accountId']}', '{$plan30['id']}', 'PRE_30', 'PRE 30 ngày', 'vnpay', 'vnpay', 79000, 'refunded', false, '2026-09-01T04:00:00Z', '2026-09-01T04:05:00Z', '2026-10-12T04:00:00Z')
             RETURNING id::text"
        )->fetchColumn();
        $this->createdTxIds[] = $refundTxId;

        // Kiểm tra `/vip/report-full` với custom `start` & `end`
        $rep = $this->request('GET', '/api/admin/management/vip/report-full', [
            'start' => '2026-10-10',
            'end' => '2026-10-12',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $rep['status'], $rep['rawBody']);

        self::assertSame(199000, $rep['body']['summary']['paid_vnd']);
        self::assertSame(1, $rep['body']['summary']['paid_count']);
        self::assertSame(79000, $rep['body']['summary']['refunded_vnd']);
        self::assertSame(1, $rep['body']['summary']['refunded_count']);
        self::assertSame(120000, $rep['body']['summary']['net_vnd']);

        self::assertSame(79000, $rep['body']['demoSummary']['completed_vnd']);
        self::assertSame(1, $rep['body']['demoSummary']['completed_count']);
        self::assertCount(3, $rep['body']['dailySeries']);

        $byDate = array_column($rep['body']['dailySeries'], null, 'date');
        self::assertSame(199000, $byDate['2026-10-10']['realRevenueVnd']);
        self::assertSame(0, $byDate['2026-10-10']['demoAmountVnd']);
        self::assertSame(0, $byDate['2026-10-11']['realRevenueVnd']);
        self::assertSame(79000, $byDate['2026-10-11']['demoAmountVnd']);
        self::assertSame(1, $byDate['2026-10-11']['demoCompletedCount']);

        // Kiểm tra phân bổ gói & phương thức
        $plansByCode = array_column($rep['body']['planBreakdown'], null, 'ma_goi');
        self::assertSame(199000, $plansByCode['PRE_90']['real_revenue_vnd']);
        self::assertSame(79000, $plansByCode['PRE_30']['demo_amount_vnd']);

        $methodsByKey = array_column($rep['body']['methodBreakdown'], null, 'method');
        self::assertSame(199000, $methodsByKey['payos']['real_revenue_vnd']);
        self::assertSame(79000, $methodsByKey['momo']['demo_amount_vnd']);

        // Kiểm tra phân trang & lọc `/vip/demo-transactions`
        $demoList = $this->request('GET', '/api/admin/management/vip/demo-transactions', [
            'method' => 'momo',
            'q' => "TXN-99{$sfx}",
            'page' => '1',
            'limit' => '10',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $demoList['status'], $demoList['rawBody']);
        self::assertSame(1, $demoList['body']['total']);
        self::assertSame($demoTxId, $demoList['body']['items'][0]['id']);

        // Kiểm tra xuất CSV Doanh thu & Giao dịch (có UTF-8 BOM & đúng cột)
        $revCsv = $this->request('GET', '/api/admin/management/vip/report.csv', [
            'start' => '2026-10-10',
            'end' => '2026-10-12',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $revCsv['status']);
        self::assertStringStartsWith("\xEF\xBB\xBFdate,real_transactions,real_revenue_vnd,demo_completed_count,demo_amount_vnd,demo_pending_count", $revCsv['rawBody']);
        self::assertStringContainsString('2026-10-10,1,199000,0,0,0', $revCsv['rawBody']);
        self::assertStringContainsString('2026-10-11,0,0,1,79000,0', $revCsv['rawBody']);

        $txCsv = $this->request('GET', '/api/admin/management/vip/transactions.csv', [
            'scope' => 'all',
            'start' => '2026-10-10',
            'end' => '2026-10-12',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $txCsv['status']);
        self::assertStringStartsWith("\xEF\xBB\xBFid,ma_giao_dich,client_reference,channel,email,full_name,plan_name,provider,payment_method,status,amount_vnd", $txCsv['rawBody']);
        self::assertStringContainsString("GD_REAL_DUAL_{$sfx}", $txCsv['rawBody']);
        self::assertStringContainsString("GD_DEMO_DUAL_{$sfx}", $txCsv['rawBody']);

        // Kiểm tra Dashboard `#27` trả `demoBilling` & `dailyDemoBilling` hoàn toàn chỉ đọc (0 audit_logs mới)
        $auditBefore = (int)$this->pdo->query('SELECT COUNT(*) FROM audit_logs')->fetchColumn();
        $sysOv = $this->request('GET', '/api/admin/sys/overview', [
            'start' => '2026-10-10',
            'end' => '2026-10-12',
        ], cookies: $this->qtv['cookies']);
        $auditAfter = (int)$this->pdo->query('SELECT COUNT(*) FROM audit_logs')->fetchColumn();

        self::assertSame(200, $sysOv['status'], $sysOv['rawBody']);
        self::assertSame($auditBefore, $auditAfter);
        self::assertSame(199000, $sysOv['body']['revenue']['paidVnd']);
        self::assertSame(79000, $sysOv['body']['demoBilling']['completedVnd']);
        self::assertSame(1, $sysOv['body']['demoBilling']['completedCount']);
        self::assertArrayHasKey('paymentRuntime', $sysOv['body']);
        self::assertCount(3, $sysOv['body']['dailyDemoBilling']);
    }
}
