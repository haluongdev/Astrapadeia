<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Billing\Repositories\StudentBillingRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * StudentBillingService — Student PRE/VIP simulation & demo QR/OTP bridge.
 */
final class StudentBillingService
{
    public const DEMO_PLANS = [
        'plan-comet' => ['name' => 'Gói Sao Băng (1 Tháng)', 'amount' => 79000, 'days' => 30, 'ma_goi' => 'PRE_30'],
        'plan-galaxy' => ['name' => 'Gói Nhật Thực (3 Tháng)', 'amount' => 199000, 'days' => 90, 'ma_goi' => 'PRE_90'],
        'plan-cosmos' => ['name' => 'Gói Thiên Hà Trọn Năm', 'amount' => 499000, 'days' => 365, 'ma_goi' => 'PRE_365'],
    ];

    public const DEMO_METHODS = ['vietqr', 'momo', 'zalopay', 'vnpay'];

    private static function assertSimulationEnabled(): void
    {
        if (!VipEntitlementService::isSimulationEnabled()) {
            throw new ForbiddenException(
                'Chế độ thanh toán mô phỏng (Demo) đang bị tắt bởi cấu hình máy chủ.',
                'PAYMENT_SIMULATION_DISABLED'
            );
        }
    }

    public static function isVipSalesEnabled(PDO $pdo): bool
    {
        return SystemRepository::getBoolSetting($pdo, 'vip_sales_enabled', true);
    }

