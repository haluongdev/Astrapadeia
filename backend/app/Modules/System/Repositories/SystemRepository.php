<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Repositories;

use PDO;
use Scholyx\Modules\Billing\Services\VipEntitlementService;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * SystemRepository — Persistence for QTV System Overview, Audit Logs, CSV Export, System Settings, and Deletion Requests.
 */
final class SystemRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array{start: string, end: string, days: int, timezone: string, filtered: bool}|null $range
     * @return array<string, mixed>
     */
    public function overview(?array $range = null): array
    {
        $tz = new \DateTimeZone('Asia/Ho_Chi_Minh');
        $today = (new \DateTimeImmutable('now', $tz))->format('Y-m-d');
        if ($range === null) {
            $endDt = new \DateTimeImmutable($today, $tz);
            $range = [
                'start' => $endDt->modify('-29 days')->format('Y-m-d'),
                'end' => $today,
                'days' => 30,
                'timezone' => 'Asia/Ho_Chi_Minh',
                'filtered' => false,
            ];
        }

        $accounts = $this->pdo->query(
            "SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status='active')::int AS active,
                    count(*) FILTER (WHERE status='locked')::int AS locked,
                    count(*) FILTER (WHERE status='disabled')::int AS disabled,
                    count(*) FILTER (WHERE status='pending')::int AS pending
             FROM accounts"
        )->fetch(PDO::FETCH_ASSOC);

        $roles = $this->pdo->query(
            'SELECT r.id, count(ar.account_id)::int AS accounts
             FROM roles r LEFT JOIN account_roles ar ON ar.role_id = r.id
             GROUP BY r.id ORDER BY r.id'
        )->fetchAll(PDO::FETCH_ASSOC);

        $sessions = $this->pdo->query(
            "SELECT count(DISTINCT account_id)::int AS today
             FROM sessions
             WHERE created_at >= ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')"
        )->fetch(PDO::FETCH_ASSOC);

        $deletion = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE status='new')::int AS pending FROM deletion_requests"
        )->fetch(PDO::FETCH_ASSOC);

        if ($range['filtered']) {
            $actStmt = $this->pdo->prepare(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai
                 FROM hoat_dong_hoc_tap
                 WHERE created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                   AND created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')"
            );
            $actStmt->execute([
                ':start_date' => $range['start'],
                ':end_date' => $range['end'],
            ]);
            $activity = $actStmt->fetch(PDO::FETCH_ASSOC) ?: ['learning' => 0, 'exam' => 0, 'ai' => 0];
        } else {
            $activity = $this->pdo->query(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai
                 FROM hoat_dong_hoc_tap"
            )->fetch(PDO::FETCH_ASSOC) ?: ['learning' => 0, 'exam' => 0, 'ai' => 0];
        }

        $revStmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS paid_vnd,
               COUNT(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS paid_transactions,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE NOT la_demo AND trang_thai IN ('pending', 'processing', 'khoi_tao', 'cho_thanh_toan')
                 AND created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS pending_vnd,
               COUNT(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('pending', 'processing', 'khoi_tao', 'cho_thanh_toan')
                 AND created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS pending_transactions,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE la_demo AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS demo_completed_vnd,
               COUNT(*) FILTER (WHERE la_demo AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS demo_completed_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE la_demo AND trang_thai = 'pending'
                 AND created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS demo_pending_vnd,
               COUNT(*) FILTER (WHERE la_demo AND trang_thai = 'pending'
                 AND created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS demo_pending_count
             FROM giao_dich"
        );
        $revStmt->execute([
            ':start_date' => $range['start'],
            ':end_date' => $range['end'],
        ]);
        $revRow = $revStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $convRow = $this->pdo->query(
            "WITH registered AS (
               SELECT count(DISTINCT a.id)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active'
             ),
             vip AS (
               SELECT count(DISTINCT a.id)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active'
                 AND EXISTS (
                   SELECT 1 FROM dang_ky_pre dk
                   WHERE dk.ma_tai_khoan = a.id
                     AND dk.trang_thai = 'active'
                     AND dk.ngay_het_han > now()
                 )
             )
             SELECT registered.n AS total_students, vip.n AS active_pre,
                    CASE WHEN registered.n = 0 THEN 0 ELSE round(100.0 * vip.n / registered.n, 2) END AS conversion_pct
             FROM registered, vip"
        )->fetch(PDO::FETCH_ASSOC) ?: ['total_students' => 0, 'active_pre' => 0, 'conversion_pct' => 0];

        $dailyActStmt = $this->pdo->prepare(
            "SELECT
               to_char(gs.day, 'YYYY-MM-DD') AS date,
               COUNT(DISTINCT h.ma_tai_khoan)::int AS active_accounts,
               COUNT(*) FILTER (WHERE h.loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
               COUNT(*) FILTER (WHERE h.loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
               COUNT(*) FILTER (WHERE h.loai_hoat_dong = 'hoi_ai')::int AS ai,
               COUNT(h.id)::int AS total_events
             FROM generate_series(CAST(:start_date AS date), CAST(:end_date AS date), INTERVAL '1 day') AS gs(day)
             LEFT JOIN hoat_dong_hoc_tap h
               ON (h.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = gs.day::date
             GROUP BY gs.day
             ORDER BY gs.day ASC"
        );
        $dailyActStmt->execute([
            ':start_date' => $range['start'],
            ':end_date' => $range['end'],
        ]);
        $dailyActivity = array_map(static fn(array $r): array => [
            'date' => (string)$r['date'],
            'activeAccounts' => (int)$r['active_accounts'],
            'learning' => (int)$r['learning'],
            'exam' => (int)$r['exam'],
            'ai' => (int)$r['ai'],
            'totalEvents' => (int)$r['total_events'],
        ], $dailyActStmt->fetchAll(PDO::FETCH_ASSOC));

        $dailyRevStmt = $this->pdo->prepare(
            "SELECT
               to_char(gs.day, 'YYYY-MM-DD') AS date,
               COALESCE(SUM(t.so_tien_vnd), 0)::bigint AS revenue_vnd,
               COUNT(t.id)::int AS transactions
             FROM generate_series(CAST(:start_date AS date), CAST(:end_date AS date), INTERVAL '1 day') AS gs(day)
             LEFT JOIN giao_dich t
               ON NOT t.la_demo
              AND t.trang_thai IN ('paid', 'thanh_cong')
              AND t.paid_at IS NOT NULL
              AND (t.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = gs.day::date
             GROUP BY gs.day
             ORDER BY gs.day ASC"
        );
        $dailyRevStmt->execute([
            ':start_date' => $range['start'],
            ':end_date' => $range['end'],
        ]);
        $dailyRevenue = array_map(static fn(array $r): array => [
            'date' => (string)$r['date'],
            'revenueVnd' => (int)$r['revenue_vnd'],
            'transactions' => (int)$r['transactions'],
        ], $dailyRevStmt->fetchAll(PDO::FETCH_ASSOC));

        $dailyDemoStmt = $this->pdo->prepare(
            "SELECT
               to_char(gs.day, 'YYYY-MM-DD') AS date,
               COALESCE(SUM(t.so_tien_vnd), 0)::bigint AS amount_vnd,
               COUNT(t.id)::int AS transactions
             FROM generate_series(CAST(:start_date AS date), CAST(:end_date AS date), INTERVAL '1 day') AS gs(day)
             LEFT JOIN giao_dich t
               ON t.la_demo
              AND t.trang_thai = 'simulated'
              AND (COALESCE(t.completed_at, t.updated_at, t.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = gs.day::date
             GROUP BY gs.day
             ORDER BY gs.day ASC"
        );
        $dailyDemoStmt->execute([
            ':start_date' => $range['start'],
            ':end_date' => $range['end'],
        ]);
        $dailyDemoBilling = array_map(static fn(array $r): array => [
            'date' => (string)$r['date'],
            'amountVnd' => (int)$r['amount_vnd'],
            'transactions' => (int)$r['transactions'],
        ], $dailyDemoStmt->fetchAll(PDO::FETCH_ASSOC));

        // Một truy vấn tổng hợp duy nhất (0 N+1, chỉ đọc) cho sức khỏe học liệu, RAG và phản hồi.
        // Đếm DISTINCT bài giảng (b.ma_bai_giang là PK) khi gộp trạng thái in_review/scheduled từ cms_lesson_revisions.
        $opsHealth = $this->pdo->query(
            "SELECT
               (SELECT count(*)::int FROM bai_giang) AS lessons_total,
               (SELECT count(*)::int FROM bai_giang WHERE trang_thai = 'published') AS lessons_published,
               (SELECT count(*)::int FROM bai_giang b
                WHERE b.trang_thai = 'in_review'
                   OR EXISTS (
                     SELECT 1 FROM cms_lesson_revisions r
                     WHERE r.lesson_id = b.ma_bai_giang AND r.state = 'in_review'
                   )
               ) AS lessons_in_review,
               (SELECT count(*)::int FROM bai_giang b
                WHERE b.trang_thai = 'scheduled'
                   OR EXISTS (
                     SELECT 1 FROM cms_lesson_revisions r
                     WHERE r.lesson_id = b.ma_bai_giang AND r.state = 'scheduled'
                   )
               ) AS lessons_scheduled,
               (SELECT count(*)::int FROM bai_giang WHERE trang_thai = 'draft') AS lessons_draft,
               (SELECT count(*)::int FROM cau_hoi) AS questions_total,
               (SELECT count(*)::int FROM cau_hoi WHERE trang_thai = 'published' AND da_duyet = true) AS questions_published,
               (SELECT count(*)::int FROM cau_hoi WHERE trang_thai = 'draft') AS questions_draft,
               (SELECT count(*)::int FROM de_thi) AS exams_total,
               (SELECT count(*)::int FROM de_thi WHERE trang_thai = 'published') AS exams_published,
               (SELECT count(*)::int FROM de_thi WHERE trang_thai = 'in_review') AS exams_in_review,
               (SELECT count(*)::int FROM de_thi WHERE trang_thai = 'scheduled') AS exams_scheduled,
               (SELECT count(*)::int FROM de_thi WHERE trang_thai = 'draft') AS exams_draft,
               (SELECT count(*)::int FROM tai_lieu_tri_thuc) AS rag_total,
               (SELECT count(*)::int FROM tai_lieu_tri_thuc WHERE trang_thai = 'approved' AND da_duyet = true) AS rag_approved,
               (SELECT count(*)::int FROM tai_lieu_tri_thuc WHERE trang_thai IN ('draft', 'processing')) AS rag_pending,
               (SELECT count(*)::int FROM tai_lieu_tri_thuc
                WHERE trang_thai = 'approved' AND da_duyet = true
                  AND (COALESCE(so_doan, 0) = 0 OR rag_job_state IN ('stale', 'failed'))
               ) AS rag_index_issues,
               (SELECT count(*)::int FROM tai_lieu_tri_thuc
                WHERE nguon_loai = 'lesson_sync' AND trang_thai = 'approved' AND da_duyet = true
               ) AS rag_lesson_synced,
               (SELECT count(*)::int FROM phan_hoi WHERE trang_thai = 'moi') AS feedback_content_pending,
               (SELECT count(*)::int FROM phan_hoi WHERE trang_thai = 'dang_xu_ly') AS feedback_content_in_progress,
               (SELECT count(*)::int FROM tin_nhan_ai
                WHERE ben_gui = 'ai'
                  AND (huu_ich = false OR bao_cao_sai IS NOT NULL)
                  AND COALESCE(xu_ly_trang_thai, 'open') IN ('open', 'in_progress')
               ) AS feedback_ai_pending"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'accounts' => $accounts,
            'roles' => $roles,
            'loginAccountsToday' => (int)($sessions['today'] ?? 0),
            'pendingDeletionRequests' => (int)($deletion['pending'] ?? 0),
            'learningAttempts' => (int)($activity['learning'] ?? 0),
            'examAttempts' => (int)($activity['exam'] ?? 0),
            'aiQuestions' => (int)($activity['ai'] ?? 0),
            'metricsNote' => 'Thống kê tổng hợp trực tiếp từ bảng hoat_dong_hoc_tap, bai_lam, giao_dich, dang_ky_pre, sessions, học liệu CMS và kho RAG (Asia/Ho_Chi_Minh).',
            'range' => $range,
            'revenue' => [
                'paidVnd' => (int)($revRow['paid_vnd'] ?? 0),
                'paidTransactions' => (int)($revRow['paid_transactions'] ?? 0),
                'pendingVnd' => (int)($revRow['pending_vnd'] ?? 0),
                'pendingTransactions' => (int)($revRow['pending_transactions'] ?? 0),
                'currency' => 'VND',
            ],
            'demoBilling' => [
                'completedVnd' => (int)($revRow['demo_completed_vnd'] ?? 0),
                'completedCount' => (int)($revRow['demo_completed_count'] ?? 0),
                'pendingVnd' => (int)($revRow['demo_pending_vnd'] ?? 0),
                'pendingCount' => (int)($revRow['demo_pending_count'] ?? 0),
                'currency' => 'VND',
            ],
            'paymentRuntime' => VipEntitlementService::paymentRuntimeStatus($this->pdo),
            'conversion' => [
                'total_students' => (int)($convRow['total_students'] ?? 0),
                'active_pre' => (int)($convRow['active_pre'] ?? 0),
                'conversion_pct' => (float)($convRow['conversion_pct'] ?? 0),
            ],
            'dailyActivity' => $dailyActivity,
            'dailyRevenue' => $dailyRevenue,
            'dailyDemoBilling' => $dailyDemoBilling,
            'contentHealth' => [
                'lessons' => [
                    'total' => (int)($opsHealth['lessons_total'] ?? 0),
                    'published' => (int)($opsHealth['lessons_published'] ?? 0),
                    'inReview' => (int)($opsHealth['lessons_in_review'] ?? 0),
                    'scheduled' => (int)($opsHealth['lessons_scheduled'] ?? 0),
                    'draft' => (int)($opsHealth['lessons_draft'] ?? 0),
                ],
                'questions' => [
                    'total' => (int)($opsHealth['questions_total'] ?? 0),
                    'published' => (int)($opsHealth['questions_published'] ?? 0),
                    'draft' => (int)($opsHealth['questions_draft'] ?? 0),
                ],
                'exams' => [
                    'total' => (int)($opsHealth['exams_total'] ?? 0),
                    'published' => (int)($opsHealth['exams_published'] ?? 0),
                    'inReview' => (int)($opsHealth['exams_in_review'] ?? 0),
                    'scheduled' => (int)($opsHealth['exams_scheduled'] ?? 0),
                    'draft' => (int)($opsHealth['exams_draft'] ?? 0),
                ],
            ],
            'ragAndFeedbackHealth' => [
                'rag' => [
                    'total' => (int)($opsHealth['rag_total'] ?? 0),
                    'approved' => (int)($opsHealth['rag_approved'] ?? 0),
                    'pending' => (int)($opsHealth['rag_pending'] ?? 0),
                    'indexIssues' => (int)($opsHealth['rag_index_issues'] ?? 0),
                    'lessonSynced' => (int)($opsHealth['rag_lesson_synced'] ?? 0),
                ],
                'feedback' => [
                    'contentPending' => (int)($opsHealth['feedback_content_pending'] ?? 0),
                    'contentInProgress' => (int)($opsHealth['feedback_content_in_progress'] ?? 0),
                    'aiPending' => (int)($opsHealth['feedback_ai_pending'] ?? 0),
                ],
            ],
        ];
    }

    /**
     * @param array{actor: string, action: string, target: string, result?: string, start: string, end: string} $filter
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int}
     */
    public function listAudit(array $filter, int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $result = (string)($filter['result'] ?? '');
        $where = "WHERE (CAST(? AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||?||'%' OR COALESCE(a.full_name,'') ILIKE '%'||?||'%' OR CAST(l.actor_id AS text) = ?)
                  AND (CAST(? AS text) = '' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.target_id,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.details->>'result','') ILIKE '%'||?||'%' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.created_at >= CAST(NULLIF(?, '') AS date))
                  AND (CAST(? AS text) = '' OR l.created_at < (CAST(NULLIF(?, '') AS date) + INTERVAL '1 day'))";

        $whereParams = [
            $filter['actor'], $filter['actor'], $filter['actor'], $filter['actor'],
            $filter['action'], $filter['action'],
            $filter['target'], $filter['target'],
            $result, $result, $result,
            $filter['start'], $filter['start'],
            $filter['end'], $filter['end'],
        ];

        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.full_name AS actor_name, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id
             {$where}
             ORDER BY l.id DESC
             LIMIT ? OFFSET ?"
        );
        foreach ($whereParams as $idx => $val) {
            $stmt->bindValue($idx + 1, $val);
        }
        $stmt->bindValue(16, $limit, PDO::PARAM_INT);
        $stmt->bindValue(17, $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$item) {
            $item['details'] = DatabaseConnection::decodeJson($item['details'] ?? '{}', []);
        }
        unset($item);

        $cntStmt = $this->pdo->prepare(
            "SELECT count(*)::int AS total FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id {$where}"
        );
        $cntStmt->execute($whereParams);
        $total = (int)$cntStmt->fetchColumn();

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
        ];
    }

    /**
     * @param array{actor: string, action: string, target: string, result?: string, start: string, end: string} $filter
     * @return array<int, array<string, mixed>>
     */
    public function listAuditForCsv(array $filter, int $limit = 10000): array
    {
        $result = (string)($filter['result'] ?? '');
        $where = "WHERE (CAST(? AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||?||'%' OR COALESCE(a.full_name,'') ILIKE '%'||?||'%' OR CAST(l.actor_id AS text) = ?)
                  AND (CAST(? AS text) = '' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.target_id,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.details->>'result','') ILIKE '%'||?||'%' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.created_at >= CAST(NULLIF(?, '') AS date))
                  AND (CAST(? AS text) = '' OR l.created_at < (CAST(NULLIF(?, '') AS date) + INTERVAL '1 day'))";

        $whereParams = [
            $filter['actor'], $filter['actor'], $filter['actor'], $filter['actor'],
            $filter['action'], $filter['action'],
            $filter['target'], $filter['target'],
            $result, $result, $result,
            $filter['start'], $filter['start'],
            $filter['end'], $filter['end'],
        ];

        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.full_name AS actor_name, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id
             {$where}
             ORDER BY l.id DESC
             LIMIT ?"
        );
        foreach ($whereParams as $idx => $val) {
            $stmt->bindValue($idx + 1, $val);
        }
        $stmt->bindValue(16, $limit, PDO::PARAM_INT);
        $stmt->execute();

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, int>}
     */
    public function listDeletionRequests(
        string $status = '',
        string $q = '',
        string $start = '',
        string $end = '',
        int $page = 1,
        int $limit = 100
    ): array {
        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT d.id, d.account_id, d.status, d.reason, d.review_note, d.handled_by, d.created_at, d.handled_at,
                    a.email, a.full_name, h.full_name AS handled_by_name, h.email AS handled_by_email,
                    COUNT(*) OVER()::int AS total
             FROM deletion_requests d
             LEFT JOIN accounts a ON a.id = d.account_id
             LEFT JOIN accounts h ON h.id = d.handled_by
             WHERE (CAST(? AS text) = '' OR d.status = ?)
               AND (CAST(? AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||?||'%' OR COALESCE(a.full_name,'') ILIKE '%'||?||'%' OR COALESCE(d.reason,'') ILIKE '%'||?||'%' OR COALESCE(d.review_note,'') ILIKE '%'||?||'%' OR CAST(d.account_id AS text) = ?)
               AND (CAST(? AS text) = '' OR d.created_at >= CAST(NULLIF(?, '') AS date))
               AND (CAST(? AS text) = '' OR d.created_at < (CAST(NULLIF(?, '') AS date) + INTERVAL '1 day'))
             ORDER BY d.created_at DESC, d.id DESC
             LIMIT ? OFFSET ?"
        );
        $stmt->bindValue(1, $status);
        $stmt->bindValue(2, $status);
        $stmt->bindValue(3, $q);
        $stmt->bindValue(4, $q);
        $stmt->bindValue(5, $q);
        $stmt->bindValue(6, $q);
        $stmt->bindValue(7, $q);
        $stmt->bindValue(8, $q);
        $stmt->bindValue(9, $start);
        $stmt->bindValue(10, $start);
        $stmt->bindValue(11, $end);
        $stmt->bindValue(12, $end);
        $stmt->bindValue(13, $limit, PDO::PARAM_INT);
        $stmt->bindValue(14, $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            return $r;
        }, $rows);

        $sumRow = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE status='new')::int AS new_count,
                    count(*) FILTER (WHERE status='in_review')::int AS in_review_count,
                    count(*) FILTER (WHERE status='rejected')::int AS rejected_count,
                    count(*) FILTER (WHERE status='done')::int AS done_count
             FROM deletion_requests"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'summary' => [
                'new' => (int)($sumRow['new_count'] ?? 0),
                'in_review' => (int)($sumRow['in_review_count'] ?? 0),
                'rejected' => (int)($sumRow['rejected_count'] ?? 0),
                'done' => (int)($sumRow['done_count'] ?? 0),
            ],
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findDeletionRequestForUpdate(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT status, account_id FROM deletion_requests WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function updateDeletionRequestStatus(string $id, string $status, string $actorId, ?string $reviewNote = null): void
    {
        $upd = $this->pdo->prepare(
            "UPDATE deletion_requests
             SET status = :status,
                 handled_by = :actor,
                 review_note = :review_note,
                 handled_at = CASE WHEN :status_check = 'rejected' THEN now() ELSE NULL END
             WHERE id = :id"
        );
        $upd->execute([
            ':status' => $status,
            ':actor' => $actorId,
            ':review_note' => $reviewNote,
            ':status_check' => $status,
            ':id' => $id,
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSettingsHistory(int $limit = 30): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.full_name AS actor_name, a.email AS actor_email, l.target_id AS key, l.details, l.created_at
             FROM audit_logs l
             LEFT JOIN accounts a ON a.id = l.actor_id
             WHERE l.action = 'SYSTEM_SETTING_UPDATE'
             ORDER BY l.id DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['details'] = DatabaseConnection::decodeJson($r['details'] ?? '{}', []);
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSettings(): array
    {
        $rows = $this->pdo->query('SELECT key, value, updated_by, updated_at FROM system_settings ORDER BY key')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['value'] = DatabaseConnection::decodeJson($r['value'], $r['value']);
        }
        unset($r);
        return $rows;
    }

    public function getSettingForUpdate(string $key): mixed
    {
        $stmt = $this->pdo->prepare('SELECT value FROM system_settings WHERE key = :key FOR UPDATE');
        $stmt->execute([':key' => $key]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? DatabaseConnection::decodeJson($row['value'], null) : null;
    }

    public function upsertSetting(string $key, mixed $value, string $actorId): void
    {
        $up = $this->pdo->prepare(
            'INSERT INTO system_settings(key, value, updated_by, updated_at)
             VALUES (:key, CAST(:val AS jsonb), :actor, NOW())
             ON CONFLICT (key) DO UPDATE SET
               value = EXCLUDED.value,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()'
        );
        $up->execute([
            ':key' => $key,
            ':val' => json_encode($value),
            ':actor' => $actorId,
        ]);
    }

    /**
     * Keep `quyen_loi_cap` (`cap = 'mien_phi'`) synchronized when QTV updates dynamic free limits.
     */
    public function syncFreeQuotaBenefit(string $khoaQuyen, int $value, string $actorId): void
    {
        try {
            $stmt = $this->pdo->prepare(
                "INSERT INTO quyen_loi_cap(cap, khoa_quyen, gia_tri, mo_ta, updated_by, updated_at)
                 VALUES ('mien_phi', :k, CAST(:v AS jsonb), :desc, :actor, NOW())
                 ON CONFLICT (cap, khoa_quyen) DO UPDATE SET
                   gia_tri = EXCLUDED.gia_tri,
                   updated_by = EXCLUDED.updated_by,
                   updated_at = NOW()"
            );
            $desc = $khoaQuyen === 'luyen_tap_cau_ngay'
                ? 'Hạn mức số câu luyện tập mỗi ngày (Gói Miễn phí)'
                : 'Hạn mức lưu trữ tối đa Sổ câu sai (Gói Miễn phí)';
            $stmt->execute([
                ':k' => $khoaQuyen,
                ':v' => json_encode($value),
                ':desc' => $desc,
                ':actor' => $actorId,
            ]);
        } catch (\Throwable) {
            // Non-fatal if quyen_loi_cap is unavailable in an isolated schema
        }
    }

    public static function getSettingValue(PDO $pdo, string $key, mixed $default = null): mixed
    {
        try {
            $stmt = $pdo->prepare('SELECT value FROM system_settings WHERE key = :key LIMIT 1');
            $stmt->execute([':key' => $key]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                return $default;
            }
            return DatabaseConnection::decodeJson($row['value'], $default);
        } catch (\Throwable) {
            return $default;
        }
    }

    public static function getBoolSetting(PDO $pdo, string $key, bool $default): bool
    {
        $val = self::getSettingValue($pdo, $key, $default);
        if (is_bool($val)) {
            return $val;
        }
        return $default;
    }

    public static function getIntSetting(PDO $pdo, string $key, int $default, int $min, int $max): int
    {
        $val = self::getSettingValue($pdo, $key, $default);
        if (is_int($val) || (is_numeric($val) && !is_bool($val))) {
            $n = (int)$val;
            if ($n >= $min && $n <= $max) {
                return $n;
            }
        }
        return $default;
    }

    /**
     * Loads the 4 dynamic system quota limits in a single query with safe defaults (30/50/10/50).
     *
     * @return array{
     *   freePracticeDailyLimit: int,
     *   freeMistakeBookLimit: int,
     *   freeAiDailyLimit: int,
     *   vipAiDailyLimit: int
     * }
     */
    public static function getDynamicLimits(PDO $pdo): array
    {
        $defaults = [
            'free_practice_daily_limit' => ['default' => 30, 'min' => 1, 'max' => 500],
            'free_mistake_book_limit' => ['default' => 50, 'min' => 1, 'max' => 1000],
            'free_ai_daily_limit' => ['default' => 10, 'min' => 1, 'max' => 200],
            'vip_ai_daily_limit' => ['default' => 50, 'min' => 1, 'max' => 500],
        ];
        $resolved = [
            'free_practice_daily_limit' => 30,
            'free_mistake_book_limit' => 50,
            'free_ai_daily_limit' => 10,
            'vip_ai_daily_limit' => 50,
        ];

        try {
            $stmt = $pdo->query(
                "SELECT key, value FROM system_settings
                 WHERE key IN ('free_practice_daily_limit', 'free_mistake_book_limit', 'free_ai_daily_limit', 'vip_ai_daily_limit')"
            );
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $k = (string)($row['key'] ?? '');
                if (!isset($defaults[$k])) {
                    continue;
                }
                $val = DatabaseConnection::decodeJson($row['value'] ?? null, null);
                if (is_int($val) || (is_numeric($val) && !is_bool($val))) {
                    $n = (int)$val;
                    if ($n >= $defaults[$k]['min'] && $n <= $defaults[$k]['max']) {
                        $resolved[$k] = $n;
                    }
                }
            }
        } catch (\Throwable) {
            // Safe fallback defaults when table is unavailable
        }

        return [
            'freePracticeDailyLimit' => $resolved['free_practice_daily_limit'],
            'freeMistakeBookLimit' => $resolved['free_mistake_book_limit'],
            'freeAiDailyLimit' => $resolved['free_ai_daily_limit'],
            'vipAiDailyLimit' => $resolved['vip_ai_daily_limit'],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listNotifications(string $accountId, int $limit = 30): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_thong_bao, ma_tai_khoan, loai, tieu_de, noi_dung, lien_ket, da_doc, created_at
             FROM thong_bao
             WHERE ma_tai_khoan = :uid
             ORDER BY created_at DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':uid', $accountId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function markNotificationRead(string $accountId, ?int $notificationId): int
    {
        if ($notificationId === null) {
            $stmt = $this->pdo->prepare(
                'UPDATE thong_bao SET da_doc = true WHERE ma_tai_khoan = :uid AND da_doc = false'
            );
            $stmt->execute([':uid' => $accountId]);
            return $stmt->rowCount();
        }

        $stmt = $this->pdo->prepare(
            'UPDATE thong_bao SET da_doc = true WHERE ma_thong_bao = :id AND ma_tai_khoan = :uid'
        );
        $stmt->execute([':id' => $notificationId, ':uid' => $accountId]);
        return $stmt->rowCount();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listFeedback(?string $onlyAccountId = null, int $limit = 100): array
    {
        $sql = 'SELECT p.ma_phan_hoi, p.ma_tai_khoan, p.loai, p.doi_tuong, p.mo_ta, p.trang_thai,
                       p.phan_hoi_lai, p.xu_ly_boi, p.created_at, p.xu_ly_luc,
                       a.full_name AS nguoi_gui_ten, a.email AS nguoi_gui_email
                FROM phan_hoi p
                LEFT JOIN accounts a ON a.id = p.ma_tai_khoan';
        if ($onlyAccountId !== null) {
            $sql .= ' WHERE p.ma_tai_khoan = :uid';
        }
        $sql .= ' ORDER BY p.created_at DESC LIMIT :lim';

        $stmt = $this->pdo->prepare($sql);
        if ($onlyAccountId !== null) {
            $stmt->bindValue(':uid', $onlyAccountId);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>
     */
    public function insertFeedback(string $accountId, string $loai, ?string $doiTuong, string $moTa): array
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO phan_hoi (ma_tai_khoan, loai, doi_tuong, mo_ta)
             VALUES (:uid, :loai, :doi_tuong, :mo_ta)
             RETURNING ma_phan_hoi, ma_tai_khoan, loai, doi_tuong, mo_ta, trang_thai, phan_hoi_lai, created_at'
        );
        $stmt->execute([
            ':uid' => $accountId,
            ':loai' => $loai,
            ':doi_tuong' => $doiTuong !== '' ? $doiTuong : null,
            ':mo_ta' => $moTa,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findFeedbackForUpdate(int $id): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_phan_hoi, ma_tai_khoan, loai, doi_tuong, trang_thai FROM phan_hoi WHERE ma_phan_hoi = :id FOR UPDATE'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function updateFeedbackReply(int $id, string $trangThai, string $phanHoiLai, string $actorId): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE phan_hoi
             SET trang_thai = :status, phan_hoi_lai = :reply, xu_ly_boi = :actor, xu_ly_luc = NOW()
             WHERE ma_phan_hoi = :id'
        );
        $stmt->execute([
            ':status' => $trangThai,
            ':reply' => $phanHoiLai,
            ':actor' => $actorId,
            ':id' => $id,
        ]);
    }

    public function insertNotification(string $accountId, string $loai, string $tieuDe, string $noiDung, ?string $lienKet = null): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO thong_bao (ma_tai_khoan, loai, tieu_de, noi_dung, lien_ket)
             VALUES (:uid, :loai, :tieu_de, :noi_dung, :lien_ket)'
        );
        $stmt->execute([
            ':uid' => $accountId,
            ':loai' => $loai,
            ':tieu_de' => $tieuDe,
            ':noi_dung' => $noiDung,
            ':lien_ket' => $lienKet,
        ]);
    }
}
