<?php

declare(strict_types=1);

namespace Scholyx\Modules\Curriculum\Services;

use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * CurriculumService — Nghiệp vụ quản lý & đồng bộ học liệu lớp 12 trong thư mục bảo mật
 * (`storage/app/curriculum/`): kiến thức trọng tâm + ảnh minh họa, bình luận bài giảng,
 * ngân hàng câu hỏi 70/30 và bộ đề thi thật các năm.
 */
final class CurriculumService
{
    private string $storageDir;
    private bool $customStorage;

    public function __construct(?string $storageDir = null)
    {
        $this->customStorage = $storageDir !== null;
        $this->storageDir = $storageDir ?: dirname(__DIR__, 4) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . 'curriculum';
        if (!is_dir($this->storageDir)) {
            @mkdir($this->storageDir, 0775, true);
        }
    }

    /** Đọc an toàn tệp JSON trong thư mục học liệu bảo mật. */
    private function readJson(string $filename, array $default = []): array
    {
        $path = $this->storageDir . DIRECTORY_SEPARATOR . $filename;
        if (!is_file($path)) {
            return $default;
        }
        $raw = file_get_contents($path);
        if (!is_string($raw) || trim($raw) === '') {
            return $default;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : $default;
    }

    /** Ghi nguyên tử (atomic write + lock) để tránh hỏng dữ liệu khi nhiều QTND cập nhật đồng thời. */
    private function writeJson(string $filename, array $data): void
    {
        $path = $this->storageDir . DIRECTORY_SEPARATOR . $filename;
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        if ($encoded === false) {
            throw new BadRequestException('Không thể mã hóa dữ liệu JSON.');
        }
        file_put_contents($path, $encoded, LOCK_EX);
    }

    // -------------------------------------------------------------------------
    // 1. KIẾN THỨC TRỌNG TÂM & HÌNH ẢNH MINH HỌA (QTND quản lý -> đồng bộ HS)
    // -------------------------------------------------------------------------

    /** Lấy danh sách đầu mục kiến thức trọng tâm của một bài giảng. */
    public function getLessonKeyPoints(string $lessonId, ?string $accountId = null, bool $legacyOnly = false): array
    {
        if ($this->usesPublishedProjection()) {
            $row = $this->keyPointQuery($lessonId)->first();
            if ($row?->cms_published_key_points !== null) {
                if ($legacyOnly) return ['lessonId' => $lessonId, 'items' => []];
                $visible = $row->trang_thai === 'published' && ($row->muc_truy_cap === 'public'
                    || ($accountId && ($row->muc_truy_cap === 'free'
                        || (new LessonRepository(DatabaseConnection::getInstance()))->hasActiveVipEntitlement($accountId))));
                return ['lessonId' => $lessonId, 'items' => $visible
                    ? json_decode($row->cms_published_key_points, true, flags: JSON_THROW_ON_ERROR) : []];
            }
        }
        return $this->legacyLessonKeyPoints($lessonId);
    }

    public function legacyLessonKeyPoints(string $lessonId): array
    {
        $all = $this->readJson('lesson_knowledge.json', []);
        return [
            'lessonId' => $lessonId,
            'items' => isset($all[$lessonId]) && is_array($all[$lessonId]) ? $all[$lessonId] : [],
        ];
    }

    /** QTND cập nhật / upload kiến thức trọng tâm + hình ảnh minh họa (bắt buộc ghi nguồn nếu có ảnh). */
    public function saveLessonKeyPoints(string $lessonId, array $items): array
    {
        if (trim($lessonId) === '') {
            throw new BadRequestException('Thiếu mã bài giảng.');
        }
        $clean = self::normalizeLessonKeyPoints($lessonId, $items);
        if ($this->usesPublishedProjection()) {
            $result = \Illuminate\Support\Facades\DB::connection('pgsql')->transaction(function () use ($lessonId, $clean): array {
                $row = $this->keyPointQuery($lessonId)->lockForUpdate()->first();
                if ($row?->cms_published_key_points !== null) {
                    $this->keyPointQuery($lessonId)->update([
                        'cms_published_key_points' => json_encode($clean, JSON_THROW_ON_ERROR),
                        'phien_ban' => \Illuminate\Support\Facades\DB::raw('phien_ban + 1'),
                        'updated_at' => now(),
                    ]);
                    return ['lessonId' => $lessonId, 'items' => $clean, 'updatedAt' => date('c')];
                }
                $saved = $this->saveLegacyLessonKeyPoints($lessonId, $clean);
                // A legacy edit must invalidate an already captured base, even before first G4 publish.
                if ($row) {
                    $this->keyPointQuery($lessonId)->increment('phien_ban');
                }
                return $saved;
            });

            try {
                (new \Scholyx\Modules\AI\Services\LessonRagSyncService())->syncLesson($lessonId, null, triggerIndexing: true);
            } catch (\Throwable) {
                // Non-fatal: lưu kiến thức trọng tâm không bị chặn bởi AI service
            }

            return $result;
        }
        return $this->saveLegacyLessonKeyPoints($lessonId, $clean);
    }

    /** Called only after the lesson detail service authorizes this lesson, inside its read snapshot. */
    public function projectedKeyPoints(string $lessonId): ?array
    {
        if (!$this->usesPublishedProjection()) return null;
        $value = $this->keyPointQuery($lessonId)->value('cms_published_key_points');
        return $value === null ? null : json_decode($value, true, flags: JSON_THROW_ON_ERROR);
    }

    private function usesPublishedProjection(): bool
    {
        return !$this->customStorage && \Illuminate\Support\Facades\DB::connection('pgsql')
            ->getSchemaBuilder()->hasColumn('bai_giang', 'cms_published_key_points');
    }

    private function keyPointQuery(string $lessonId): \Illuminate\Database\Query\Builder
    {
        return \Illuminate\Support\Facades\DB::connection('pgsql')->table('bai_giang')->where('ma_bai_giang', $lessonId);
    }

    public static function normalizeLessonKeyPoints(string $lessonId, array $items): array
    {
        $clean = [];
        foreach (array_values($items) as $idx => $item) {
            if (!is_array($item)) {
                continue;
            }
            $title = trim(strip_tags((string)($item['title'] ?? '')));
            $content = trim((string)($item['content'] ?? ''));
            if ($title === '' || $content === '') {
                continue;
            }
            $entry = [
                'id' => trim((string)($item['id'] ?? "{$lessonId}_KP_" . ($idx + 1))),
                'order' => $idx + 1,
                'title' => $title,
                'category' => in_array($item['category'] ?? '', ['khai_niem', 'cong_thuc', 'phuong_phap', 'vi_du', 'luu_y'], true)
                    ? $item['category']
                    : 'khai_niem',
                'content' => $content,
                'videoTimestampSec' => max(0, (int)($item['videoTimestampSec'] ?? 0)),
            ];
            if (!empty($item['formulas']) && is_array($item['formulas'])) {
                $entry['formulas'] = array_values(array_filter(array_map('trim', $item['formulas'])));
            }
            if (!empty($item['image']) && is_array($item['image']) && !empty($item['image']['url'])) {
                $imgUrl = trim((string)$item['image']['url']);
                if (preg_match('#^https?://#i', $imgUrl)) {
                    $entry['image'] = [
                        'url' => $imgUrl,
                        'caption' => trim(strip_tags((string)($item['image']['caption'] ?? 'Hình minh họa kiến thức'))),
                        'sourceName' => trim(strip_tags((string)($item['image']['sourceName'] ?? 'Nguồn Internet'))),
                        'sourceUrl' => trim((string)($item['image']['sourceUrl'] ?? $imgUrl)),
                    ];
                }
            }
            $clean[] = $entry;
        }

        return $clean;
    }

    private function saveLegacyLessonKeyPoints(string $lessonId, array $clean): array
    {
        $all = $this->readJson('lesson_knowledge.json', []);
        $all[$lessonId] = $clean;
        $this->writeJson('lesson_knowledge.json', $all);

        return [
            'lessonId' => $lessonId,
            'items' => $clean,
            'updatedAt' => date('c'),
        ];
    }

    // -------------------------------------------------------------------------
    // 2. BÌNH LUẬN BÀI GIẢNG (Học sinh thảo luận + QTND/QTV kiểm duyệt)
    // -------------------------------------------------------------------------

    public function listComments(string $lessonId): array
    {
        $all = $this->readJson('lesson_comments.json', []);
        $items = isset($all[$lessonId]) && is_array($all[$lessonId]) ? $all[$lessonId] : [];
        return ['lessonId' => $lessonId, 'items' => $items];
    }

    public function addComment(string $lessonId, array $account, array $body): array
    {
        $content = trim(strip_tags((string)($body['content'] ?? '')));
        if ($content === '' || mb_strlen($content) > 1000) {
            throw new BadRequestException('Nội dung bình luận phải từ 1 đến 1000 ký tự.');
        }
        $comment = [
            'id' => 'CMT_' . bin2hex(random_bytes(6)),
            'lessonId' => $lessonId,
            'userId' => (string)($account['id'] ?? 'user'),
            'userName' => (string)($account['ho_ten'] ?? $account['name'] ?? $account['email'] ?? 'Học sinh'),
            'userRole' => (string)($account['vai_tro'] ?? $account['role'] ?? 'student'),
            'content' => $content,
            'createdAt' => date('Y-m-d H:i'),
            'likes' => 0,
            'parentId' => isset($body['parentId']) && is_string($body['parentId']) ? trim($body['parentId']) : null,
        ];

        $all = $this->readJson('lesson_comments.json', []);
        if (!isset($all[$lessonId]) || !is_array($all[$lessonId])) {
            $all[$lessonId] = [];
        }
        array_unshift($all[$lessonId], $comment);
        $this->writeJson('lesson_comments.json', $all);

        return ['comment' => $comment];
    }

    public function deleteComment(string $lessonId, string $commentId): array
    {
        $all = $this->readJson('lesson_comments.json', []);
        if (!isset($all[$lessonId]) || !is_array($all[$lessonId])) {
            throw new NotFoundException('Không tìm thấy bình luận.');
        }
        $before = count($all[$lessonId]);
        $all[$lessonId] = array_values(array_filter(
            $all[$lessonId],
            static fn (array $c): bool => ($c['id'] ?? '') !== $commentId
        ));
        if (count($all[$lessonId]) === $before) {
            throw new NotFoundException('Không tìm thấy bình luận cần xóa.');
        }
        $this->writeJson('lesson_comments.json', $all);
        return ['ok' => true, 'deletedId' => $commentId];
    }

    // -------------------------------------------------------------------------
    // 3. CÂU HỎI BÀI GIẢNG & SINH BỘ ĐỀ LUYỆN TẬP NGẪU NHIÊN 70% / 30%
    // -------------------------------------------------------------------------

    public function getLessonQuestions(string $lessonId): array
    {
        $all = $this->readJson('lesson_questions.json', []);
        $matched = array_values(array_filter(
            $all,
            static fn (array $q): bool => ($q['lessonId'] ?? null) === $lessonId
        ));
        return ['lessonId' => $lessonId, 'total' => count($matched), 'items' => $matched];
    }

    /** Sinh bộ đề luyện tập ngẫu nhiên chuẩn 70% câu hỏi bài giảng + 30% mở rộng. */
    public function assemblePracticeSet7030(array $query): array
    {
        $subjectId = trim((string)($query['subjectId'] ?? ''));
        $chapterId = trim((string)($query['chapterId'] ?? ''));
        $lessonId = trim((string)($query['lessonId'] ?? ''));
        $count = max(5, min(50, (int)($query['count'] ?? 15)));

        $all = $this->readJson('lesson_questions.json', []);
        $filtered = array_values(array_filter($all, static function (array $q) use ($subjectId, $chapterId, $lessonId): bool {
            if ($subjectId !== '' && ($q['subjectId'] ?? '') !== $subjectId) {
                return false;
            }
            if ($chapterId !== '' && ($q['chapterId'] ?? '') !== $chapterId) {
                return false;
            }
            if ($lessonId !== '' && !empty($q['lessonId']) && $q['lessonId'] !== $lessonId) {
                return false;
            }
            return true;
        }));

        $lessonPool = array_values(array_filter($filtered, static fn (array $q): bool => ($q['sourceType'] ?? 'lesson') !== 'extended'));
        $extendedPool = array_values(array_filter($filtered, static fn (array $q): bool => ($q['sourceType'] ?? '') === 'extended'));

        shuffle($lessonPool);
        shuffle($extendedPool);

        $lessonTarget = (int)round($count * 0.7);
        $extendedTarget = max(0, $count - $lessonTarget);

        $pickedLesson = array_slice($lessonPool, 0, $lessonTarget);
        $pickedExtended = array_slice($extendedPool, 0, $extendedTarget);
        $selected = array_merge($pickedLesson, $pickedExtended);

        if (count($selected) < $count) {
            $usedIds = array_column($selected, 'id');
            $rest = array_values(array_filter($filtered, static fn (array $q): bool => !in_array($q['id'] ?? '', $usedIds, true)));
            shuffle($rest);
            $selected = array_merge($selected, array_slice($rest, 0, $count - count($selected)));
        }

        shuffle($selected);

        return [
            'ratio' => ['lessonPercent' => 70, 'extendedPercent' => 30],
            'requestedCount' => $count,
            'lessonQuestionCount' => count($pickedLesson),
            'extendedQuestionCount' => count($pickedExtended),
            'items' => $selected,
        ];
    }

    /** QTND thêm câu hỏi vào ngân hàng câu hỏi bài giảng / mở rộng. */
    public function upsertQuestion(array $body): array
    {
        $content = trim((string)($body['content'] ?? ''));
        $subjectId = trim((string)($body['subjectId'] ?? ''));
        if ($content === '' || $subjectId === '') {
            throw new BadRequestException('Thiếu nội dung câu hỏi hoặc môn học.');
        }

        $id = trim((string)($body['id'] ?? ('Q_QTND_' . bin2hex(random_bytes(5)))));
        $question = [
            'id' => $id,
            'subjectId' => $subjectId,
            'grade' => (int)($body['grade'] ?? 12),
            'chapterId' => trim((string)($body['chapterId'] ?? '')),
            'lessonId' => isset($body['lessonId']) && $body['lessonId'] !== '' ? trim((string)$body['lessonId']) : null,
            'sourceType' => in_array($body['sourceType'] ?? '', ['lesson', 'extended', 'past_exam'], true) ? $body['sourceType'] : 'lesson',
            'topic' => trim((string)($body['topic'] ?? 'Tổng hợp')),
            'type' => in_array($body['type'] ?? '', ['choice', 'true_false', 'short_answer'], true) ? $body['type'] : 'choice',
            'level' => in_array($body['level'] ?? '', ['nhan_biet', 'thong_hieu', 'van_dung'], true) ? $body['level'] : 'thong_hieu',
            'content' => $content,
            'options' => is_array($body['options'] ?? null) ? array_values($body['options']) : null,
            'correctOptionIndex' => isset($body['correctOptionIndex']) ? (int)$body['correctOptionIndex'] : null,
            'propositions' => is_array($body['propositions'] ?? null) ? array_values($body['propositions']) : null,
            'shortAnswerKey' => isset($body['shortAnswerKey']) ? (string)$body['shortAnswerKey'] : null,
            'explanation' => trim((string)($body['explanation'] ?? '')),
            'accessTier' => (string)($body['accessTier'] ?? 'free'),
            'status' => (string)($body['status'] ?? 'published'),
            'points' => (float)($body['points'] ?? 0.25),
            'tags' => is_array($body['tags'] ?? null) ? array_values($body['tags']) : [],
        ];

        $all = $this->readJson('lesson_questions.json', []);
        $replaced = false;
        foreach ($all as $idx => $existing) {
            if (($existing['id'] ?? '') === $id) {
                $all[$idx] = $question;
                $replaced = true;
                break;
            }
        }
        if (!$replaced) {
            $all[] = $question;
        }
        $this->writeJson('lesson_questions.json', $all);

        return ['question' => $question, 'totalQuestions' => count($all)];
    }

    // -------------------------------------------------------------------------
    // 4. ĐỀ THI THẬT CÁC NĂM (Lưu file data riêng)
    // -------------------------------------------------------------------------

    public function listPastNationalExams(?string $subjectId = null): array
    {
        $exams = $this->readJson('past_national_exams.json', []);
        if ($subjectId !== null && trim($subjectId) !== '') {
            $exams = array_values(array_filter($exams, static fn (array $e): bool => ($e['subjectId'] ?? '') === $subjectId));
        }
        return ['items' => $exams, 'total' => count($exams)];
    }
}
