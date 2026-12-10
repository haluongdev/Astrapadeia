<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Billing\Repositories\StudentBillingRepository;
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
        'plan-comet' => ['name' => 'Gói Sao Băng (1 Tháng)', 'amount' => 79000, 'days' => 30],
        'plan-galaxy' => ['name' => 'Gói Nhật Thực (3 Tháng)', 'amount' => 199000, 'days' => 90],
        'plan-cosmos' => ['name' => 'Gói Thiên Hà Trọn Năm', 'amount' => 499000, 'days' => 365],
    ];

    public const DEMO_METHODS = ['vietqr', 'momo', 'zalopay', 'vnpay'];

    /**
     * @return array{items: array<int, array<string, mixed>>, mode: string}
     */
    public function listPlans(): array
    {
        $repo = new StudentBillingRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->listActivePlans(),
            'mode' => 'simulation',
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
        if (!ScholyxFormat::matches($planId, ScholyxFormat::UUID)) {
            throw new BadRequestException('Gói PRE không hợp lệ');
        }
        $planUuid = (string)$planId;

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($accountId, $planUuid): array {
            $repo = new StudentBillingRepository($pdo);
            $plan = $repo->findActivePlanForShare($planUuid);
            if ($plan === null) {
                throw new NotFoundException('Gói PRE không còn mở bán');
            }
            $tx = $repo->createSimulationTransaction($accountId, $planUuid, $plan['price_vnd']);
            return [
                'transaction' => $tx,
                'mode' => 'simulation',
            ];
        });
    }

    /**
     * @return array{transaction: array<string, mixed>, note: string}
     */
    public function simulateTransaction(string $accountId, string $id): array
    {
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
            $updated = $repo->markTransactionSimulated($id);
            return [
                'transaction' => $updated,
                'note' => 'Giao dịch mô phỏng; chưa thu tiền và chưa kích hoạt PRE.',
            ];
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array{transaction: array<string, mixed>, simulation: bool}
     */
    public function createDemo(string $accountId, array $body): array
    {
        $clientReference = $body['clientReference'] ?? null;
        $planCode = $body['planCode'] ?? null;
        $method = $body['method'] ?? null;

        if (
            !is_string($clientReference)
            || !preg_match('/^TXN-[0-9]{6}$/', $clientReference)
            || !is_string($planCode)
            || !isset(self::DEMO_PLANS[$planCode])
            || !is_string($method)
            || !in_array($method, self::DEMO_METHODS, true)
        ) {
            throw new BadRequestException('Thông tin giao dịch mô phỏng không hợp lệ');
        }

        $plan = self::DEMO_PLANS[$planCode];
        $pdo = DatabaseConnection::getInstance();
        $repo = new StudentBillingRepository($pdo);
        $tx = $repo->createPreDemoTransaction(
            $accountId,
            $clientReference,
            $planCode,
            $plan['name'],
            $plan['amount'],
            $method
        );
        if ($tx === null) {
            throw new ConflictException('Mã giao dịch mô phỏng đã được sử dụng');
        }

        return ['transaction' => $tx, 'simulation' => true];
    }

    /**
     * @return array{transaction: array<string, mixed>, simulation: bool, notice: string}
     */
    public function completeDemo(string $accountId, string $reference): array
    {
        if (!preg_match('/^TXN-[0-9]{6}$/', $reference)) {
            throw new BadRequestException('Mã giao dịch không hợp lệ');
        }

        $repo = new StudentBillingRepository(DatabaseConnection::getInstance());
        $tx = $repo->completePreDemoTransaction($accountId, $reference);
        if ($tx === null) {
            throw new ConflictException('Không có giao dịch mô phỏng đang chờ thuộc tài khoản');
        }

        return [
            'transaction' => $tx,
            'simulation' => true,
            'notice' => 'Mô phỏng, không thu tiền thật hoặc kích hoạt PRE trên máy chủ.',
        ];
    }

    /**
     * @return array{active: bool, kind: string, simulation: bool, expiresAt: string|null, clientReference: string|null, notice: string}
     */
    public function demoEntitlement(string $accountId): array
    {
        $repo = new StudentBillingRepository(DatabaseConnection::getInstance());
        $rows = $repo->listCompletedPreDemoTransactions($accountId);

        $bestExpires = 0;
        $reference = null;
        foreach ($rows as $row) {
            $plan = self::DEMO_PLANS[$row['plan_code']] ?? null;
            if (!$plan || empty($row['completed_at'])) {
                continue;
            }
            $completedTs = strtotime((string)$row['completed_at']);
            if ($completedTs === false) {
                continue;
            }
            $endTs = $completedTs + ($plan['days'] * 86400);
            if ($endTs > $bestExpires) {
                $bestExpires = $endTs;
                $reference = (string)$row['client_reference'];
            }
        }

        $active = $bestExpires > time();
        return [
            'active' => $active,
            'kind' => 'pre_demo',
            'simulation' => true,
            'expiresAt' => $active ? gmdate('Y-m-d\TH:i:s.000\Z', $bestExpires) : null,
            'clientReference' => $active ? $reference : null,
            'notice' => 'Quyền mô phỏng, không xác nhận đã thu tiền thật.',
        ];
    }
}