    private static function assertVipSalesEnabled(PDO $pdo): void
    {
        if (!self::isVipSalesEnabled($pdo)) {
            throw new ForbiddenException(
                'Hệ thống đang tạm dừng mở bán gói PRE/VIP để bảo trì. Vui lòng quay lại sau.',
                'VIP_SALES_DISABLED'
            );
        }
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, mode: string, salesEnabled: bool, limits: array<string, int>}
     */
    public function listPlans(): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new StudentBillingRepository($pdo);
        return [
            'items' => $repo->listActivePlans(),
            'mode' => VipEntitlementService::isSimulationEnabled() ? 'simulation' : 'production',
            'salesEnabled' => self::isVipSalesEnabled($pdo),
            'limits' => SystemRepository::getDynamicLimits($pdo),
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function myTransactions(string $accountId): array
    {
        $repo = new StudentBillingRepository(DatabaseConnection::getInstance());
        return ['items' => $repo->listTransactionsForAccount($accountId)];
    }

    /**
     * @return array{transaction: array<string, mixed>, mode: string}
     */
    public function createTransaction(string $accountId, mixed $planId): array
    {
        self::assertVipSalesEnabled(DatabaseConnection::getInstance());

        if (!ScholyxFormat::matches($planId, ScholyxFormat::UUID)) {
            throw new BadRequestException('Gói PRE không hợp lệ');
        }
        $planUuid = (string)$planId;

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $planUuid): array {
            $repo = new StudentBillingRepository($pdo);
            $plan = $repo->findActivePlanForShare($planUuid);
            if ($plan === null) {
                throw new NotFoundException('Gói PRE không còn mở bán');
            }
            $tx = $repo->createSimulationTransaction($accountId, $planUuid, $plan['price_vnd']);
            return [
                'transaction' => $tx,
                'mode' => VipEntitlementService::isSimulationEnabled() ? 'simulation' : 'production',
            ];
        });
    }

    /**
     * @return array{transaction: array<string, mixed>, subscription: array<string, mixed>, note: string}
     */
    public function simulateTransaction(string $accountId, string $id): array
    {
        self::assertSimulationEnabled();
        self::assertVipSalesEnabled(DatabaseConnection::getInstance());

        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID)) {
            throw new BadRequestException('Mã giao dịch không hợp lệ');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $id): array {
            $repo = new StudentBillingRepository($pdo);
            $old = $repo->findDemoTransactionForUpdate($id, $accountId);
            if ($old === null) {
                throw new NotFoundException('Không tìm thấy giao dịch mô phỏng');
            }
            if ($old['status'] !== 'pending') {
                throw new ConflictException('Giao dịch đã hoàn tất hoặc không còn chờ');
            }

            $planCode = (string) ($old['plan_code'] ?? $old['ma_goi'] ?? 'PRE_30');
            $plan = VipEntitlementService::resolvePlan($pdo, $planCode, false);
            $maGoi = $plan['ma_goi'] ?? $planCode;
            $durationDays = $plan['so_ngay'] ?? max(1, (int) ($old['duration_days'] ?? 30));

            $sub = VipEntitlementService::activateOrExtendSubscription(
                $pdo,
                $accountId,
                $maGoi,
                $durationDays,
                'dung_thu',
                (string) ($old['ma_giao_dich'] ?? $id)
            );
            $updated = $repo->markTransactionSimulated($id, $sub['ma_dang_ky']);

            (new AuditLogRepository($pdo))->record($accountId, 'VIP_DEMO_SUBSCRIPTION_ACTIVATED', $id, [
                'subscriptionId' => $sub['ma_dang_ky'],
                'planCode' => $maGoi,
                'durationDays' => $durationDays,
                'expiresAt' => $sub['expiresAt'],
                'isRenewal' => $sub['isRenewal'],
            ]);

            return [
                'transaction' => $updated,
                'subscription' => $sub,
                'note' => 'Giao dịch mô phỏng đã kích hoạt quyền VIP Demo trên hệ thống (không thu tiền thật).',
            ];
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array{transaction: array<string, mixed>, simulation: bool}
     */
    public function createDemo(string $accountId, array $body): array
    {
        self::assertSimulationEnabled();
        self::assertVipSalesEnabled(DatabaseConnection::getInstance());

        $clientReference = $body['clientReference'] ?? null;
        $planCode = $body['planCode'] ?? null;
        $method = $body['method'] ?? null;

        if (
            !is_string($clientReference)
            || !preg_match('/^TXN-[0-9]{6}$/', $clientReference)
            || !is_string($planCode)
            || trim($planCode) === ''
            || !is_string($method)
            || !in_array($method, self::DEMO_METHODS, true)
        ) {
            throw new BadRequestException('Thông tin giao dịch mô phỏng không hợp lệ');
        }

        $pdo = DatabaseConnection::getInstance();
        $resolvedPlan = VipEntitlementService::resolvePlan($pdo, $planCode, true);
        if ($resolvedPlan === null) {
            throw new BadRequestException('Gói PRE không tồn tại hoặc đã ngừng mở bán');
        }

        $legacyMeta = self::DEMO_PLANS[$planCode] ?? null;
        $displayName = $legacyMeta['name'] ?? $resolvedPlan['ten_goi'];
        $amountVnd = $resolvedPlan['gia_vnd'];

        $repo = new StudentBillingRepository($pdo);
        $tx = $repo->createPreDemoTransaction(
            $accountId,
            $clientReference,
            $planCode,
            $displayName,
            $amountVnd,
            $method,
            $resolvedPlan['id'],
            $resolvedPlan['ma_goi']
        );
        if ($tx === null) {
            throw new ConflictException('Mã giao dịch mô phỏng đã được sử dụng');
        }

        return ['transaction' => $tx, 'simulation' => true];
    }

    /**
     * @return array{transaction: array<string, mixed>, subscription: array<string, mixed>, simulation: bool, notice: string}
     */
    public function completeDemo(string $accountId, string $reference): array
    {
        self::assertSimulationEnabled();
        self::assertVipSalesEnabled(DatabaseConnection::getInstance());

        if (!preg_match('/^TXN-[0-9]{6}$/', $reference)) {
            throw new BadRequestException('Mã giao dịch không hợp lệ');
        }

        $result = UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $reference): array {
            $repo = new StudentBillingRepository($pdo);
            $pending = $repo->findPendingPreDemoForUpdate($accountId, $reference);
            if ($pending === null) {
                throw new ConflictException('Không có giao dịch mô phỏng đang chờ thuộc tài khoản');
            }

            $isExpired = (string)($pending['trang_thai'] ?? '') === 'expired'
                || (bool)($pending['is_expired'] ?? false);
            if ($isExpired) {
                if ((string)($pending['trang_thai'] ?? '') === 'pending') {
                    $repo->markPreDemoExpired($accountId, $reference);
                }
                return ['__qrExpired' => true];
            }

            $lookupKey = (string) ($pending['ma_goi'] ?: ($pending['canonical_plan_code'] ?: ($pending['plan_code'] ?: 'PRE_30')));
            $plan = VipEntitlementService::resolvePlan($pdo, $lookupKey, false);
            if ($plan === null) {
                throw new BadRequestException('Không xác định được gói PRE tương ứng với giao dịch');
            }

            $sub = VipEntitlementService::activateOrExtendSubscription(
                $pdo,
                $accountId,
                $plan['ma_goi'],
                $plan['so_ngay'],
                'dung_thu',
                $reference
            );

            $tx = $repo->completePreDemoTransaction(
                $accountId,
                $reference,
                $sub['ma_dang_ky'],
                $plan['ma_goi'],
                $plan['id']
            );
            if ($tx === null) {
                throw new ConflictException('Không có giao dịch mô phỏng đang chờ thuộc tài khoản');
            }

            (new AuditLogRepository($pdo))->record($accountId, 'VIP_DEMO_SUBSCRIPTION_ACTIVATED', (string) $tx['id'], [
                'clientReference' => $reference,
                'subscriptionId' => $sub['ma_dang_ky'],
                'planCode' => $plan['ma_goi'],
                'durationDays' => $plan['so_ngay'],
                'expiresAt' => $sub['expiresAt'],
                'isRenewal' => $sub['isRenewal'],
            ]);

            return [
                'transaction' => $tx,
                'subscription' => $sub,
                'simulation' => true,
                'notice' => 'Mô phỏng thanh toán thành công; đã kích hoạt kỳ hạn VIP trong dang_ky_pre (không thu tiền thật).',
            ];
        });

        if (!empty($result['__qrExpired'])) {
            throw new ConflictException(
                'Mã QR thanh toán đã hết hạn (quá 15 phút). Vui lòng tạo mã QR mới để tiếp tục.',
                'QR_EXPIRED'
            );
        }

        return $result;
    }

    /**
     * @return array{active: bool, kind: string, simulation: bool, expiresAt: string|null, clientReference: string|null, planCode: string|null, planName: string|null, notice: string}
     */
    public function demoEntitlement(string $accountId): array
    {
        $pdo = DatabaseConnection::getInstance();
        $ent = VipEntitlementService::getActiveEntitlement($pdo, $accountId);
        if ($ent === null) {
            return [
                'active' => false,
                'kind' => 'pre_demo',
                'simulation' => VipEntitlementService::isSimulationEnabled(),
                'expiresAt' => null,
                'clientReference' => null,
                'planCode' => null,
                'planName' => null,
                'notice' => 'Tài khoản hiện không có gói VIP đang hiệu lực.',
            ];
        }

        return [
            'active' => true,
            'kind' => $ent['source'] === 'dung_thu' ? 'pre_demo' : 'pre_subscription',
            'simulation' => $ent['source'] === 'dung_thu',
            'expiresAt' => $ent['vipExpiresAt'],
            'clientReference' => $ent['clientReference'],
            'planCode' => $ent['planCode'],
            'planName' => $ent['planName'],
            'notice' => $ent['source'] === 'dung_thu'
                ? 'Quyền VIP Demo đang hiệu lực từ dang_ky_pre (không thu tiền thật).'
                : 'Quyền VIP đang hiệu lực từ dang_ky_pre.',
        ];
    }
}
