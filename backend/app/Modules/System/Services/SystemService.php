<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * SystemService — Business logic for QTV system overview, audit logs + CSV export, settings, and deletion requests.
 */
final class SystemService
{
    public const APPLIED_SETTINGS = [
        'registration_enabled',
        'minimum_password_length',
        'session_idle_minutes',
        'ai_enabled',
        'vip_sales_enabled',
        'free_practice_daily_limit',
        'free_mistake_book_limit',
        'free_ai_daily_limit',
        'vip_ai_daily_limit',
    ];

    public const SETTING_META = [
        'registration_enabled' => [
            'group' => 'registration',
            'description' => 'Cho phép học sinh tự đăng ký tài khoản mới',
            'defaultValue' => true,
        ],
        'minimum_password_length' => [
            'group' => 'security',
            'description' => 'Độ dài mật khẩu tối thiểu (8–128 ký tự)',
            'defaultValue' => 8,
        ],
        'session_idle_minutes' => [
            'group' => 'security',
            'description' => 'Thời gian tự hết hạn phiên khi không hoạt động (5–240 phút)',
            'defaultValue' => 30,
        ],
        'ai_enabled' => [
            'group' => 'ai',
            'description' => 'Bật/tắt chức năng Trợ lý AI toàn hệ thống',
            'defaultValue' => true,
        ],
        'vip_sales_enabled' => [
            'group' => 'billing',
            'description' => 'Cho phép mở bán và khởi tạo giao dịch nâng cấp gói PRE/VIP',
            'defaultValue' => true,
        ],
        'free_practice_daily_limit' => [
            'group' => 'quotas',
            'description' => 'Hạn mức câu hỏi luyện tập mỗi ngày của gói Miễn phí (1–500 câu)',
            'defaultValue' => 30,
        ],
        'free_mistake_book_limit' => [
            'group' => 'quotas',
            'description' => 'Số câu sai lưu tối đa trong Sổ câu sai gói Miễn phí (1–1000 câu)',
            'defaultValue' => 50,
        ],
        'free_ai_daily_limit' => [
            'group' => 'quotas',
            'description' => 'Hạn mức lượt hỏi Trợ lý AI mỗi ngày của gói Miễn phí (1–200 lượt)',
            'defaultValue' => 10,
        ],
        'vip_ai_daily_limit' => [
            'group' => 'quotas',
            'description' => 'Hạn mức lượt hỏi Trợ lý AI mỗi ngày của gói PRE/VIP (1–500 lượt)',
            'defaultValue' => 50,
        ],
    ];

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function overview(array $query = []): array
    {
        $range = self::parseOverviewRange($query);
        return (new SystemRepository(DatabaseConnection::getInstance()))->overview($range);
    }

