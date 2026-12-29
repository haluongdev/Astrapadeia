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
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * BillingAdminService — QTV-side VIP/PRE plan management, transactions, reconciliation, and revenue reports.
 * Exact port of `backend/src/modules/billing/admin/billing-admin.service.ts`.
 */
final class BillingAdminService
{
    public const TRANSACTION_STATUSES = ['pending', 'paid', 'failed', 'cancelled', 'refunded'];
    public const DETAILED_TRANSACTION_STATUSES = ['pending', 'paid', 'failed', 'cancelled', 'refunded', 'simulated'];
    public const MAX_PLAN_DURATION_DAYS = 3650;

    public const NOTES = [
        'transactions' => 'Chỉ hiển thị giao dịch được ghi nhận từ cổng thanh toán đã xác minh. Chưa cấu hình cổng thanh toán.',
        'report' => 'Doanh thu chỉ từ giao dịch paid có chứng từ; chưa kết nối cổng thanh toán, dữ liệu có thể trống.',
        'detailed' => 'Đối soát trạng thái từ dữ liệu đã ghi nhận. Chưa kết nối cổng thanh toán để tự truy vấn lại.',
        'reconciliation' => 'Danh sách cần đối soát từ cổng thanh toán; hệ thống chưa tự xác nhận thay nhà cung cấp.',
        'reporting' => 'Doanh thu chỉ tính bản ghi paid (không gồm giao dịch demo). Tỷ lệ chuyển đổi PRE đồng bộ trực tiếp từ dang_ky_pre đang hoạt động.',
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
     * @return array{plan: array<string, mixed>, items: array<int, array<string, mixed>>}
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
        ];
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function subscriptions(array $query): array
    {
        $status = trim((string)($query['status'] ?? ''));
        if ($status !== '' && !in_array($status, ['active', 'expired', 'revoked', 'refunded'], true)) {
            throw new BadRequestException('Trạng thái đăng ký PRE không hợp lệ');
        }
        $q = mb_substr(trim((string)($query['q'] ?? '')), 0, 120);
        $pagination = Guards::parsePagination($query['page'] ?? 1, $query['limit'] ?? 20, [
            'defaultLimit' => 20,
            'maxLimit' => 100,
        ]);

        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        return $repo->listSubscriptions($status, $q, $pagination['page'], $pagination['limit']);
    }

