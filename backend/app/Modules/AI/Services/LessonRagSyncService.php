<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Services;

use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\Curriculum\Services\CurriculumService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;

/**
 * LessonRagSyncService — Đồng bộ một chiều có kiểm soát từ `bai_giang` sang `tai_lieu_tri_thuc` (kho RAG).
 *
 * Quy tắc bất biến:
 * - Bản ghi đồng bộ từ bài giảng có `nguon_loai = 'lesson_sync'` và `ma_bai_giang_nguon = bai_giang.ma_bai_giang`.
 * - KHÔNG BAO GIỜ ghi đè hoặc sửa/xóa tài liệu QTND nạp tay (`nguon_loai = 'manual'`).
 * - Chỉ bài giảng `trang_thai = 'published'` mới được đưa vào kho RAG (`trang_thai = 'approved'`, `da_duyet = true`),
 *   giữ đúng `ma_mon`, `ma_chu_de`, `khoi_lop`, `muc_truy_cap`.
 * - Khi bài giảng bị ẩn/hủy xuất bản (`draft`/`archived`) hoặc xóa → tự động thu hồi (`revoked`, `da_duyet = false`)
 *   và dọn sạch chunk trong `tai_lieu_tri_thuc_doan`.
 * - Lập chỉ mục (gọi Python / fallback) luôn chạy NGOÀI DB transaction và bọc try/catch (non-fatal)
 *   để không bao giờ làm fail thao tác xuất bản bài giảng.
 */
final class LessonRagSyncService
{
    public const SOURCE_KIND_MANUAL = 'manual';
    public const SOURCE_KIND_LESSON = 'lesson_sync';

    public static function ragDocumentIdForLesson(string $lessonId): string
    {
        return 'TL_BG_' . $lessonId;
    }

