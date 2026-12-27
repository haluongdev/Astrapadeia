<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class QuestionRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * Normalizes a database question row so JSONB (`du_lieu_cau_hoi`, `dap_an_dung`),
     * `text[]` (`the`), and integer columns match TypeScript `pg` driver serialization.
     *
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeRow(array $row): array
    {
        $row['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($row['du_lieu_cau_hoi'] ?? '{}', new \stdClass());
        if (is_array($row['du_lieu_cau_hoi']) && count($row['du_lieu_cau_hoi']) === 0) {
            $row['du_lieu_cau_hoi'] = new \stdClass();
        }
        $row['dap_an_dung'] = DatabaseConnection::decodeJson($row['dap_an_dung'] ?? '{}', new \stdClass());
        if (is_array($row['dap_an_dung']) && count($row['dap_an_dung']) === 0) {
            $row['dap_an_dung'] = new \stdClass();
        }
        $row['the'] = DatabaseConnection::parsePgTextArray($row['the'] ?? []);
        if (isset($row['khoi_lop']) && $row['khoi_lop'] !== null) {
            $row['khoi_lop'] = (int)$row['khoi_lop'];
        }
        if (isset($row['phien_ban']) && $row['phien_ban'] !== null) {
            $row['phien_ban'] = (int)$row['phien_ban'];
        }
        return $row;
    }

    /**
     * Strips `dap_an_dung`, `loi_giai`, `huong_dan_cham`, and `sai_so_cho_phep`
     * before returning questions to an active/unsubmitted attempt.
     * Exact port of `sanitizeQuestionForAttempt` in `question.repository.ts`.
     *
     * @param array<string, mixed> $q
     * @return array<string, mixed>
     */
    public static function sanitizeQuestionForAttempt(array $q): array
    {
        $norm = self::normalizeRow($q);
        return [
            'ma_cau_hoi' => $norm['ma_cau_hoi'],
            'ma_chu_de' => $norm['ma_chu_de'],
            'ten_chu_de' => $norm['ten_chu_de'] ?? null,
            'ma_mon' => $norm['ma_mon'] ?? null,
            'khoi_lop' => $norm['khoi_lop'] ?? null,
            'noi_dung' => $norm['noi_dung'],
            'dinh_dang_cau' => $norm['dinh_dang_cau'],
            'muc_do' => $norm['muc_do'],
            'du_lieu_cau_hoi' => $norm['du_lieu_cau_hoi'],
            'the' => $norm['the'],
            'muc_truy_cap' => $norm['muc_truy_cap'],
            'phien_ban' => $norm['phien_ban'],
        ];
    }

    /**
     * @param array{subjectId?: string|null, topicId?: string|null, format?: string|null, level?: string|null, limit?: int, includeVip?: bool} $filters
     * @return array<int, array<string, mixed>>
     */
    public function listPublished(array $filters): array
    {
        $params = [];
        $includeVip = (bool)($filters['includeVip'] ?? false);
        $clauses = [
            "q.trang_thai = 'published'",
            'q.da_duyet = true',
            "c.trang_thai = 'published'",
            "m.trang_thai = 'published'",
            "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
            "(q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')",
        ];

        if (!$includeVip) {
            $clauses[] = "q.muc_truy_cap IN ('public', 'free')";
            $clauses[] = "(q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";
        }

        if (!empty($filters['topicId'])) {
            $params[':topic_id'] = $filters['topicId'];
            $clauses[] = 'q.ma_chu_de = :topic_id';
        }
        if (!empty($filters['subjectId'])) {
            $params[':subject_id'] = $filters['subjectId'];
            $clauses[] = 'c.ma_mon = :subject_id';
        }
        if (!empty($filters['format'])) {
            $params[':format'] = $filters['format'];
            $clauses[] = 'q.dinh_dang_cau = :format';
        }
        if (!empty($filters['level'])) {
            $params[':level'] = $filters['level'];
            $clauses[] = 'q.muc_do = :level';
        }

        $limit = $filters['limit'] ?? 50;
        $whereSql = implode(' AND ', $clauses);

        $stmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the,
               CASE
                 WHEN b.muc_truy_cap = 'vip' OR q.muc_truy_cap = 'vip' THEN 'vip'
                 WHEN b.muc_truy_cap = 'free' OR q.muc_truy_cap = 'free' THEN 'free'
                 ELSE 'public'
               END AS muc_truy_cap,
               q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE {$whereSql}
             ORDER BY q.ma_chu_de ASC, q.ma_cau_hoi ASC
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', (int)$limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizeRow'], $rows);
    }

    /**
     * @param string[] $questionIds
     * @return array<int, array<string, mixed>>
     */
    public function findByIds(array $questionIds): array
    {
        if (count($questionIds) === 0) {
            return [];
        }
        $pgArr = DatabaseConnection::toPgTextArray($questionIds);
        $stmt = $this->pdo->prepare(
            'SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the,
               q.muc_truy_cap, q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE q.ma_cau_hoi = ANY(CAST(:ids AS text[]))'
        );
        $stmt->execute([':ids' => $pgArr]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizeRow'], $rows);
    }

    /**
     * Chỉ truy vấn câu hỏi trắc nghiệm `public` đã xuất bản (thuộc môn/chủ đề `published` và ngân hàng `public` + `active`)
     * cho modal làm thử của Khách tham quan.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listPublicTrial(int $limit = 5, ?string $subjectId = null): array
    {
        $safeLimit = max(1, min(10, $limit));
        $params = [];
        $subjectClause = '';
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subj_id'] = $subjectId;
            $subjectClause = 'AND c.ma_mon = :subj_id';
        }

        $stmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the,
               'public' AS muc_truy_cap, q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE q.trang_thai = 'published'
               AND q.da_duyet = true
               AND q.dinh_dang_cau = 'nhieu_lua_chon'
               AND q.muc_truy_cap = 'public'
               AND c.trang_thai = 'published'
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
               AND (q.ma_ngan_hang IS NULL OR (b.trang_thai = 'active' AND b.muc_truy_cap = 'public'))
               {$subjectClause}
             ORDER BY q.ma_chu_de ASC, q.ma_cau_hoi ASC
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $safeLimit, PDO::PARAM_INT);
        $stmt->execute();

        return array_map([self::class, 'normalizeRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Chỉ lấy các câu hỏi thỏa đồng thời `public` + `published` theo danh sách ID để chấm làm thử an toàn.
     *
     * @param string[] $questionIds
     * @return array<int, array<string, mixed>>
     */
    public function findPublicTrialByIds(array $questionIds): array
    {
        if (count($questionIds) === 0) {
            return [];
        }
        $pgArr = DatabaseConnection::toPgTextArray(array_slice(array_values(array_unique($questionIds)), 0, 10));
        $stmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_chu_de, c.ten_chu_de, c.ma_mon,
               q.noi_dung, q.dinh_dang_cau, q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai,
               'public' AS muc_truy_cap, q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE q.ma_cau_hoi = ANY(CAST(:ids AS text[]))
               AND q.trang_thai = 'published'
               AND q.da_duyet = true
               AND q.dinh_dang_cau = 'nhieu_lua_chon'
               AND q.muc_truy_cap = 'public'
               AND c.trang_thai = 'published'
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
               AND (q.ma_ngan_hang IS NULL OR (b.trang_thai = 'active' AND b.muc_truy_cap = 'public'))"
        );
        $stmt->execute([':ids' => $pgArr]);
        return array_map([self::class, 'normalizeRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }
}
