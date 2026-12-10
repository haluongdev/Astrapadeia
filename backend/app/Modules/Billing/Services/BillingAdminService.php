<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Billing\Repositories\BillingAdminRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * BillingAdminService — QTV-side VIP/PRE plan management, transactions, reconciliation, and revenue reports.
 * Exact port of `backend/src/modules/billing/admin/billing-admin.service.ts`.
 */
final class BillingAdminService
{
    public const TRANSACTION_STATUSES = ['pending', 'paid', 'failed', 'cancelled', 'refunded'];
    public const DETAILED_TRANSACTION_STATUSES = ['pending', 'processing', 'paid', 'failed', 'cancelled', 'expired', 'refunded', 'simulated'];
    public const SUBSCRIPTION_STATUSES = ['active', 'expired', 'revoked', 'refunded'];
    public const MAX_PLAN_DURATION_DAYS = 3650;

    public const NOTES = [
        'transactions' => 'Chỉ hiển thị giao dịch thực từ cổng thanh toán. Chưa kết nối cổng thanh toán trực tiếp.',
        'report' => 'Doanh thu chỉ từ giao dịch paid có chứng từ; đã loại hoàn tiền, thất bại, đang chờ và mô phỏng.',
        'detailed' => 'Đối soát trạng thái từ dữ liệu đã ghi nhận. Không cho phép chỉnh sửa thủ công số tiền hoặc trạng thái thanh toán.',
        'reconciliation' => 'Danh sách cần đối soát từ cổng thanh toán; hệ thống chưa tự xác nhận thay nhà cung cấp.',
        'reporting' => 'Doanh thu tính từ giao dịch paid (không demo), đã loại hoàn tiền/thất bại/đang chờ/mô phỏng theo múi giờ Asia/Ho_Chi_Minh.',
    ];

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listPlans(): array
    {
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return ['items' => $repo->listPlans()];
    }

    /**
     * @return array<string, mixed>
     */
    public function overview(mixed $rawStatus = null): array
    {
        $status = Guards::optionalString($rawStatus, 20);
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'plans' => $repo->listPlans(),
            'transactions' => $repo->transactions($status),
            'monthlyRevenue' => $repo->monthlyRevenue(),
            'note' => self::NOTES['transactions'],
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function createPlan(string $actorId, array $body): array
    {
        $name = isset($body['name']) && is_string($body['name']) ? trim($body['name']) : '';
        $durationDays = isset($body['durationDays']) && is_int($body['durationDays']) ? $body['durationDays'] : 0;
        $priceVnd = isset($body['priceVnd']) && is_int($body['priceVnd']) ? $body['priceVnd'] : -1;
        $description = isset($body['description']) && is_string($body['description']) ? mb_substr($body['description'], 0, 1000) : '';
        $benefits = $body['benefits'] ?? [];

        if (
            mb_strlen($name) < 2
            || mb_strlen($name) > 120
            || $durationDays < 1
            || $durationDays > self::MAX_PLAN_DURATION_DAYS
            || $priceVnd < 0
            || !is_array($benefits)
        ) {
            throw new BadRequestException('Thông tin gói VIP không hợp lệ');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $name, $durationDays, $priceVnd, $description, $benefits): array {
            $repo = new BillingAdminRepository($pdo);
            $plan = $repo->createPlan([
                'name' => $name,
                'durationDays' => $durationDays,
                'priceVnd' => $priceVnd,
                'description' => $description,
                'benefitsJson' => json_encode($benefits, JSON_UNESCAPED_UNICODE) ?: '{}',
            ]);
            (new AuditLogRepository($pdo))->record($actorId, 'VIP_PLAN_CREATE', (string)$plan['id'], [
                'name' => $name,
                'priceVnd' => $priceVnd,
                'durationDays' => $durationDays,
                'plan' => $plan,
            ]);
            return array_merge($plan, ['ok' => true, 'plan' => $plan]);
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function updatePlan(string $actorId, string $id, array $body): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID không hợp lệ');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $id, $body): array {
            $repo = new BillingAdminRepository($pdo);
            $old = $repo->findPlanForUpdate($id);
            if ($old === null) {
                throw new NotFoundException('Không tìm thấy gói');
            }

            $name = array_key_exists('name', $body)
                ? (is_string($body['name']) ? trim($body['name']) : '')
                : (string)$old['name'];
            $durationDays = array_key_exists('durationDays', $body)
                ? (is_int($body['durationDays']) ? $body['durationDays'] : -1)
                : (int)$old['duration_days'];
            $priceVnd = array_key_exists('priceVnd', $body)
                ? (is_int($body['priceVnd']) ? $body['priceVnd'] : -1)
                : (int)$old['price_vnd'];
            $description = array_key_exists('description', $body)
                ? (is_string($body['description']) ? $body['description'] : '')
                : (string)($old['description'] ?? '');
            $benefits = array_key_exists('benefits', $body) ? $body['benefits'] : $old['benefits'];
            $active = array_key_exists('active', $body)
                ? (is_bool($body['active']) ? $body['active'] : null)
                : (bool)$old['active'];

            if (
                mb_strlen($name) < 2
                || mb_strlen($name) > 120
                || $durationDays < 1
                || $durationDays > self::MAX_PLAN_DURATION_DAYS
                || $priceVnd < 0
                || $active === null
                || !is_array($benefits)
            ) {
                throw new BadRequestException('Dữ liệu không hợp lệ');
            }

            $updated = $repo->updatePlan($id, [
                'name' => $name,
                'duration_days' => $durationDays,
                'price_vnd' => $priceVnd,
                'description' => $description,
                'benefits' => $benefits,
                'active' => $active,
            ]);

            (new AuditLogRepository($pdo))->record($actorId, 'VIP_PLAN_UPDATE', $id, [
                'before' => $old,
                'after' => $updated,
                'old' => $old,
                'new' => $updated,
            ]);

            return array_merge($updated, ['ok' => true, 'plan' => $updated]);
        });
    }