    /**
     * Đồng bộ 1 chiều một bài giảng vào kho RAG.
     *
     * @return array{
     *   action: string,
     *   ma_bai_giang: string,
     *   ma_tai_lieu: string|null,
     *   indexed: bool,
     *   so_doan?: int|null,
     *   index_error?: string|null
     * }
     */
    public function syncLesson(string $lessonId, ?string $actorId = null, bool $triggerIndexing = true): array
    {
        $lessonId = trim($lessonId);
        if ($lessonId === '') {
            return [
                'action' => 'skipped_invalid',
                'ma_bai_giang' => $lessonId,
                'ma_tai_lieu' => null,
                'indexed' => false,
            ];
        }

        $docId = self::ragDocumentIdForLesson($lessonId);
        $validActorUuid = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;

        // Pha 1 (Transaction ngắn): cập nhật metadata tai_lieu_tri_thuc (hoặc thu hồi & dọn chunk nếu bài giảng không còn published)
        $syncState = UnitOfWork::withTransaction(function (PDO $pdo) use ($lessonId, $docId, $validActorUuid): array {
            $lessonStmt = $pdo->prepare(
                'SELECT b.ma_bai_giang, b.ma_chu_de, b.tieu_de, b.mo_ta, b.noi_dung,
                        b.trang_thai, b.muc_truy_cap, b.cms_published_key_points,
                        c.ma_mon, c.ten_chu_de, c.khoi_lop,
                        c.trang_thai AS topic_status,
                        m.trang_thai AS subject_status,
                        k.trang_thai AS course_status
                 FROM bai_giang b
                 JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
                 JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                 LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                 WHERE b.ma_bai_giang = :lid
                 LIMIT 1'
            );
            $lessonStmt->execute([':lid' => $lessonId]);
            $lesson = $lessonStmt->fetch(PDO::FETCH_ASSOC);

            $existingStmt = $pdo->prepare(
                "SELECT ma_tai_lieu, COALESCE(nguon_loai, 'manual') AS nguon_loai,
                        ma_bai_giang_nguon, trang_thai, da_duyet, so_doan, rag_job_state
                 FROM tai_lieu_tri_thuc
                 WHERE ma_bai_giang_nguon = :lid OR ma_tai_lieu = :docId
                 ORDER BY CASE WHEN ma_bai_giang_nguon = :lid THEN 0 ELSE 1 END
                 LIMIT 1
                 FOR UPDATE"
            );
            $existingStmt->execute([':lid' => $lessonId, ':docId' => $docId]);
            $existing = $existingStmt->fetch(PDO::FETCH_ASSOC) ?: null;

            // Bảo vệ tuyệt đối: không bao giờ ghi đè tài liệu nạp tay (`nguon_loai = 'manual'`)
            if ($existing !== null && ($existing['nguon_loai'] ?? 'manual') !== self::SOURCE_KIND_LESSON) {
                return [
                    'action' => 'skipped_manual_collision',
                    'ma_bai_giang' => $lessonId,
                    'ma_tai_lieu' => (string)$existing['ma_tai_lieu'],
                    'needs_indexing' => false,
                ];
            }

            $targetDocId = $existing !== null ? (string)$existing['ma_tai_lieu'] : $docId;

            // Trường hợp 1: Bài giảng không tồn tại hoặc bài giảng / chuỗi chủ đề-môn-khóa không còn published -> thu hồi & dọn chunk
            $hierarchyPublished = is_array($lesson)
                && (string)($lesson['trang_thai'] ?? '') === 'published'
                && (string)($lesson['topic_status'] ?? 'published') === 'published'
                && (string)($lesson['subject_status'] ?? 'published') === 'published'
                && ($lesson['course_status'] === null || (string)$lesson['course_status'] === 'published');

            if (!$hierarchyPublished) {
                if ($existing === null) {
                    return [
                        'action' => 'skipped_unpublished',
                        'ma_bai_giang' => $lessonId,
                        'ma_tai_lieu' => null,
                        'needs_indexing' => false,
                    ];
                }

                $pdo->prepare(
                    "UPDATE tai_lieu_tri_thuc
                     SET trang_thai = 'revoked',
                         da_duyet = false,
                         thu_hoi_luc = NOW(),
                         so_doan = 0,
                         updated_at = NOW()
                     WHERE ma_tai_lieu = :id
                       AND nguon_loai = 'lesson_sync'"
                )->execute([':id' => $targetDocId]);

                $pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')
                    ->execute([':id' => $targetDocId]);

                try {
                    (new AIRepository($pdo))->invalidateSemanticCacheForDoc($targetDocId);
                } catch (\Throwable) {
                    // Non-fatal: bỏ qua nếu bảng rag_semantic_cache chưa khởi tạo
                }

                return [
                    'action' => 'revoked',
                    'ma_bai_giang' => $lessonId,
                    'ma_tai_lieu' => $targetDocId,
                    'needs_indexing' => false,
                ];
            }

            // Trường hợp 2: Bài giảng đang published -> tổng hợp nội dung sạch & upsert bản ghi `lesson_sync`
            $keyPoints = $this->resolveKeyPoints($lessonId, $lesson['cms_published_key_points'] ?? null);
            $markdown = self::buildLessonMarkdown($lesson, $keyPoints);

            if (trim($markdown) === '') {
                return [
                    'action' => 'skipped_empty',
                    'ma_bai_giang' => $lessonId,
                    'ma_tai_lieu' => $existing ? $targetDocId : null,
                    'needs_indexing' => false,
                ];
            }

            $title = trim((string)($lesson['tieu_de'] ?? $lessonId));
            $topicId = trim((string)($lesson['ma_chu_de'] ?? '')) ?: null;
            $subjectId = trim((string)($lesson['ma_mon'] ?? '')) ?: null;
            $rawGrade = isset($lesson['khoi_lop']) && is_numeric($lesson['khoi_lop']) ? (int)$lesson['khoi_lop'] : null;
            $grade = in_array($rawGrade, [10, 11, 12], true) ? $rawGrade : null;
            $rawTier = strtolower(trim((string)($lesson['muc_truy_cap'] ?? 'free')));
            $accessTier = in_array($rawTier, ['public', 'free', 'vip'], true) ? $rawTier : 'free';

            $upsert = $pdo->prepare(
                "INSERT INTO tai_lieu_tri_thuc (
                   ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                   nguon, giay_phep, loai_tep, trang_thai, da_duyet, muc_truy_cap,
                   nguon_loai, ma_bai_giang_nguon, nguoi_duyet, duyet_luc, thu_hoi_luc,
                   created_by, updated_at
                 )
                 VALUES (
                   :id, :title, :content, :topic, :subj, :grade,
                   'Bài giảng hệ thống Astrapeidia', 'Nội bộ Astrapeidia · GDPT 2018', 'md',
                   'approved', true, :tier,
                   'lesson_sync', :lid, CAST(:actor AS uuid), NOW(), NULL,
                   CAST(:actor AS uuid), NOW()
                 )
                 ON CONFLICT (ma_tai_lieu) DO UPDATE SET
                   ten_tai_lieu = EXCLUDED.ten_tai_lieu,
                   noi_dung = EXCLUDED.noi_dung,
                   ma_chu_de = EXCLUDED.ma_chu_de,
                   ma_mon = EXCLUDED.ma_mon,
                   khoi_lop = EXCLUDED.khoi_lop,
                   nguon = EXCLUDED.nguon,
                   giay_phep = EXCLUDED.giay_phep,
                   loai_tep = EXCLUDED.loai_tep,
                   trang_thai = 'approved',
                   da_duyet = true,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   ma_bai_giang_nguon = EXCLUDED.ma_bai_giang_nguon,
                   nguoi_duyet = COALESCE(CAST(:actor AS uuid), tai_lieu_tri_thuc.nguoi_duyet),
                   duyet_luc = COALESCE(tai_lieu_tri_thuc.duyet_luc, NOW()),
                   thu_hoi_luc = NULL,
                   updated_at = NOW()
                 WHERE tai_lieu_tri_thuc.nguon_loai = 'lesson_sync'
                 RETURNING ma_tai_lieu, so_doan, rag_job_state, rag_version"
            );
            $upsert->bindValue(':id', $targetDocId);
            $upsert->bindValue(':title', $title);
            $upsert->bindValue(':content', $markdown);
            $upsert->bindValue(':topic', $topicId);
            $upsert->bindValue(':subj', $subjectId);
            if ($grade !== null) {
                $upsert->bindValue(':grade', $grade, PDO::PARAM_INT);
            } else {
                $upsert->bindValue(':grade', null, PDO::PARAM_NULL);
            }
            $upsert->bindValue(':tier', $accessTier);
            $upsert->bindValue(':lid', $lessonId);
            $upsert->bindValue(':actor', $validActorUuid);
            $upsert->execute();
            $saved = $upsert->fetch(PDO::FETCH_ASSOC);

            if (!is_array($saved)) {
                return [
                    'action' => 'skipped_manual_collision',
                    'ma_bai_giang' => $lessonId,
                    'ma_tai_lieu' => $targetDocId,
                    'needs_indexing' => false,
                ];
            }

            try {
                (new AIRepository($pdo))->invalidateSemanticCacheForDoc($targetDocId);
            } catch (\Throwable) {
                // Non-fatal: bỏ qua nếu bảng rag_semantic_cache chưa khởi tạo
            }

            $needsIndexing = ((int)($saved['so_doan'] ?? 0) === 0)
                || ((string)($saved['rag_job_state'] ?? 'idle') !== 'ready');

            return [
                'action' => $existing === null ? 'created' : 'updated',
                'ma_bai_giang' => $lessonId,
                'ma_tai_lieu' => $targetDocId,
                'needs_indexing' => $needsIndexing,
            ];
        });

