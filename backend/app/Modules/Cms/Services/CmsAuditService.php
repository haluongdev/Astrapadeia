<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * CmsAuditService — Tra cứu Nhật ký kiểm toán (`audit_logs`) giới hạn nghiêm ngặt trong
 * phạm vi nghiệp vụ CMS / QTND (học liệu, ngân hàng câu hỏi, đề thi, phúc khảo, RAG, phản hồi học liệu).
 *
 * Tuyệt đối loại trừ mọi log quản trị hệ thống của QTV (`ADMIN_*`, `RBAC_*`, `SYSTEM_*`,
 * `DATA_DELETION_*`, `VIP_*`, `PRE_*`, `AI_SEMANTIC_CACHE_CLEAR`, `AI_RAG_REINDEX_TRIGGERED`,
 * `LOGIN_*`, `REGISTER_*`, `ACCOUNT_*`).
 */
final class CmsAuditService
{
    /** @var list<string> */
    public const EXACT_ALLOWED_ACTIONS = [
        'RAG_DOCUMENT_FILE_UPLOAD',
        'AI_QUIZ_GENERATE',
        'AI_DRAFT_UPDATE',
        'AI_DRAFT_APPROVE',
        'AI_DRAFT_REJECT',
        'AI_FEEDBACK_TRIAGE',
        'ATTEMPT_REGRADED',
        'FEEDBACK_REPLY',
    ];

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function list(array $query = []): array
    {
        $page = max(1, (int) ($query['page'] ?? 1));
        $limit = max(1, min(100, (int) ($query['limit'] ?? 30)));
        $offset = ($page - 1) * $limit;

        $db = DB::connection('pgsql');
        $q = $db->table('audit_logs as a')
            ->leftJoin('accounts as u', 'u.id', '=', 'a.actor_id')
            ->where(static function ($scope): void {
                $scope->where('a.action', 'like', 'CMS\_%')
                    ->orWhereIn('a.action', self::EXACT_ALLOWED_ACTIONS);
            });

        $actionFilter = trim((string) ($query['action'] ?? ''));
        if ($actionFilter !== '') {
            if (str_ends_with($actionFilter, '*')) {
                $prefix = rtrim($actionFilter, '*');
                $q->where('a.action', 'like', addcslashes($prefix, '\\%_') . '%');
            } else {
                $q->where('a.action', $actionFilter);
            }
        }

        $search = trim((string) ($query['q'] ?? ''));
        if ($search !== '') {
            $like = '%' . addcslashes(mb_substr($search, 0, 120), '\\%_') . '%';
            $q->where(static function ($sub) use ($like): void {
                $sub->where('a.action', 'ilike', $like)
                    ->orWhere('a.target_id', 'ilike', $like)
                    ->orWhere('u.full_name', 'ilike', $like)
                    ->orWhere('u.email', 'ilike', $like);
            });
        }

        $from = trim((string) ($query['from'] ?? ''));
        if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) === 1) {
            $q->whereDate('a.created_at', '>=', $from);
        }

        $to = trim((string) ($query['to'] ?? ''));
        if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) === 1) {
            $q->whereDate('a.created_at', '<=', $to);
        }

        $total = (clone $q)->count('a.id');
        $rows = $q->select(
            'a.id',
            'a.actor_id',
            'a.action',
            'a.target_id',
            'a.details',
            'a.created_at',
            'u.full_name as actor_name',
            'u.email as actor_email'
        )
            ->orderByDesc('a.created_at')
            ->orderByDesc('a.id')
            ->offset($offset)
            ->limit($limit)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'actorId' => $row->actor_id !== null ? (string) $row->actor_id : null,
                'actorName' => $row->actor_name !== null
                    ? (string) $row->actor_name
                    : ($row->actor_email !== null ? (string) $row->actor_email : 'Hệ thống (Hẹn giờ tự động)'),
                'actorEmail' => $row->actor_email !== null ? (string) $row->actor_email : null,
                'action' => (string) $row->action,
                'targetId' => $row->target_id !== null ? (string) $row->target_id : null,
                'details' => DatabaseConnection::decodeJson($row->details ?? '{}', []),
                'createdAt' => $row->created_at !== null
                    ? (DatabaseConnection::toIso8601((string) $row->created_at) ?? (string) $row->created_at)
                    : null,
            ];
        }

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'hasMore' => ($offset + count($items)) < $total,
        ];
    }
}