    /**
     * @param array<string, mixed> $query
     * @return array{start: string, end: string, days: int, timezone: string, filtered: bool}
     */
    public static function parseOverviewRange(array $query): array
    {
        $tz = new \DateTimeZone('Asia/Ho_Chi_Minh');
        $today = (new \DateTimeImmutable('now', $tz))->format('Y-m-d');

        $hasDays = array_key_exists('days', $query) && $query['days'] !== '' && $query['days'] !== null;
        $rawStart = $query['start'] ?? null;
        $rawEnd = $query['end'] ?? null;
        $hasStart = $rawStart !== null && $rawStart !== '';
        $hasEnd = $rawEnd !== null && $rawEnd !== '';

        $days = 30;
        if ($hasDays) {
            $rawDays = $query['days'];
            if (is_int($rawDays)) {
                $parsedDays = $rawDays;
            } elseif (is_string($rawDays) && preg_match('/^\d+$/', trim($rawDays))) {
                $parsedDays = (int)trim($rawDays);
            } else {
                throw new BadRequestException('Tham số days phải là số nguyên từ 7 đến 365');
            }
            if ($parsedDays < 7 || $parsedDays > 365) {
                throw new BadRequestException('Tham số days phải nằm trong khoảng 7 đến 365');
            }
            $days = $parsedDays;
        }

        if ($hasStart || $hasEnd) {
            if (!$hasStart) {
                throw new BadRequestException('Cần cung cấp ngày bắt đầu khi lọc theo ngày kết thúc');
            }
            if (!Guards::isIsoDate($rawStart)) {
                throw new BadRequestException('Ngày bắt đầu không đúng định dạng YYYY-MM-DD');
            }
            $start = (string)$rawStart;
            if ($hasEnd) {
                if (!Guards::isIsoDate($rawEnd)) {
                    throw new BadRequestException('Ngày kết thúc không đúng định dạng YYYY-MM-DD');
                }
                $end = (string)$rawEnd;
            } else {
                $end = $today;
            }

            if ($start > $end) {
                throw new BadRequestException('Khoảng ngày không hợp lệ');
            }

            $startDt = new \DateTimeImmutable($start, $tz);
            $endDt = new \DateTimeImmutable($end, $tz);
            $spanDays = (int)$startDt->diff($endDt)->days + 1;
            if ($spanDays > 365) {
                throw new BadRequestException('Khoảng thời gian tối đa là 365 ngày');
            }

            return [
                'start' => $start,
                'end' => $end,
                'days' => $spanDays,
                'timezone' => 'Asia/Ho_Chi_Minh',
                'filtered' => true,
            ];
        }

        $endDt = new \DateTimeImmutable($today, $tz);
        $startDt = $endDt->modify('-' . ($days - 1) . ' days');

        return [
            'start' => $startDt->format('Y-m-d'),
            'end' => $endDt->format('Y-m-d'),
            'days' => $days,
            'timezone' => 'Asia/Ho_Chi_Minh',
            'filtered' => $hasDays,
        ];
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

        $lines = ['id,actor_email,action,target_id,details,created_at,actor_name'];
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
                $escape($r['actor_name'] ?? ''),
            ]);
        }

        return implode("\n", $lines);
    }

    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, int>, notice: string}
     */
    public function deletionRequests(array $query = []): array
    {
        $status = Guards::optionalString($query['status'] ?? null, 20);
        if ($status !== '' && !in_array($status, ['new', 'in_review', 'done', 'rejected'], true)) {
            throw new BadRequestException('Trạng thái lọc không hợp lệ');
        }
        $q = Guards::optionalString($query['q'] ?? null, 120);
        $start = Guards::optionalString($query['start'] ?? null, 32);
        $end = Guards::optionalString($query['end'] ?? null, 32);
        if (
            ($start !== '' && !Guards::isIsoDate($start))
            || ($end !== '' && !Guards::isIsoDate($end))
            || ($start !== '' && $end !== '' && $start > $end)
        ) {
            throw new BadRequestException('Khoảng ngày không hợp lệ');
        }
        $pagination = Guards::parsePagination($query['page'] ?? 1, $query['limit'] ?? 20, [
            'defaultLimit' => 20,
            'maxLimit' => 100,
        ]);

        $data = (new SystemRepository(DatabaseConnection::getInstance()))->listDeletionRequests(
            $status,
            $q,
            $start,
            $end,
            $pagination['page'],
            $pagination['limit']
        );

        return array_merge($data, [
            'notice' => 'Chỉ theo dõi và đánh dấu đang xem xét / từ chối. Chưa triển khai xóa hoặc ẩn danh dữ liệu cá nhân (done bị khóa).',
        ]);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, history: array<int, array<string, mixed>>, note: string}
     */
    public function listSettings(): array
    {
        $repo = new SystemRepository(DatabaseConnection::getInstance());
        $raw = array_values(array_filter(
            $repo->listSettings(),
            static fn(array $r): bool => ($r['key'] ?? '') !== 'ai_api_key'
        ));
        $items = array_map(static function (array $r): array {
            $k = (string)($r['key'] ?? '');
            $meta = self::SETTING_META[$k] ?? [
                'group' => 'general',
                'description' => $k,
                'defaultValue' => null,
            ];
            return array_merge($r, [
                'group' => $meta['group'],
                'description' => $meta['description'],
                'defaultValue' => $meta['defaultValue'],
                'applied' => in_array($k, self::APPLIED_SETTINGS, true),
            ]);
        }, $raw);

        return [
            'items' => $items,
            'history' => $repo->listSettingsHistory(30),
            'note' => 'Toàn bộ các tham số hệ thống, cờ đăng ký/mở bán PRE và hạn mức luyện tập/AI đều được áp dụng trực tiếp trên máy chủ.',
        ];
    }

    /**
     * @return array{ok: bool, key: string, value: mixed, applied: bool}
     */
    public function updateSetting(string $actorId, string $key, mixed $value): array
    {
        $valid = match ($key) {
            'registration_enabled', 'ai_enabled', 'vip_sales_enabled' => is_bool($value),
            'minimum_password_length' => is_int($value) && $value >= 8 && $value <= 128,
            'session_idle_minutes' => is_int($value) && $value >= 5 && $value <= 240,
            'free_practice_daily_limit' => is_int($value) && $value >= 1 && $value <= 500,
            'free_mistake_book_limit' => is_int($value) && $value >= 1 && $value <= 1000,
            'free_ai_daily_limit' => is_int($value) && $value >= 1 && $value <= 200,
            'vip_ai_daily_limit' => is_int($value) && $value >= 1 && $value <= 500,
            default => false,
        };

        if (!$valid) {
            throw new BadRequestException('Tham số hoặc giá trị không hợp lệ');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $key, $value): void {
            $repo = new SystemRepository($pdo);
            $oldVal = $repo->getSettingForUpdate($key);
            $repo->upsertSetting($key, $value, $actorId);
            if ($key === 'free_practice_daily_limit' && is_int($value)) {
                $repo->syncFreeQuotaBenefit('luyen_tap_cau_ngay', $value, $actorId);
            } elseif ($key === 'free_mistake_book_limit' && is_int($value)) {
                $repo->syncFreeQuotaBenefit('so_cau_sai_toi_da', $value, $actorId);
            }
            (new AuditLogRepository($pdo))->record($actorId, 'SYSTEM_SETTING_UPDATE', $key, [
                'old' => $oldVal,
                'new' => $value,
            ]);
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
     * @return array{ok: bool, status: string, reviewNote: string}
     */
    public function reviewDeletion(string $actorId, string $id, array $body): array
    {
        $status = $body['status'] ?? null;
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';

        if (!ScholyxFormat::matches($id, ScholyxFormat::UUID) || !in_array($status, ['in_review', 'rejected'], true)) {
            throw new BadRequestException('Chỉ cho phép đánh dấu đang xem xét hoặc từ chối; không giả lập xóa dữ liệu');
        }
        if (mb_strlen($reason) < 5) {
            throw new BadRequestException('Cần lý do ít nhất 5 ký tự');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $id, $status, $reason): void {
            $repo = new SystemRepository($pdo);
            $row = $repo->findDeletionRequestForUpdate($id);
            if ($row === null) {
                throw new NotFoundException('Không tìm thấy yêu cầu');
            }
            if (!in_array($row['status'], ['new', 'in_review'], true)) {
                throw new BadRequestException('Yêu cầu đã kết thúc');
            }
            $repo->updateDeletionRequestStatus($id, (string)$status, $actorId, $reason);
            if (!empty($row['account_id'])) {
                $notifTitle = $status === 'rejected'
                    ? 'Yêu cầu xóa dữ liệu đã bị từ chối'
                    : 'Yêu cầu xóa dữ liệu đang được xem xét';
                $notifDesc = ($status === 'rejected' ? 'Lý do từ chối: ' : 'Ghi chú từ QTV: ') . mb_substr($reason, 0, 220);
                $repo->insertNotification(
                    (string)$row['account_id'],
                    'he_thong',
                    $notifTitle,
                    $notifDesc,
                    'profile-settings'
                );
            }
            (new AuditLogRepository($pdo))->record($actorId, 'DATA_DELETION_REVIEW', $id, [
                'oldStatus' => $row['status'],
                'newStatus' => $status,
                'reason' => $reason,
                'accountId' => $row['account_id'],
            ]);
        });

        return ['ok' => true, 'status' => (string)$status, 'reviewNote' => $reason];
    }

    /**
     * @param array<string, mixed> $query
     * @return array{actor: string, action: string, target: string, result: string, start: string, end: string}
     */
    public static function parseAuditFilter(array $query): array
    {
        $filter = [
            'actor' => Guards::optionalString($query['actor'] ?? null),
            'action' => Guards::optionalString($query['action'] ?? null),
            'target' => Guards::optionalString($query['target'] ?? null),
            'result' => Guards::optionalString($query['result'] ?? null, 30),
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

    /**
     * @return array{items: array<int, array<string, mixed>>, unreadCount: int}
     */
    public function listNotifications(string $actorId): array
    {
        $rows = (new SystemRepository(DatabaseConnection::getInstance()))->listNotifications($actorId, 30);
        $unreadCount = 0;
        $items = [];
        foreach ($rows as $r) {
            $daDoc = (bool)($r['da_doc'] ?? false);
            if (!$daDoc) {
                $unreadCount++;
            }
            $items[] = [
                'id' => (string)$r['ma_thong_bao'],
                'type' => (string)$r['loai'],
                'title' => (string)$r['tieu_de'],
                'desc' => (string)($r['noi_dung'] ?? ''),
                'actionScreen' => $r['lien_ket'] ?: 'home',
                'unread' => !$daDoc,
                'createdAt' => (string)$r['created_at'],
            ];
        }

        return [
            'items' => $items,
            'unreadCount' => $unreadCount,
        ];
    }

    /**
     * @return array{ok: bool, updated: int}
     */
    public function markNotificationRead(string $actorId, string $id): array
    {
        $targetId = null;
        if ($id !== 'all') {
            if (!ctype_digit($id)) {
                throw new BadRequestException('Mã thông báo không hợp lệ');
            }
            $targetId = (int)$id;
        }

        $updated = (new SystemRepository(DatabaseConnection::getInstance()))->markNotificationRead($actorId, $targetId);
        return ['ok' => true, 'updated' => $updated];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, isStaff: bool}
     */
    public function listFeedback(string $actorId): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new SystemRepository($pdo);
        $canManage = (new AccountRepository($pdo))->hasPermission($actorId, 'feedback.manage');
        $rows = $repo->listFeedback($canManage ? null : $actorId, 100);
        return [
            'items' => array_map([self::class, 'mapFeedbackRow'], $rows),
            'isStaff' => $canManage,
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{ok: bool, item: array<string, mixed>}
     */
    public function createFeedback(string $actorId, array $body): array
    {
        $rawType = (string)($body['type'] ?? $body['loai'] ?? 'general');
        $loai = match ($rawType) {
            'lesson_error', 'loi_bai_giang' => 'loi_bai_giang',
            'question_error', 'loi_cau_hoi' => 'loi_cau_hoi',
            'answer_error', 'loi_dap_an' => 'loi_dap_an',
            'support', 'ho_tro' => 'ho_tro',
            default => 'gop_y',
        };
        $content = trim((string)($body['content'] ?? $body['mo_ta'] ?? ''));
        if (mb_strlen($content) < 3) {
            throw new BadRequestException('Nội dung góp ý phải có ít nhất 3 ký tự');
        }
        $questionId = isset($body['questionId']) && is_string($body['questionId']) ? trim($body['questionId']) : '';
        $lessonId = isset($body['lessonId']) && is_string($body['lessonId']) ? trim($body['lessonId']) : '';
        $examId = isset($body['examId']) && is_string($body['examId']) ? trim($body['examId']) : '';
        $relatedId = isset($body['relatedId']) && trim((string)$body['relatedId']) !== ''
            ? trim((string)$body['relatedId'])
            : ($questionId !== ''
                ? $questionId
                : ($lessonId !== ''
                    ? $lessonId
                    : ($examId !== '' ? $examId : trim((string)($body['doi_tuong'] ?? '')))));

        if ($loai === 'gop_y') {
            if ($questionId !== '' || $examId !== '') {
                $loai = 'loi_cau_hoi';
            } elseif ($lessonId !== '') {
                $loai = 'loi_bai_giang';
            }
        }

        $storedContent = $content;
        if ($questionId !== '' && $examId !== '' && !str_contains($storedContent, $examId)) {
            $storedContent = "[Đề: {$examId}] {$storedContent}";
        }

        $inserted = [];
        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $loai, $relatedId, $questionId, $lessonId, $examId, $storedContent, &$inserted): void {
            $repo = new SystemRepository($pdo);
            $inserted = $repo->insertFeedback($actorId, $loai, $relatedId !== '' ? $relatedId : null, $storedContent);
            (new AuditLogRepository($pdo))->record($actorId, 'FEEDBACK_SUBMIT', (string)($inserted['ma_phan_hoi'] ?? ''), array_filter([
                'loai' => $loai,
                'doi_tuong' => $relatedId !== '' ? $relatedId : null,
                'questionId' => $questionId !== '' ? $questionId : null,
                'lessonId' => $lessonId !== '' ? $lessonId : null,
                'examId' => $examId !== '' ? $examId : null,
            ], static fn (mixed $v): bool => $v !== null));
        });

        return [
            'ok' => true,
            'item' => self::mapFeedbackRow($inserted),
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array{ok: bool, id: string, status: string, response: string}
     */
    public function replyFeedback(string $actorId, string $feedbackId, array $body): array
    {
        if (!ctype_digit($feedbackId)) {
            throw new BadRequestException('Mã phản hồi không hợp lệ');
        }
        $pdoRead = DatabaseConnection::getInstance();
        if (!(new AccountRepository($pdoRead))->hasPermission($actorId, 'feedback.manage')) {
            throw new ForbiddenException('Không có quyền xử lý phản hồi (cần quyền feedback.manage)');
        }

        $response = trim((string)($body['response'] ?? $body['phan_hoi_lai'] ?? ''));
        if (mb_strlen($response) < 2) {
            throw new BadRequestException('Nội dung phản hồi không được để trống');
        }

        $rawStatus = (string)($body['status'] ?? $body['trang_thai'] ?? 'da_xu_ly');
        $dbStatus = match ($rawStatus) {
            'in_progress', 'dang_xu_ly' => 'dang_xu_ly',
            'rejected', 'tu_choi' => 'tu_choi',
            default => 'da_xu_ly',
        };

        $idInt = (int)$feedbackId;
        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $idInt, $dbStatus, $response): void {
            $repo = new SystemRepository($pdo);
            $row = $repo->findFeedbackForUpdate($idInt);
            if ($row === null) {
                throw new NotFoundException('Không tìm thấy phản hồi');
            }
            $repo->updateFeedbackReply($idInt, $dbStatus, $response, $actorId);
            if (!empty($row['ma_tai_khoan'])) {
                $repo->insertNotification(
                    (string)$row['ma_tai_khoan'],
                    'he_thong',
                    'Ban quản trị đã phản hồi góp ý #' . $idInt,
                    mb_substr($response, 0, 240),
                    'feedback-inbox:' . $idInt
                );
            }
            (new AuditLogRepository($pdo))->record($actorId, 'FEEDBACK_REPLY', (string)$idInt, [
                'trang_thai' => $dbStatus,
            ]);
        });

        return [
            'ok' => true,
            'id' => (string)$idInt,
            'status' => $dbStatus === 'da_xu_ly' ? 'resolved' : ($dbStatus === 'tu_choi' ? 'rejected' : 'in_progress'),
            'response' => $response,
        ];
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, mixed>
     */
    private static function mapFeedbackRow(array $r): array
    {
        $uiType = match ($r['loai'] ?? 'gop_y') {
            'loi_cau_hoi', 'loi_dap_an' => 'question_error',
            'loi_bai_giang' => 'lesson_error',
            default => 'general',
        };
        $uiStatus = match ($r['trang_thai'] ?? 'moi') {
            'da_xu_ly' => 'resolved',
            'dang_xu_ly' => 'in_progress',
            'tu_choi' => 'rejected',
            default => 'new',
        };
        return [
            'id' => (string)($r['ma_phan_hoi'] ?? ''),
            'userId' => (string)($r['ma_tai_khoan'] ?? ''),
            'userName' => (string)($r['nguoi_gui_ten'] ?? $r['nguoi_gui_email'] ?? ''),
            'type' => $uiType,
            'rawType' => (string)($r['loai'] ?? 'gop_y'),
            'relatedId' => $r['doi_tuong'] ?? null,
            'content' => (string)($r['mo_ta'] ?? ''),
            'status' => $uiStatus,
            'rawStatus' => (string)($r['trang_thai'] ?? 'moi'),
            'response' => $r['phan_hoi_lai'] ?? null,
            'createdAt' => (string)($r['created_at'] ?? ''),
        ];
    }
}