        $result = [
            'action' => $syncState['action'],
            'ma_bai_giang' => $syncState['ma_bai_giang'],
            'ma_tai_lieu' => $syncState['ma_tai_lieu'],
            'indexed' => false,
            'so_doan' => null,
            'index_error' => null,
        ];

        // Pha 2 (NGOÀI DB Transaction, non-fatal): đồng bộ xóa cache RAM Python AI khi thu hồi/cập nhật bài giảng
        if (
            in_array((string)$syncState['action'], ['revoked', 'updated'], true)
            && is_string($syncState['ma_tai_lieu'])
            && $syncState['ma_tai_lieu'] !== ''
        ) {
            AIService::invalidatePythonRagCacheForDocs([$syncState['ma_tai_lieu']]);
        }

        // Pha 2b (NGOÀI DB Transaction, non-fatal): lập chỉ mục (hàng đợi bất đồng bộ hoặc sync) khi cần
        if ($triggerIndexing && !empty($syncState['needs_indexing']) && is_string($syncState['ma_tai_lieu'])) {
            try {
                $idx = (new AIService())->enqueueRagIndexing($syncState['ma_tai_lieu']);
                $result['indexed'] = empty($idx['queued']);
                $result['queued'] = !empty($idx['queued']);
                $result['so_doan'] = isset($idx['so_doan']) ? (int)$idx['so_doan'] : null;
            } catch (\Throwable $e) {
                // Non-fatal: bản ghi đồng bộ đã được lưu, có thể lập chỉ mục lại khi AI service sẵn sàng
                $result['index_error'] = $e->getMessage();
            }
        }

