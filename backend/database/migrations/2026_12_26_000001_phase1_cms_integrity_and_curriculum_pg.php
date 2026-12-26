<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Modules\Curriculum\Services\CurriculumService;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Tạo bảng PostgreSQL thay thế lưu trữ JSON phẳng cho bình luận & câu hỏi bài giảng
        $db->unprepared(<<<'SQL'
CREATE TABLE IF NOT EXISTS bai_giang_binh_luan (
    id             text PRIMARY KEY,
    ma_bai_giang   text NOT NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE RESTRICT,
    ma_tai_khoan   uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    ten_nguoi_dung text NOT NULL DEFAULT 'Học sinh',
    vai_tro        text NOT NULL DEFAULT 'student',
    noi_dung       text NOT NULL,
    parent_id      text NULL,
    luot_thich     integer NOT NULL DEFAULT 0 CHECK (luot_thich >= 0),
    deleted_at     timestamptz NULL,
    deleted_by     uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bai_giang_binh_luan_lesson_idx
    ON bai_giang_binh_luan (ma_bai_giang, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS bai_giang_cau_hoi (
    id             text PRIMARY KEY,
    ma_bai_giang   text NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE RESTRICT,
    ma_chu_de      text NULL,
    ma_mon         text NOT NULL,
    khoi_lop       smallint NOT NULL DEFAULT 12 CHECK (khoi_lop IN (10, 11, 12)),
    source_type    text NOT NULL DEFAULT 'lesson' CHECK (source_type IN ('lesson', 'extended', 'past_exam')),
    trang_thai     text NOT NULL DEFAULT 'published' CHECK (trang_thai IN ('draft', 'published', 'archived')),
    phien_ban      integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
    payload        jsonb NOT NULL,
    created_by     uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    updated_by     uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bai_giang_cau_hoi_lesson_idx
    ON bai_giang_cau_hoi (ma_bai_giang)
    WHERE trang_thai <> 'archived';

CREATE INDEX IF NOT EXISTS bai_giang_cau_hoi_filter_idx
    ON bai_giang_cau_hoi (ma_mon, ma_chu_de, source_type)
    WHERE trang_thai <> 'archived';
SQL);

        // 2. Bảo vệ dữ liệu học tập khỏi xóa cứng: chuyển ON DELETE CASCADE -> ON DELETE RESTRICT
        $db->unprepared(<<<'SQL'
DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT c.conname,
               src.relname AS src_table,
               a_src.attname AS src_col,
               tgt.relname AS tgt_table,
               a_tgt.attname AS tgt_col
        FROM pg_constraint c
        JOIN pg_class src ON src.oid = c.conrelid
        JOIN pg_namespace ns ON ns.oid = src.relnamespace AND ns.nspname = 'public'
        JOIN pg_class tgt ON tgt.oid = c.confrelid
        JOIN pg_attribute a_src ON a_src.attrelid = c.conrelid AND a_src.attnum = c.conkey[1]
        JOIN pg_attribute a_tgt ON a_tgt.attrelid = c.confrelid AND a_tgt.attnum = c.confkey[1]
        WHERE c.contype = 'f'
          AND c.confdeltype = 'c'
          AND (
              (src.relname = 'chu_de' AND a_src.attname = 'ma_mon' AND tgt.relname = 'mon_hoc')
              OR (src.relname = 'bai_giang' AND a_src.attname = 'ma_chu_de' AND tgt.relname = 'chu_de')
              OR (src.relname = 'tien_do_bai_giang' AND a_src.attname = 'ma_bai_giang' AND tgt.relname = 'bai_giang')
          )
    LOOP
        EXECUTE format(
            'ALTER TABLE public.%I DROP CONSTRAINT %I',
            rec.src_table,
            rec.conname
        );
        EXECUTE format(
            'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.%I(%I) ON DELETE RESTRICT',
            rec.src_table,
            rec.conname,
            rec.src_col,
            rec.tgt_table,
            rec.tgt_col
        );
    END LOOP;
END $$;
SQL);

        // 3. Đảm bảo tuyệt đối tách bạch quyền Separation of Duties: qtv không nắm quyền nghiệp vụ CMS/Feedback
        $db->unprepared(<<<'SQL'
DELETE FROM role_permissions
WHERE role_id = 'qtv'
  AND permission_id IN (
      'feedback.send',
      'feedback.manage',
      'cms.lessons',
      'cms.questions',
      'cms.grading',
      'cms.rag',
      'cms.rules',
      'cms.reports'
  );
SQL);

        // 4. Di trú idempotent dữ liệu JSON cũ từ storage/app/curriculum/ sang PostgreSQL
        $this->migrateLegacyCurriculumJson($db);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS bai_giang_cau_hoi_filter_idx;
DROP INDEX IF EXISTS bai_giang_cau_hoi_lesson_idx;
DROP TABLE IF EXISTS bai_giang_cau_hoi;

DROP INDEX IF EXISTS bai_giang_binh_luan_lesson_idx;
DROP TABLE IF EXISTS bai_giang_binh_luan;
SQL);
    }

    private function migrateLegacyCurriculumJson(\Illuminate\Database\Connection $db): void
    {
        $storageDir = storage_path('app' . DIRECTORY_SEPARATOR . 'curriculum');
        if (!is_dir($storageDir)) {
            return;
        }

        // Danh sách ma_bai_giang hợp lệ hiện có trong PostgreSQL để chống lỗi khóa ngoại với dữ liệu mồ côi
        $existingLessonIds = array_fill_keys(
            array_map('strval', $db->table('bai_giang')->pluck('ma_bai_giang')->all()),
            true
        );

        // 4a. lesson_knowledge.json -> bai_giang.cms_published_key_points (chỉ điền nếu đang NULL)
        $knowledgePath = $storageDir . DIRECTORY_SEPARATOR . 'lesson_knowledge.json';
        if (is_file($knowledgePath)) {
            $raw = file_get_contents($knowledgePath);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $hasCol = $db->getSchemaBuilder()->hasColumn('bai_giang', 'cms_published_key_points');
                if ($hasCol) {
                    foreach ($decoded as $lessonId => $items) {
                        $lid = trim((string) $lessonId);
                        if ($lid === '' || !isset($existingLessonIds[$lid]) || !is_array($items)) {
                            continue;
                        }
                        $clean = CurriculumService::normalizeLessonKeyPoints($lid, $items);
                        $db->table('bai_giang')
                            ->where('ma_bai_giang', $lid)
                            ->whereNull('cms_published_key_points')
                            ->update([
                                'cms_published_key_points' => json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                            ]);
                    }
                }
            }
        }

        // 4b. lesson_questions.json -> bai_giang_cau_hoi (ma_bai_giang mồ côi tự gán NULL)
        $questionsPath = $storageDir . DIRECTORY_SEPARATOR . 'lesson_questions.json';
        if (is_file($questionsPath)) {
            $raw = file_get_contents($questionsPath);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $pdo = $db->getPdo();
                $stmt = $pdo->prepare(
                    'INSERT INTO bai_giang_cau_hoi (
                       id, ma_bai_giang, ma_chu_de, ma_mon, khoi_lop, source_type, trang_thai, payload
                     )
                     VALUES (:id, :lesson_id, :chapter_id, :subject_id, :grade, :source_type, :status, CAST(:payload AS jsonb))
                     ON CONFLICT (id) DO NOTHING'
                );

                foreach ($decoded as $q) {
                    if (!is_array($q)) {
                        continue;
                    }
                    $id = trim((string) ($q['id'] ?? ''));
                    $subjectId = trim((string) ($q['subjectId'] ?? ''));
                    if ($id === '' || $subjectId === '') {
                        continue;
                    }
                    $rawLessonId = isset($q['lessonId']) && is_string($q['lessonId']) ? trim($q['lessonId']) : '';
                    $lessonId = ($rawLessonId !== '' && isset($existingLessonIds[$rawLessonId])) ? $rawLessonId : null;
                    $chapterId = isset($q['chapterId']) && is_string($q['chapterId']) && trim($q['chapterId']) !== ''
                        ? trim($q['chapterId'])
                        : null;
                    $grade = (int) ($q['grade'] ?? 12);
                    if (!in_array($grade, [10, 11, 12], true)) {
                        $grade = 12;
                    }
                    $sourceType = (string) ($q['sourceType'] ?? 'lesson');
                    if (!in_array($sourceType, ['lesson', 'extended', 'past_exam'], true)) {
                        $sourceType = 'lesson';
                    }
                    $status = (string) ($q['status'] ?? 'published');
                    if (!in_array($status, ['draft', 'published', 'archived'], true)) {
                        $status = 'published';
                    }

                    $stmt->execute([
                        ':id' => $id,
                        ':lesson_id' => $lessonId,
                        ':chapter_id' => $chapterId,
                        ':subject_id' => $subjectId,
                        ':grade' => $grade,
                        ':source_type' => $sourceType,
                        ':status' => $status,
                        ':payload' => json_encode($q, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
                    ]);
                }
            }
        }

        // 4c. lesson_comments.json -> bai_giang_binh_luan (bỏ qua an toàn nếu ma_bai_giang không tồn tại)
        $commentsPath = $storageDir . DIRECTORY_SEPARATOR . 'lesson_comments.json';
        if (is_file($commentsPath)) {
            $raw = file_get_contents($commentsPath);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $existingAccountIds = array_fill_keys(
                    array_map('strval', $db->table('accounts')->pluck('id')->all()),
                    true
                );
                $pdo = $db->getPdo();
                $stmt = $pdo->prepare(
                    'INSERT INTO bai_giang_binh_luan (
                       id, ma_bai_giang, ma_tai_khoan, ten_nguoi_dung, vai_tro, noi_dung, parent_id, luot_thich, created_at
                     )
                     VALUES (:id, :lesson_id, CAST(:account_id AS uuid), :user_name, :user_role, :content, :parent_id, :likes, :created_at)
                     ON CONFLICT (id) DO NOTHING'
                );

                foreach ($decoded as $lessonId => $comments) {
                    $lid = trim((string) $lessonId);
                    if ($lid === '' || !isset($existingLessonIds[$lid]) || !is_array($comments)) {
                        continue;
                    }
                    foreach ($comments as $c) {
                        if (!is_array($c)) {
                            continue;
                        }
                        $cid = trim((string) ($c['id'] ?? ''));
                        $content = trim((string) ($c['content'] ?? ''));
                        if ($cid === '' || $content === '') {
                            continue;
                        }
                        $rawUid = isset($c['userId']) && is_string($c['userId']) ? trim($c['userId']) : '';
                        $uid = ($rawUid !== '' && Str::isUuid($rawUid) && isset($existingAccountIds[$rawUid]))
                            ? $rawUid
                            : null;
                        $createdAtRaw = isset($c['createdAt']) && is_string($c['createdAt']) ? trim($c['createdAt']) : '';
                        $ts = $createdAtRaw !== '' ? strtotime($createdAtRaw) : false;
                        $createdAt = $ts !== false ? date('c', $ts) : date('c');

                        $stmt->execute([
                            ':id' => $cid,
                            ':lesson_id' => $lid,
                            ':account_id' => $uid,
                            ':user_name' => trim((string) ($c['userName'] ?? 'Học sinh')) ?: 'Học sinh',
                            ':user_role' => trim((string) ($c['userRole'] ?? 'student')) ?: 'student',
                            ':content' => $content,
                            ':parent_id' => isset($c['parentId']) && is_string($c['parentId']) && trim($c['parentId']) !== ''
                                ? trim($c['parentId'])
                                : null,
                            ':likes' => max(0, (int) ($c['likes'] ?? 0)),
                            ':created_at' => $createdAt,
                        ]);
                    }
                }
            }
        }
    }
};