    /**
     * QTV manual VIP/PRE grant or extension (`vip.transactions`).
     * Uses `VipEntitlementService::activateOrExtendSubscription(..., 'cap_tay')` to maintain a single active row.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function manualGrantSubscription(string $actorId, array $body): array
    {
        $rawTarget = trim((string)($body['accountId'] ?? $body['email'] ?? $body['identifier'] ?? ''));
        $planCode = trim((string)($body['planCode'] ?? $body['planId'] ?? ''));
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';
        $hasCustomDays = array_key_exists('durationDays', $body) && $body['durationDays'] !== null && $body['durationDays'] !== '';

        if ($rawTarget === '' || mb_strlen($rawTarget) > 150) {
            throw new BadRequestException('Vui lòng chọn hoặc nhập email / UUID tài khoản học sinh');
        }
        if ($planCode === '' || mb_strlen($planCode) > 120) {
            throw new BadRequestException('Vui lòng chọn gói PRE hợp lệ');
        }
        if (mb_strlen($reason) < 5 || mb_strlen($reason) > 500) {
            throw new BadRequestException('Cần nhập lý do cấp/gia hạn VIP (5–500 ký tự)');
        }

        $customDays = null;
        if ($hasCustomDays) {
            if (is_int($body['durationDays'])) {
                $customDays = $body['durationDays'];
            } elseif (is_string($body['durationDays']) && preg_match('/^\d+$/', trim($body['durationDays']))) {
                $customDays = (int)trim($body['durationDays']);
            } else {
                throw new BadRequestException('Số ngày gia hạn phải là số nguyên từ 1 đến ' . self::MAX_PLAN_DURATION_DAYS);
            }
            if ($customDays < 1 || $customDays > self::MAX_PLAN_DURATION_DAYS) {
                throw new BadRequestException('Số ngày gia hạn phải nằm trong khoảng 1–' . self::MAX_PLAN_DURATION_DAYS);
            }
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $rawTarget, $planCode, $customDays, $reason): array {
            $repo = new BillingAdminRepository($pdo);
            $account = $repo->findStudentAccountForManualVip($rawTarget);
            if ($account === null) {
                throw new NotFoundException('Không tìm thấy tài khoản tương ứng');
            }
            if ($account['status'] !== 'active') {
                throw new BadRequestException('Chỉ có thể cấp/gia hạn VIP cho tài khoản đang hoạt động (active)');
            }
            if (!$account['is_student']) {
                throw new BadRequestException('Chỉ tài khoản học sinh (student) mới được cấp gói PRE/VIP');
            }

            $plan = VipEntitlementService::resolvePlan($pdo, $planCode, false);
            if ($plan === null) {
                throw new NotFoundException('Không tìm thấy gói PRE trong danh mục');
            }

            $effectiveDays = $customDays ?? $plan['so_ngay'];
            $sub = VipEntitlementService::activateOrExtendSubscription(
                $pdo,
                $account['id'],
                $plan['ma_goi'],
                $effectiveDays,
                'cap_tay',
                null
            );
            $repo->stampManualGrantActor($sub['ma_dang_ky'], $actorId);

            (new AuditLogRepository($pdo))->record($actorId, 'VIP_MANUAL_GRANT', $sub['ma_dang_ky'], [
                'accountId' => $account['id'],
                'accountEmail' => $account['email'],
                'accountName' => $account['full_name'],
                'planCode' => $plan['ma_goi'],
                'planName' => $plan['ten_goi'],
                'durationDays' => $effectiveDays,
                'isRenewal' => $sub['isRenewal'],
                'expiresAt' => $sub['expiresAt'],
                'reason' => $reason,
            ]);

            return [
                'ok' => true,
                'subscription' => array_merge($sub, [
                    'account_id' => $account['id'],
                    'plan_name' => $plan['ten_goi'],
                    'status' => 'active',
                    'nguon_kich_hoat' => 'cap_tay',
                    'duration_days_applied' => $effectiveDays,
                ]),
                'account' => [
                    'id' => $account['id'],
                    'email' => $account['email'],
                    'fullName' => $account['full_name'],
                ],
            ];
        });
    }

    /**
     * QTV revokes an active VIP/PRE subscription (`dang_ky_pre.trang_thai = 'revoked'`).
     * Immediately downgrades the student to Free while preserving all study/exam/mistake history.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function revokeSubscription(string $actorId, string $subscriptionId, array $body): array
    {
        $cleanId = trim($subscriptionId);
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';

        if ($cleanId === '' || mb_strlen($cleanId) > 120) {
            throw new BadRequestException('Mã đăng ký PRE không hợp lệ');
        }
        if (mb_strlen($reason) < 5 || mb_strlen($reason) > 500) {
            throw new BadRequestException('Cần nhập lý do thu hồi VIP (5–500 ký tự)');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $cleanId, $reason): array {
            $repo = new BillingAdminRepository($pdo);
            $existing = $repo->findSubscriptionForUpdate($cleanId);
            if ($existing === null) {
                throw new NotFoundException('Không tìm thấy bản ghi đăng ký PRE');
            }
            if ((string)$existing['trang_thai'] !== 'active') {
                throw new ConflictException('Chỉ có thể thu hồi gói PRE đang ở trạng thái hoạt động (active)');
            }

            $accountId = (string)$existing['ma_tai_khoan'];
            UnitOfWork::acquireAdvisoryLock($pdo, 20261203, UnitOfWork::hashUuidToInt($accountId));

            $revoked = $repo->markSubscriptionRevoked($cleanId);
            (new AuditLogRepository($pdo))->record($actorId, 'VIP_SUBSCRIPTION_REVOKED', $cleanId, [
                'accountId' => $accountId,
                'accountEmail' => $existing['email'],
                'accountName' => $existing['full_name'],
                'planCode' => $existing['ma_goi'],
                'previousStatus' => $existing['trang_thai'],
                'previousExpiresAt' => $existing['ngay_het_han'],
                'reason' => $reason,
            ]);

            return [
                'ok' => true,
                'subscription' => $revoked,
            ];
        });
    }

    /**
     * @return array{item: array<string, mixed>}
     */
    public function transactionDetail(string $id): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID giao dịch không hợp lệ');
        }
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $row = $repo->findTransactionDetail($id);
        if ($row === null) {
            throw new NotFoundException('Không tìm thấy giao dịch');
        }
        return ['item' => $row];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, providerConfigured: bool, note: string}
     */
    public function transactionsDetailed(array $query): array
    {
        $status = trim((string)($query['status'] ?? ''));
        if ($status !== '' && !in_array($status, self::DETAILED_TRANSACTION_STATUSES, true)) {
            throw new BadRequestException('Bộ lọc trạng thái không hợp lệ');
        }
        $account = mb_substr(trim((string)($query['account'] ?? '')), 0, 120);
        $days = self::dayWindow($query['days'] ?? 90);
        $pagination = Guards::parsePagination($query['page'] ?? 1, $query['limit'] ?? 50, [
            'defaultLimit' => 50,
            'maxLimit' => 100,
        ]);

        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $data = $repo->transactionsDetailed($status, $account, $days, $pagination['page'], $pagination['limit']);
        return [
            'items' => $data['items'],
            'total' => $data['total'],
            'page' => $data['page'],
            'limit' => $data['limit'],
            'providerConfigured' => false,
            'note' => self::NOTES['detailed'],
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, stalePending: array<int, array<string, mixed>>, requiresProviderConnection: bool, checkedAt: string, note: string}
     */
    public function reconciliation(?string $actorId = null, bool $recordAudit = false): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new BillingAdminRepository($pdo);
        $items = $repo->stalePendingTransactions();
        if ($recordAudit && $actorId !== null && $actorId !== '') {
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
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function reporting(array $query): array
    {
        $days = self::dayWindow($query['days'] ?? 90);
        $repo = new BillingAdminRepository(DatabaseConnection::getInstance());
        $daily = $repo->revenueByPeriod('YYYY-MM-DD', $days);
        $monthly = $repo->revenueByPeriod('YYYY-MM', $days);
        $conversion = $repo->conversion();
        $summary = $repo->revenueSummary($days);

        return [
            'daily' => $daily,
            'monthly' => $monthly,
            'byDay' => $daily,
            'byMonth' => $monthly,
            'conversion' => $conversion,
            'summary' => $summary,
            'note' => self::NOTES['reporting'],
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