        return $result;
    }

    /**
     * Đồng bộ hàng loạt toàn bộ bài giảng (dùng cho lệnh `php artisan rag:sync-lessons`).
     *
     * @return array{total: int, created: int, updated: int, revoked: int, skipped: int, indexed: int, index_failed: int}
     */
    public function syncAllLessons(bool $triggerIndexing = false, int $limit = 0): array
    {
        $pdo = DatabaseConnection::getInstance();
        $sql = 'SELECT ma_bai_giang FROM bai_giang ORDER BY updated_at DESC, ma_bai_giang ASC';
        if ($limit > 0) {
            $sql .= ' LIMIT ' . (int)$limit;
        }
        $lessonIds = $pdo->query($sql)->fetchAll(PDO::FETCH_COLUMN) ?: [];

        $stats = [
            'total' => count($lessonIds),
            'created' => 0,
            'updated' => 0,
            'revoked' => 0,
            'skipped' => 0,
            'indexed' => 0,
            'index_failed' => 0,
        ];

        foreach ($lessonIds as $lid) {
            $res = $this->syncLesson((string)$lid, null, $triggerIndexing);
            match ($res['action']) {
                'created' => $stats['created']++,
                'updated' => $stats['updated']++,
                'revoked' => $stats['revoked']++,
                default => $stats['skipped']++,
            };
            if (!empty($res['indexed'])) {
                $stats['indexed']++;
            } elseif (!empty($res['index_error'])) {
                $stats['index_failed']++;
            }
        }

        return $stats;
    }

    /**
     * Tổng hợp bài giảng thành văn bản Markdown chuẩn, bảo toàn công thức LaTeX (`$...$`, `$$...$$`, `<`, `>`).
     *
     * @param array<string, mixed> $lesson
     * @param array<int, array<string, mixed>> $keyPoints
     */
    public static function buildLessonMarkdown(array $lesson, array $keyPoints = []): string
    {
        $sections = [];
        $title = trim((string)($lesson['tieu_de'] ?? ''));
        $topicName = trim((string)($lesson['ten_chu_de'] ?? ''));
        $desc = self::cleanRichText((string)($lesson['mo_ta'] ?? ''));
        $body = self::cleanRichText((string)($lesson['noi_dung'] ?? ''));

        if ($title !== '') {
            $sections[] = '# ' . $title;
        }
        if ($topicName !== '') {
            $sections[] = 'Chủ đề: ' . $topicName;
        }
        if ($desc !== '') {
            $sections[] = $desc;
        }
        if ($body !== '') {
            $sections[] = $body;
        }

        if ($keyPoints !== []) {
            $kpLines = ['## Kiến thức trọng tâm'];
            foreach ($keyPoints as $idx => $kp) {
                if (!is_array($kp)) {
                    continue;
                }
                $kpTitle = trim((string)($kp['title'] ?? ''));
                $kpContent = self::cleanRichText((string)($kp['content'] ?? ''));
                $formulas = is_array($kp['formulas'] ?? null)
                    ? array_values(array_filter(array_map(static fn($f): string => trim((string)$f), $kp['formulas'])))
                    : [];

                if ($kpTitle === '' && $kpContent === '' && $formulas === []) {
                    continue;
                }

                $block = [];
                $block[] = '### ' . ($idx + 1) . '. ' . ($kpTitle !== '' ? $kpTitle : 'Mục trọng tâm');
                if ($kpContent !== '') {
                    $block[] = $kpContent;
                }
                if ($formulas !== []) {
                    $block[] = 'Công thức: ' . implode('; ', $formulas);
                }
                $kpLines[] = implode("\n", $block);
            }
            if (count($kpLines) > 1) {
                $sections[] = implode("\n\n", $kpLines);
            }
        }

        return trim(implode("\n\n", $sections));
    }

    /**
     * Gỡ thẻ HTML bố cục mà KHÔNG làm hỏng toán tử `<`, `>` trong công thức Toán/Lý/Hóa.
     */
    private static function cleanRichText(string $raw): string
    {
        $text = trim($raw);
        if ($text === '') {
            return '';
        }
        // Chuyển thẻ ngắt đoạn/xuống dòng HTML thành xuống dòng Markdown trước khi gỡ thẻ
        $text = preg_replace('~<br\s*/?>~i', "\n", $text) ?? $text;
        $text = preg_replace('~</(?:p|div|h[1-6]|li|tr|blockquote|section|article)>~i', "\n\n", $text) ?? $text;
        $text = preg_replace('~<(?:li)\b[^>]*>~i', '- ', $text) ?? $text;
        // Chỉ gỡ thẻ HTML thật (bắt đầu bằng tên thẻ chuẩn), tránh nuốt biểu thức như `$x < 5$`
        $text = preg_replace(
            '~</?(?:p|div|span|strong|em|b|i|u|s|sup|sub|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|a|img|blockquote|pre|code|hr|section|article|figure|figcaption)\b[^>]*>~i',
            '',
            $text
        ) ?? $text;
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace("/\r\n?/", "\n", $text) ?? $text;
        $text = preg_replace("/[ \t]+\n/", "\n", $text) ?? $text;
        $text = preg_replace("/\n{3,}/", "\n\n", $text) ?? $text;

        return trim($text);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function resolveKeyPoints(string $lessonId, mixed $publishedJson): array
    {
        if (is_string($publishedJson) && trim($publishedJson) !== '') {
            $decoded = json_decode($publishedJson, true);
            return is_array($decoded) ? $decoded : [];
        }
        if (is_array($publishedJson)) {
            return $publishedJson;
        }
        try {
            $legacy = (new CurriculumService())->legacyLessonKeyPoints($lessonId);
            return is_array($legacy['items'] ?? null) ? $legacy['items'] : [];
        } catch (\Throwable) {
            return [];
        }
    }
}
