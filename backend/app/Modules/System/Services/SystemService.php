<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * SystemService — Business logic for QTV system overview, audit logs + CSV export, settings, and deletion requests.
 */
final class SystemService
{
    public const APPLIED_SETTINGS = [
        'minimum_password_length',
        'session_idle_minutes',
        'ai_enabled',
    ];

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function overview(array $query = []): array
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
        return (new SystemRepository(DatabaseConnection::getInstance()))->overview($start, $end);
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function audit(array $query): array
    {
        $filter = self::parseAuditFilter($query);
        $page = max(1, (int)($query['page'] ?? 1));
        $limit = min(100, max(1, (int)($query['limit'] ?? 30)));
        return (new SystemRepository(DatabaseConnection::getInstance()))->listAudit($filter, $page, $limit);
    }

    /**
     * @param array<string, mixed> $query
     */
    public function auditCsv(array $query): string
    {
        $filter = self::parseAuditFilter($query);
        $rows = (new SystemRepository(DatabaseConnection::getInstance()))->listAuditForCsv($filter, 10000);

        $escape = static function (mixed $val): string {
            $str = (string)($val ?? '');
            if (preg_match('/^[=+\-@]/', $str)) {
                $str = "'" . $str;
            }
            if (str_contains($str, ',') || str_contains($str, '"') || str_contains($str, "\n") || str_contains($str, "\r")) {
                return '"' . str_replace('"', '""', $str) . '"';
            }
            return $str;
        };

        $lines = ['id,actor_email,action,target_id,details,created_at'];
        foreach ($rows as $r) {
            $details = is_string($r['details']) ? $r['details'] : json_encode($r['details'] ?? new \stdClass());
            $ts = strtotime((string)$r['created_at']);
            $iso = $ts !== false ? gmdate('Y-m-d\TH:i:s.000\Z', $ts) : (string)$r['created_at'];
            $lines[] = implode(',', [
                $escape($r['id']),
                $escape($r['actor_email']),
                $escape($r['action']),
                $escape($r['target_id']),
                $escape($details),
                $escape($iso),
            ]);
        }

        return implode("\n", $lines);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, notice: string}
     */
    public function deletionRequests(): array
    {
        $items = (new SystemRepository(DatabaseConnection::getInstance()))->listDeletionRequests();
        return [
            'items' => $items,
            'notice' => 'Chỉ theo dõi và phân loại (đang xem xét / từ chối). Chưa triển khai xóa hoặc ẩn danh dữ liệu cá nhân.',
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, note: string}
     */
    public function listSettings(): array
    {
        $items = (new SystemRepository(DatabaseConnection::getInstance()))->listSettings();
        return [
            'items' => $items,
            'note' => 'Các tham số ai_enabled, minimum_password_length và session_idle_minutes được áp dụng trực tiếp trên máy chủ.',
        ];
    }

    /**
     * @return array{ok: bool, key: string, value: mixed, applied: bool}
     */
    public function updateSetting(string $actorId, string $key, mixed $value, ?string $requestId = null): array
    {
        $valid = match ($key) {
            'ai_enabled' => is_bool($value),
            'minimum_password_length' => is_int($value) && $value >= 8 && $value <= 128,
            'session_idle_minutes' => is_int($value) && $value >= 5 && $value <= 240,
            default => false,
        };

        if (!$valid) {
            throw new BadRequestException('Tham số hoặc giá trị không hợp lệ');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $key, $value, $requestId): void {
            $repo = new SystemRepository($pdo);
            $oldVal = $repo->getSettingForUpdate($key);
            $repo->upsertSetting($key, $value, $actorId);
            (new AuditLogRepository($pdo))->record(
                $actorId,
                'SYSTEM_SETTING_UPDATE',
                $key,
                [
                    'old' => $oldVal,
                    'new' => $value,
                ],
                [
                    'result' => 'success',
                    'request_id' => $requestId,
                ]
            );
        });

        return [
            'ok' => true,
            'key' => $key,
            'value' => $value,
            'applied' => in_array($key, self::APPLIED_SETTINGS, true),
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{ok: bool, status: string}
     */
    public function reviewDeletion(string $actorId, string $id, array $body, ?string $requestId = null): array
    {
        $status = $body['status'] ?? null;
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';

        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID) || !in_array($status, ['in_review', 'rejected'], true)) {
            throw new BadRequestException('Chỉ cho phép đánh dấu đang xem xét hoặc từ chối; không giả lập xóa dữ liệu');
        }
        if (mb_strlen($reason) < 5) {
            throw new BadRequestException('Cần lý do ít nhất 5 ký tự');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $id, $status, $reason, $requestId): void {
            $repo = new SystemRepository($pdo);
            $row = $repo->findDeletionRequestForUpdate($id);
            if ($row === null) {
                throw new NotFoundException('Không tìm thấy yêu cầu');
            }
            if (!in_array($row['status'], ['new', 'in_review'], true)) {
                throw new BadRequestException('Yêu cầu đã kết thúc');
            }
            $repo->updateDeletionRequestStatus($id, (string)$status, $actorId, $reason);
            (new AuditLogRepository($pdo))->record(
                $actorId,
                'DATA_DELETION_REVIEW',
                $id,
                [
                    'oldStatus' => $row['status'],
                    'newStatus' => $status,
                    'accountId' => $row['account_id'],
                ],
                [
                    'result' => 'success',
                    'reason' => $reason,
                    'request_id' => $requestId,
                ]
            );
        });

        return ['ok' => true, 'status' => (string)$status];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{actor: string, action: string, target: string, start: string, end: string}
     */
    public static function parseAuditFilter(array $query): array
    {
        $filter = [
            'actor' => Guards::optionalString($query['actor'] ?? null),
            'action' => Guards::optionalString($query['action'] ?? null),
            'target' => Guards::optionalString($query['target'] ?? null),
            'start' => Guards::optionalString($query['start'] ?? null, 32),
            'end' => Guards::optionalString($query['end'] ?? null, 32),
        ];
        if (
            ($filter['start'] !== '' && !Guards::isIsoDate($filter['start']))
            || ($filter['end'] !== '' && !Guards::isIsoDate($filter['end']))
            || ($filter['start'] !== '' && $filter['end'] !== '' && $filter['start'] > $filter['end'])
        ) {
            throw new BadRequestException('Khoảng ngày không hợp lệ');
        }
        return $filter;
    }
}
