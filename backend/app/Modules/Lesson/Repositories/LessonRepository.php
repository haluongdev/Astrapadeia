<?php

declare(strict_types=1);

namespace Scholyx\Modules\Lesson\Repositories;

use PDO;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Shared\Database\DatabaseConnection;

final class LessonRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeLessonRow(array $row): array
    {
        if (isset($row['khoi_lop']) && $row['khoi_lop'] !== null) {
            $row['khoi_lop'] = (int)$row['khoi_lop'];
        }
        if (isset($row['thoi_luong_phut']) && $row['thoi_luong_phut'] !== null) {
            $row['thoi_luong_phut'] = (int)$row['thoi_luong_phut'];
        }
        if (isset($row['thu_tu'])) {
            $row['thu_tu'] = (int)$row['thu_tu'];
        }
        if (isset($row['phien_ban'])) {
            $row['phien_ban'] = (int)$row['phien_ban'];
        }
        $attachments = DatabaseConnection::decodeJson($row['tep_dinh_kem'] ?? '[]', []);
        $row['tep_dinh_kem'] = $attachments;
        $row['video_url'] = $row['video_url'] ?? null;
        $row['video_watch_url'] = $row['video_watch_url'] ?? null;
        $row['playlist_url'] = $row['playlist_url'] ?? null;
        $row['video_channel'] = $row['video_channel'] ?? null;
        $row['video_title'] = $row['video_title'] ?? null;
        $row['source_document'] = $row['source_document'] ?? null;
        $row['key_formulas'] = $row['key_formulas'] ?? [];

        if (is_array($attachments)) {
            foreach ($attachments as $att) {
                if (!is_array($att)) {
                    continue;
                }
                $type = (string)($att['type'] ?? '');
                if ($type === 'video' || isset($att['embedUrl']) || isset($att['videoUrl'])) {
                    $row['video_url'] = $row['video_url'] ?: ($att['embedUrl'] ?? $att['videoUrl'] ?? null);
                    $row['video_watch_url'] = $row['video_watch_url'] ?: ($att['watchUrl'] ?? $att['url'] ?? null);
                    $row['playlist_url'] = $row['playlist_url'] ?: ($att['playlistUrl'] ?? null);
                    $row['video_channel'] = $row['video_channel'] ?: ($att['channel'] ?? null);
                    $row['video_title'] = $row['video_title'] ?: ($att['title'] ?? null);
                    $row['source_document'] = $row['source_document'] ?: ($att['sourceDoc'] ?? null);
                } elseif ($type === 'formulas' && !empty($att['items']) && is_array($att['items'])) {
                    $row['key_formulas'] = array_values(array_filter(array_map('strval', $att['items'])));
                }
            }
        }
        if (isset($row['created_at'])) {
            $row['created_at'] = DatabaseConnection::toIso8601((string)$row['created_at']) ?? (string)$row['created_at'];
        }
        if (isset($row['updated_at'])) {
            $row['updated_at'] = DatabaseConnection::toIso8601((string)$row['updated_at']) ?? (string)$row['updated_at'];
        }
        return $row;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeProgressRow(array $row): array
    {
        $row['da_hoan_thanh'] = (bool)($row['da_hoan_thanh'] ?? false);
        $row['la_yeu_thich'] = (bool)($row['la_yeu_thich'] ?? false);
        $row['tien_do_doc'] = (int)($row['tien_do_doc'] ?? 0);
        $row['so_lan_hoc'] = (int)($row['so_lan_hoc'] ?? 0);
        if (isset($row['lan_hoc_cuoi'])) {
            $row['lan_hoc_cuoi'] = DatabaseConnection::toIso8601((string)$row['lan_hoc_cuoi']) ?? (string)$row['lan_hoc_cuoi'];
        }
        return $row;
    }

    /**
     * @param array{subjectId?: string|null, topicId?: string|null, grade?: int|null, search?: string|null, allowedAccessTiers?: string[]} $filters
     * @return array<int, array<string, mixed>>
     */
    public function listPublished(array $filters): array
    {
        $params = [];
        $clauses = ["b.trang_thai = 'published'"];

        if (!empty($filters['topicId'])) {
            $params[':topic_id'] = $filters['topicId'];
            $clauses[] = 'b.ma_chu_de = :topic_id';
        }
        if (!empty($filters['subjectId'])) {
            $params[':subj_id'] = $filters['subjectId'];
            $clauses[] = 'c.ma_mon = :subj_id';
        }
        if (!empty($filters['grade'])) {
            $params[':grade'] = (int)$filters['grade'];
            $clauses[] = '(c.khoi_lop IS NULL OR c.khoi_lop = :grade)';
        }
        if (!empty($filters['allowedAccessTiers'])) {
            $params[':tiers'] = DatabaseConnection::toPgTextArray($filters['allowedAccessTiers']);
            $clauses[] = 'b.muc_truy_cap = ANY(CAST(:tiers AS text[]))';
        }

        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT
               b.ma_bai_giang, b.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               b.tieu_de, b.noi_dung, b.trang_thai, b.muc_truy_cap,
               b.tep_dinh_kem, b.thoi_luong_phut, b.thu_tu, b.phien_ban,
               b.created_at, b.updated_at
             FROM bai_giang b
             JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
             WHERE {$whereSql}
             ORDER BY c.ma_mon ASC, c.thu_tu ASC, b.thu_tu ASC, b.ma_bai_giang ASC"
        );
        $stmt->execute($params);
        $rows = array_map([self::class, 'normalizeLessonRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));

        $search = isset($filters['search']) ? trim((string)$filters['search']) : '';
        if ($search === '') {
            return $rows;
        }

        $needle = self::normalizeVietnameseSearch($search);
        return array_values(array_filter(
            $rows,
            static fn(array $lesson): bool => str_contains(
                self::normalizeVietnameseSearch(($lesson['tieu_de'] ?? '') . ' ' . ($lesson['noi_dung'] ?? '') . ' ' . ($lesson['ten_chu_de'] ?? '')),
                $needle
            )
        ));
    }

    public static function normalizeVietnameseSearch(string $value): string
    {
        $str = mb_strtolower($value, 'UTF-8');
        $accents = [
            '/[àáạảãâầấậẩẫăằắặẳẵ]/u' => 'a',
            '/[èéẹẻẽêềếệểễ]/u' => 'e',
            '/[ìíịỉĩ]/u' => 'i',
            '/[òóọỏõôồốộổỗơờớợởỡ]/u' => 'o',
            '/[ùúụủũưừứựửữ]/u' => 'u',
            '/[ỳýỵỷỹ]/u' => 'y',
            '/[đ]/u' => 'd',
        ];
        return (string)preg_replace(array_keys($accents), array_values($accents), $str);
    }

    public function hasActiveVipEntitlement(string $accountId): bool
    {
        return (new PracticeRepository($this->pdo))->hasActiveVipEntitlement($accountId);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findById(string $lessonId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               b.ma_bai_giang, b.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               b.tieu_de, b.noi_dung, b.trang_thai, b.muc_truy_cap,
               b.tep_dinh_kem, b.thoi_luong_phut, b.thu_tu, b.phien_ban,
               b.created_at, b.updated_at
             FROM bai_giang b
             JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
             WHERE b.ma_bai_giang = :id'
        );
        $stmt->execute([':id' => $lessonId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizeLessonRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listProgressByAccount(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               ma_tien_do, ma_tai_khoan, ma_bai_giang, da_hoan_thanh,
               lan_hoc_cuoi, la_yeu_thich, ghi_chu, tien_do_doc, so_lan_hoc
             FROM tien_do_bai_giang
             WHERE ma_tai_khoan = :acc_id
             ORDER BY lan_hoc_cuoi DESC'
        );
        $stmt->execute([':acc_id' => $accountId]);
        return array_map([self::class, 'normalizeProgressRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getContinueLearning(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               td.ma_tien_do, td.ma_tai_khoan, td.ma_bai_giang, td.da_hoan_thanh,
               td.lan_hoc_cuoi, td.la_yeu_thich, td.ghi_chu, td.tien_do_doc, td.so_lan_hoc,
               b.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               b.tieu_de, b.noi_dung, b.trang_thai, b.muc_truy_cap,
               b.tep_dinh_kem, b.thoi_luong_phut, b.thu_tu, b.phien_ban,
               b.created_at, b.updated_at
             FROM tien_do_bai_giang td
             JOIN bai_giang b ON b.ma_bai_giang = td.ma_bai_giang
             JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
             WHERE td.ma_tai_khoan = :acc_id
               AND td.da_hoan_thanh = false
               AND td.tien_do_doc > 0
               AND b.trang_thai = 'published'
             ORDER BY td.lan_hoc_cuoi DESC
             LIMIT 1"
        );
        $stmt->execute([':acc_id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        return self::normalizeProgressRow(self::normalizeLessonRow($row));
    }

    /**
     * @param array<string, mixed> $patch
     * @return array<string, mixed>
     */
    public function upsertProgress(string $accountId, string $lessonId, array $patch): array
    {
        $maTienDo = sprintf('TD_%s_%s', $lessonId, substr($accountId, 0, 8));
        $completed = $patch['completed'] ?? (($patch['progressPercent'] ?? null) === 100 ? true : null);
        $progressPercent = $patch['progressPercent'] ?? (($patch['completed'] ?? false) === true ? 100 : null);
        $favorite = $patch['favorite'] ?? null;
        $hasNote = (bool)($patch['hasNoteKey'] ?? false);
        $note = $patch['note'] ?? null;

        $stmt = $this->pdo->prepare(
            'INSERT INTO tien_do_bai_giang (
               ma_tien_do, ma_tai_khoan, ma_bai_giang,
               da_hoan_thanh, la_yeu_thich, ghi_chu, tien_do_doc, so_lan_hoc, lan_hoc_cuoi
             )
             VALUES (
               :ma_tien_do, :acc_id, :lesson_id,
               COALESCE(CAST(:completed AS boolean), false),
               COALESCE(CAST(:favorite AS boolean), false),
               :note,
               COALESCE(CAST(:progress_pct AS smallint), 0),
               1,
               NOW()
             )
             ON CONFLICT (ma_tai_khoan, ma_bai_giang) DO UPDATE SET
               da_hoan_thanh = COALESCE(CAST(:completed AS boolean), tien_do_bai_giang.da_hoan_thanh),
               la_yeu_thich = COALESCE(CAST(:favorite AS boolean), tien_do_bai_giang.la_yeu_thich),
               ghi_chu = CASE WHEN CAST(:has_note AS boolean) THEN :note ELSE tien_do_bai_giang.ghi_chu END,
               tien_do_doc = GREATEST(tien_do_bai_giang.tien_do_doc, COALESCE(CAST(:progress_pct AS smallint), tien_do_bai_giang.tien_do_doc)),
               so_lan_hoc = tien_do_bai_giang.so_lan_hoc + 1,
               lan_hoc_cuoi = NOW()
             RETURNING
               ma_tien_do, ma_tai_khoan, ma_bai_giang, da_hoan_thanh,
               lan_hoc_cuoi, la_yeu_thich, ghi_chu, tien_do_doc, so_lan_hoc'
        );
        $stmt->bindValue(':ma_tien_do', $maTienDo);
        $stmt->bindValue(':acc_id', $accountId);
        $stmt->bindValue(':lesson_id', $lessonId);
        if ($completed !== null) {
            $stmt->bindValue(':completed', (bool)$completed, PDO::PARAM_BOOL);
        } else {
            $stmt->bindValue(':completed', null, PDO::PARAM_NULL);
        }
        if ($favorite !== null) {
            $stmt->bindValue(':favorite', (bool)$favorite, PDO::PARAM_BOOL);
        } else {
            $stmt->bindValue(':favorite', null, PDO::PARAM_NULL);
        }
        $stmt->bindValue(':note', $note);
        if ($progressPercent !== null) {
            $stmt->bindValue(':progress_pct', (int)$progressPercent, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':progress_pct', null, PDO::PARAM_NULL);
        }
        $stmt->bindValue(':has_note', $hasNote, PDO::PARAM_BOOL);
        $stmt->execute();

        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $actStmt = $this->pdo->prepare(
            "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_giang)
             VALUES (:acc_id, 'xem_bai_giang', :lesson_id)"
        );
        $actStmt->execute([
            ':acc_id' => $accountId,
            ':lesson_id' => $lessonId,
        ]);

        return self::normalizeProgressRow($row);
    }
}