    /**
     * Supports both `{ benefits: Record<string, boolean>, limits: Record<string, number> }` (Frontend SYSVipReal)
     * and legacy `{ benefits: string[] }` (Test suite compatibility).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function updatePlanBenefits(string $actorId, string $id, array $body): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID) || !isset($body['benefits']) || !is_array($body['benefits'])) {
            throw new BadRequestException('ID, quyền lợi hoặc hạn mức không hợp lệ');
        }

        $benefits = $body['benefits'];
        $limits = $body['limits'] ?? null;

        if ($limits !== null) {
            if (!is_array($limits)) {
                throw new BadRequestException('ID, quyền lợi hoặc hạn mức không hợp lệ');
            }
            $encoded = json_encode(['features' => $benefits, 'limits' => $limits], JSON_UNESCAPED_UNICODE);
            if ($encoded === false || strlen($encoded) > 10_000) {
                throw new BadRequestException('Quyền lợi quá lớn');
            }
            foreach ($benefits as $v) {
                if (!is_bool($v)) {
                    throw new BadRequestException('Quyền lợi phải là boolean, hạn mức là số nguyên không âm');
                }
            }
            foreach ($limits as $v) {
                if (!is_int($v) || $v < 0 || $v > 1_000_000) {
                    throw new BadRequestException('Quyền lợi phải là boolean, hạn mức là số nguyên không âm');
                }
            }
            $benefitsJson = $encoded;
        } else {
            // Legacy array of string benefits
            $filtered = array_values(array_slice(array_filter(
                $benefits,
                static fn($x): bool => ScholyxFormat::isNonEmptyString($x, 120)
            ), 0, 30));
            $benefitsJson = json_encode($filtered, JSON_UNESCAPED_UNICODE) ?: '[]';
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $id, $benefitsJson): array {
            $repo = new BillingAdminRepository($pdo);
            $old = $repo->findPlanForUpdate($id);
            if ($old === null) {
                throw new NotFoundException('Không có gói PRE');
            }
            $updated = $repo->updatePlanBenefits($id, $benefitsJson);
            (new AuditLogRepository($pdo))->record($actorId, 'PRE_PLAN_BENEFITS_UPDATE', $id, [
                'before' => $old['benefits'],
                'after' => $updated['benefits'],
                'oldBenefits' => $old['benefits'],
                'newBenefits' => $updated['benefits'],
            ]);
            return array_merge($updated, ['ok' => true, 'plan' => $updated]);
        });
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, note: string}
     */
    public function transactions(mixed $rawStatus): array
    {
        $status = trim((string)($rawStatus ?? ''));
        if ($status !== '' && !in_array($status, self::TRANSACTION_STATUSES, true)) {
            throw new BadRequestException('Bộ lọc không hợp lệ');
        }
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->transactions($status),
            'note' => self::NOTES['transactions'],
        ];
    }

    /**
     * @return array{monthly: array<int, array<string, mixed>>, note: string}
     */
    public function report(): array
    {
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'monthly' => $repo->monthlyRevenue(),
            'note' => self::NOTES['report'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function planHistory(string $id): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID gói không hợp lệ');
        }
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $plan = $repo->findPlanById($id);
        if ($plan === null) {
            throw new NotFoundException('Không tìm thấy gói PRE');
        }
        return [
            'plan' => $plan,
            'items' => $repo->planHistory($id),
            'note' => 'Chỉnh sửa giá, thời hạn hoặc quyền lợi trên goi_pre chỉ áp dụng cho đăng ký mới; kỳ hạn ngay_het_han của các đăng ký đã thanh toán được giữ nguyên.',
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, providerConfigured: bool, note: string}
     */
    public function transactionsDetailed(array $query): array
    {
        $status = trim((string)($query['status'] ?? ''));
        if ($status !== '' && !in_array($status, self::DETAILED_TRANSACTION_STATUSES, true)) {
            throw new BadRequestException('Bộ lọc trạng thái không hợp lệ');
        }
        $search = mb_substr(trim((string)($query['q'] ?? ($query['account'] ?? ''))), 0, 120);
        $days = self::dayWindow($query['days'] ?? 90);
        [$start, $end] = self::parseDateRange($query);

        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->transactionsDetailed($status, $search, $days, $start, $end),
            'providerConfigured' => false,
            'note' => self::NOTES['detailed'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function transactionDetail(string $id): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID giao dịch không hợp lệ');
        }
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $item = $repo->findTransactionDetail($id);
        if ($item === null) {
            throw new NotFoundException('Không tìm thấy giao dịch');
        }
        return [
            'item' => $item,
            'readOnly' => true,
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function subscriptions(array $query): array
    {
        $status = trim((string)($query['status'] ?? ''));
        if ($status !== '' && !in_array($status, self::SUBSCRIPTION_STATUSES, true)) {
            throw new BadRequestException('Bộ lọc trạng thái đăng ký không hợp lệ');
        }
        $search = mb_substr(trim((string)($query['q'] ?? '')), 0, 120);
        $source = trim((string)($query['source'] ?? ''));
        if ($source !== '' && !in_array($source, ['thanh_toan', 'cap_tay', 'dung_thu', 'khuyen_mai'], true)) {
            throw new BadRequestException('Bộ lọc nguồn kích hoạt không hợp lệ');
        }

        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->listSubscriptions($status, $search, $source),
            'history' => $repo->listSubscriptionAuditHistory($search),
            'students' => $repo->listActiveStudents($search),
            'note' => 'Cấp PRE thủ công lưu nguồn cap_tay và không tạo giao dịch doanh thu. Thu hồi chỉ chấm dứt quyền PRE, không tự hoàn tiền.',
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function grantSubscription(string $actorId, array $body, ?string $requestId = null): array
    {
        $accountId = isset($body['accountId']) && is_string($body['accountId']) ? trim($body['accountId']) : '';
        $planId = isset($body['planId']) && is_string($body['planId']) ? trim($body['planId']) : '';
        $planCode = isset($body['planCode']) && is_string($body['planCode']) ? trim($body['planCode']) : '';
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';
        $mode = isset($body['mode']) && is_string($body['mode']) ? trim($body['mode']) : 'grant';
        $hasDuration = array_key_exists('durationDays', $body) && $body['durationDays'] !== null && $body['durationDays'] !== '';
        $durationDays = $hasDuration ? (is_int($body['durationDays']) ? $body['durationDays'] : -1) : null;

        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID tài khoản không hợp lệ');
        }
        if ($planId !== '' && !ScholyxFormat::matches($planId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID gói PRE không hợp lệ');
        }
        if ($planId === '' && $planCode === '') {
            throw new BadRequestException('Cần chọn gói PRE hợp lệ');
        }
        if ($durationDays !== null && ($durationDays < 1 || $durationDays > self::MAX_PLAN_DURATION_DAYS)) {
            throw new BadRequestException('Số ngày hiệu lực phải từ 1 đến 3650');
        }
        $reasonLen = mb_strlen($reason);
        if ($reasonLen < 5 || $reasonLen > 500) {
            throw new BadRequestException('Lý do cấp hoặc gia hạn PRE phải từ 5 đến 500 ký tự');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use (
            $actorId,
            $accountId,
            $planId,
            $planCode,
            $durationDays,
            $reason,
            $mode,
            $requestId
        ): array {
            UnitOfWork::acquireAdvisoryLock($pdo, 20261203, UnitOfWork::hashUuidToInt($accountId));
            $repo = new BillingAdminRepository($pdo);

            $account = $repo->findAccountEligibility($accountId);
            if ($account === null) {
                throw new NotFoundException('Không tìm thấy tài khoản');
            }
            if ($account['status'] !== 'active' || empty($account['is_student'])) {
                throw new BadRequestException('Chỉ được cấp PRE thủ công cho tài khoản học sinh đang hoạt động');
            }

            $plan = $planId !== '' ? $repo->findPlanById($planId) : $repo->findPlanByCode($planCode);
            if ($plan === null) {
                throw new NotFoundException('Không tìm thấy gói PRE');
            }

            $effectiveDays = $durationDays ?? (int)$plan['duration_days'];
            $oldExpiry = $repo->findMaxActiveExpiry($accountId);
            $created = $repo->insertManualSubscription($accountId, (string)$plan['ma_goi'], $effectiveDays, $actorId);
            $actionName = ($oldExpiry !== null || $mode === 'extend') ? 'VIP_MANUAL_EXTEND' : 'VIP_MANUAL_GRANT';

            $meta = array_filter([
                'result' => 'success',
                'reason' => $reason,
                'request_id' => $requestId,
            ], static fn ($v) => $v !== null && $v !== '');

            (new AuditLogRepository($pdo))->record($actorId, $actionName, (string)$created['ma_dang_ky'], [
                'accountId' => $accountId,
                'accountEmail' => $account['email'] ?? null,
                'planCode' => $plan['ma_goi'],
                'planName' => $plan['name'],
                'durationDays' => $effectiveDays,
                'oldExpiry' => $oldExpiry,
                'newExpiry' => $created['ngay_het_han'],
                'reason' => $reason,
            ], $meta);

            return [
                'ok' => true,
                'action' => $actionName,
                'subscription' => $created,
                'oldExpiry' => $oldExpiry,
                'newExpiry' => $created['ngay_het_han'],
            ];
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function revokeSubscription(string $actorId, string $subscriptionCode, array $body, ?string $requestId = null): array
    {
        $code = trim($subscriptionCode);
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';
        if ($code === '' || strlen($code) > 120 || !preg_match('/^[A-Za-z0-9_-]+$/', $code)) {
            throw new BadRequestException('Mã đăng ký PRE không hợp lệ');
        }
        $reasonLen = mb_strlen($reason);
        if ($reasonLen < 5 || $reasonLen > 500) {
            throw new BadRequestException('Lý do thu hồi PRE phải từ 5 đến 500 ký tự');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $code, $reason, $requestId): array {
            $repo = new BillingAdminRepository($pdo);
            $targetAccountId = $repo->findSubscriptionAccountId($code);
            if ($targetAccountId === null) {
                throw new NotFoundException('Không tìm thấy đăng ký PRE');
            }

            UnitOfWork::acquireAdvisoryLock($pdo, 20261203, UnitOfWork::hashUuidToInt($targetAccountId));
            $sub = $repo->findSubscriptionForUpdate($code);
            if ($sub === null) {
                throw new NotFoundException('Không tìm thấy đăng ký PRE');
            }
            if ($sub['trang_thai'] !== 'active') {
                throw new BadRequestException('Chỉ có thể thu hồi đăng ký PRE đang ở trạng thái hoạt động');
            }

            $updated = $repo->markSubscriptionRevoked($code);
            $meta = array_filter([
                'result' => 'success',
                'reason' => $reason,
                'request_id' => $requestId,
            ], static fn ($v) => $v !== null && $v !== '');

            (new AuditLogRepository($pdo))->record($actorId, 'VIP_MANUAL_REVOKE', $code, [
                'accountId' => $sub['ma_tai_khoan'],
                'planCode' => $sub['ma_goi'],
                'oldStatus' => $sub['trang_thai'],
                'newStatus' => 'revoked',
                'oldExpiry' => $sub['ngay_het_han'],
                'reason' => $reason,
            ], $meta);

            return [
                'ok' => true,
                'subscription' => $updated,
                'note' => 'Đã thu hồi quyền PRE thủ công. Thao tác này không tự động hoàn tiền giao dịch.',
            ];
        });
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function reporting(array $query): array
    {
        $days = self::dayWindow($query['days'] ?? 90);
        [$start, $end] = self::parseDateRange($query);
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $daily = $repo->revenueByPeriod('YYYY-MM-DD', $days, $start, $end);
        $monthly = $repo->revenueByPeriod('YYYY-MM', $days, $start, $end);
        $summary = $repo->revenueSummary($days, $start, $end);
        $conversion = $repo->conversion($start, $end);

        return [
            'timezone' => 'Asia/Ho_Chi_Minh',
            'range' => [
                'days' => ($start === '' && $end === '') ? $days : null,
                'start' => $start !== '' ? $start : null,
                'end' => $end !== '' ? $end : null,
            ],
            'summary' => $summary,
            'daily' => $daily,
            'monthly' => $monthly,
            'byDay' => $daily,
            'byMonth' => $monthly,
            'conversion' => $conversion,
            'conversionFormula' => $conversion['formula'] ?? '',
            'note' => self::NOTES['reporting'],
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{0: string, 1: string}
     */
    private static function parseDateRange(array $query): array
    {
        $start = Guards::optionalString($query['start'] ?? null, 32);
        $end = Guards::optionalString($query['end'] ?? null, 32);
        if (
            ($start !== '' && !Guards::isIsoDate($start))
            || ($end !== '' && !Guards::isIsoDate($end))
            || ($start !== '' && $end !== '' && $start > $end)
        ) {
            throw new BadRequestException('Khoảng ngày không hợp lệ');
        }
        return [$start, $end];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, stalePending: array<int, array<string, mixed>>, requiresProviderConnection: bool, checkedAt: string, note: string}
     */
    public function reconciliation(?string $actorId = null): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new BillingAdminRepository($pdo);
        $items = $repo->stalePendingTransactions();
        if ($actorId !== null && $actorId !== '') {
            (new AuditLogRepository($pdo))->record($actorId, 'VIP_TRANSACTION_RECONCILE_CHECK', null, [
                'stalePendingCount' => count($items),
            ]);
        }
        return [
            'items' => $items,
            'stalePending' => $items,
            'requiresProviderConnection' => true,
            'checkedAt' => gmdate('Y-m-d\TH:i:s.000\Z'),
            'note' => self::NOTES['reconciliation'],
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, simulation: bool, notice: string}
     */
    public function demoTransactions(): array
    {
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->demoTransactions(),
            'simulation' => true,
            'notice' => 'Danh sách giao dịch mô phỏng từ học sinh. Không cộng vào doanh thu thật.',
        ];
    }

    private static function dayWindow(mixed $raw): int
    {
        $num = (int)($raw ?: 90);
        return max(1, min(365, $num));
    }
}
