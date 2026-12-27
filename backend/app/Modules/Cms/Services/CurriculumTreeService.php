<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * CurriculumTreeService — Quản trị cây chương trình học 3 tầng:
 * `khoa_on_luyen` -> `mon_hoc` -> `chu_de` (phân cấp cha-con `ma_chu_de_cha`, cờ `la_trong_tam`, `thu_tu`).
 *
 * Nguyên tắc an toàn:
 * - Không bao giờ xóa cứng (tránh vỡ khóa ngoại ON DELETE RESTRICT / mất tiến độ học sinh).
 * - Chỉ hỗ trợ lưu trữ mềm (`trang_thai = 'archived'`) và kiểm tra vòng lặp cha-con chặt chẽ.
 * - Mọi thao tác ghi đều chạy trong transaction và ghi `audit_logs`.
 */
final class CurriculumTreeService
{
    private const CODE_REGEX = '/\A[A-Z0-9][A-Z0-9_-]{1,63}\z/';

    /**
     * @return array{
     *   courses: array<int, array<string, mixed>>,
     *   subjects: array<int, array<string, mixed>>,
     *   topics: array<int, array<string, mixed>>
     * }
     */
    public function tree(): array
    {
        $db = DB::connection('pgsql');

        $subjectCountByCourse = $db->table('mon_hoc')
            ->selectRaw('ma_khoa, COUNT(*)::int AS cnt')
            ->groupBy('ma_khoa')
            ->pluck('cnt', 'ma_khoa')
            ->all();

        $topicCountBySubject = $db->table('chu_de')
            ->selectRaw('ma_mon, COUNT(*)::int AS cnt')
            ->groupBy('ma_mon')
            ->pluck('cnt', 'ma_mon')
            ->all();

        $lessonCountByTopic = $db->table('bai_giang')
            ->selectRaw('ma_chu_de, COUNT(*)::int AS cnt')
            ->groupBy('ma_chu_de')
            ->pluck('cnt', 'ma_chu_de')
            ->all();

        $questionCountByTopic = $db->table('cau_hoi')
            ->where('trang_thai', '<>', 'archived')
            ->selectRaw('ma_chu_de, COUNT(*)::int AS cnt')
            ->groupBy('ma_chu_de')
            ->pluck('cnt', 'ma_chu_de')
            ->all();

        $courses = $db->table('khoa_on_luyen')
            ->orderBy('thu_tu')
            ->orderBy('ma_khoa')
            ->get(['ma_khoa', 'ten_khoa', 'khoi_lop', 'trang_thai', 'mo_ta', 'thu_tu'])
            ->map(static fn (object $r): array => [
                'ma_khoa' => (string) $r->ma_khoa,
                'ten_khoa' => (string) $r->ten_khoa,
                'khoi_lop' => $r->khoi_lop === null ? null : (int) $r->khoi_lop,
                'trang_thai' => (string) $r->trang_thai,
                'mo_ta' => $r->mo_ta !== null ? (string) $r->mo_ta : '',
                'thu_tu' => (int) ($r->thu_tu ?? 0),
                'subject_count' => (int) ($subjectCountByCourse[$r->ma_khoa] ?? 0),
            ])
            ->all();

        $subjects = $db->table('mon_hoc')
            ->orderBy('ma_khoa')
            ->orderBy('thu_tu')
            ->orderBy('ma_mon')
            ->get(['ma_mon', 'ma_khoa', 'ten_mon', 'thu_tu', 'he_so_diem', 'la_mon_bat_buoc', 'trang_thai'])
            ->map(static fn (object $r): array => [
                'ma_mon' => (string) $r->ma_mon,
                'ma_khoa' => (string) $r->ma_khoa,
                'ten_mon' => (string) $r->ten_mon,
                'thu_tu' => (int) ($r->thu_tu ?? 0),
                'he_so_diem' => (float) ($r->he_so_diem ?? 1.0),
                'la_mon_bat_buoc' => (bool) ($r->la_mon_bat_buoc ?? false),
                'trang_thai' => (string) ($r->trang_thai ?? 'published'),
                'topic_count' => (int) ($topicCountBySubject[$r->ma_mon] ?? 0),
            ])
            ->all();

        $topics = $db->table('chu_de')
            ->orderBy('ma_mon')
            ->orderBy('thu_tu')
            ->orderBy('ma_chu_de')
            ->get(['ma_chu_de', 'ma_mon', 'ten_chu_de', 'la_trong_tam', 'ma_chu_de_cha', 'khoi_lop', 'thu_tu', 'trang_thai'])
            ->map(static fn (object $r): array => [
                'ma_chu_de' => (string) $r->ma_chu_de,
                'ma_mon' => (string) $r->ma_mon,
                'ten_chu_de' => (string) $r->ten_chu_de,
                'la_trong_tam' => (bool) ($r->la_trong_tam ?? false),
                'ma_chu_de_cha' => $r->ma_chu_de_cha !== null ? (string) $r->ma_chu_de_cha : null,
                'khoi_lop' => $r->khoi_lop === null ? null : (int) $r->khoi_lop,
                'thu_tu' => (int) ($r->thu_tu ?? 0),
                'trang_thai' => (string) ($r->trang_thai ?? 'published'),
                'lesson_count' => (int) ($lessonCountByTopic[$r->ma_chu_de] ?? 0),
                'question_count' => (int) ($questionCountByTopic[$r->ma_chu_de] ?? 0),
            ])
            ->all();

        return [
            'courses' => $courses,
            'subjects' => $subjects,
            'topics' => $topics,
        ];
    }

    // -------------------------------------------------------------------------
    // 1. KHÓA ÔN LUYỆN (`khoa_on_luyen`)
    // -------------------------------------------------------------------------

    public function createCourse(string $actor, array $body): array
    {
        $d = self::validate($body, [
            'ma_khoa' => 'required|string|min:2|max:64',
            'ten_khoa' => 'required|string|max:200',
            'khoi_lop' => 'nullable|integer|in:10,11,12',
            'trang_thai' => 'sometimes|in:draft,published,archived',
            'mo_ta' => 'nullable|string|max:2000',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
        ]);

        $code = self::normalizeCode((string) $d['ma_khoa'], 'Mã khóa học');
        $name = trim((string) $d['ten_khoa']);
        if ($name === '') {
            throw new BadRequestException('Tên khóa học không được để trống.');
        }

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $d, $code, $name): array {
            if ($db->table('khoa_on_luyen')->where('ma_khoa', $code)->exists()) {
                throw new AppError("Mã khóa học '{$code}' đã tồn tại.", 409, 'COURSE_CODE_EXISTS');
            }
            $order = isset($d['thu_tu'])
                ? (int) $d['thu_tu']
                : ((int) $db->table('khoa_on_luyen')->max('thu_tu')) + 1;
            $status = (string) ($d['trang_thai'] ?? 'draft');

            $db->table('khoa_on_luyen')->insert([
                'ma_khoa' => $code,
                'ten_khoa' => $name,
                'khoi_lop' => array_key_exists('khoi_lop', $d) ? $d['khoi_lop'] : null,
                'trang_thai' => $status,
                'mo_ta' => isset($d['mo_ta']) ? trim((string) $d['mo_ta']) : null,
                'thu_tu' => $order,
            ]);

            self::audit($actor, 'CMS_COURSE_CREATE', $code, ['ten_khoa' => $name, 'trang_thai' => $status]);
            return ['item' => $this->findCourseOrFail($code)];
        });
    }

    public function updateCourse(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'ten_khoa' => 'sometimes|string|max:200',
            'khoi_lop' => 'nullable|integer|in:10,11,12',
            'mo_ta' => 'nullable|string|max:2000',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
        ]);

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $id, $d, $body): array {
            $old = $db->table('khoa_on_luyen')->where('ma_khoa', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy khóa ôn luyện.');
            }
            $patch = [];
            if (array_key_exists('ten_khoa', $d)) {
                $name = trim((string) $d['ten_khoa']);
                if ($name === '') {
                    throw new BadRequestException('Tên khóa học không được để trống.');
                }
                $patch['ten_khoa'] = $name;
            }
            if (array_key_exists('khoi_lop', $body)) {
                $patch['khoi_lop'] = $d['khoi_lop'] ?? null;
            }
            if (array_key_exists('mo_ta', $body)) {
                $patch['mo_ta'] = isset($d['mo_ta']) ? trim((string) $d['mo_ta']) : null;
            }
            if (array_key_exists('thu_tu', $d)) {
                $patch['thu_tu'] = (int) $d['thu_tu'];
            }
            if ($patch !== []) {
                $db->table('khoa_on_luyen')->where('ma_khoa', $id)->update($patch);
                self::audit($actor, 'CMS_COURSE_UPDATE', $id, array_keys($patch));
            }
            return ['item' => $this->findCourseOrFail($id)];
        });
    }

    public function updateCourseStatus(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'trang_thai' => 'required|in:draft,published,archived',
        ]);
        $target = (string) $d['trang_thai'];

        $db = DB::connection('pgsql');
        $changed = false;
        $result = $db->transaction(function () use ($db, $actor, $id, $target, &$changed): array {
            $old = $db->table('khoa_on_luyen')->where('ma_khoa', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy khóa ôn luyện.');
            }
            $changed = (string) ($old->trang_thai ?? '') !== $target;
            $db->table('khoa_on_luyen')->where('ma_khoa', $id)->update(['trang_thai' => $target]);
            self::audit($actor, 'CMS_COURSE_STATUS', $id, ['from' => $old->trang_thai, 'to' => $target]);
            return ['item' => $this->findCourseOrFail($id)];
        });

        if ($changed) {
            $this->syncLessonsRagForHierarchy('course', $id, $actor, $target === 'published');
        }
        return $result;
    }

    // -------------------------------------------------------------------------
    // 2. MÔN HỌC (`mon_hoc`)
    // -------------------------------------------------------------------------

    public function createSubject(string $actor, array $body): array
    {
        $d = self::validate($body, [
            'ma_mon' => 'required|string|min:2|max:64',
            'ma_khoa' => 'required|string|max:64',
            'ten_mon' => 'required|string|max:200',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
            'he_so_diem' => 'sometimes|numeric|min:0.5|max:5',
            'la_mon_bat_buoc' => 'sometimes|boolean',
            'trang_thai' => 'sometimes|in:draft,published,archived',
        ]);

        $code = self::normalizeCode((string) $d['ma_mon'], 'Mã môn học');
        $name = trim((string) $d['ten_mon']);
        if ($name === '') {
            throw new BadRequestException('Tên môn học không được để trống.');
        }

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $d, $code, $name): array {
            if (!$db->table('khoa_on_luyen')->where('ma_khoa', $d['ma_khoa'])->exists()) {
                throw new BadRequestException('Khóa ôn luyện không tồn tại.');
            }
            if ($db->table('mon_hoc')->where('ma_mon', $code)->exists()) {
                throw new AppError("Mã môn học '{$code}' đã tồn tại.", 409, 'SUBJECT_CODE_EXISTS');
            }
            $order = isset($d['thu_tu'])
                ? (int) $d['thu_tu']
                : ((int) $db->table('mon_hoc')->where('ma_khoa', $d['ma_khoa'])->max('thu_tu')) + 1;
            $status = (string) ($d['trang_thai'] ?? 'published');

            $db->table('mon_hoc')->insert([
                'ma_mon' => $code,
                'ma_khoa' => (string) $d['ma_khoa'],
                'ten_mon' => $name,
                'thu_tu' => $order,
                'he_so_diem' => isset($d['he_so_diem']) ? round((float) $d['he_so_diem'], 2) : 1.0,
                'la_mon_bat_buoc' => (bool) ($d['la_mon_bat_buoc'] ?? false),
                'trang_thai' => $status,
            ]);

            self::audit($actor, 'CMS_SUBJECT_CREATE', $code, ['ma_khoa' => $d['ma_khoa'], 'ten_mon' => $name]);
            return ['item' => $this->findSubjectOrFail($code)];
        });
    }

    public function updateSubject(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'ma_khoa' => 'sometimes|string|max:64',
            'ten_mon' => 'sometimes|string|max:200',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
            'he_so_diem' => 'sometimes|numeric|min:0.5|max:5',
            'la_mon_bat_buoc' => 'sometimes|boolean',
        ]);

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $id, $d): array {
            $old = $db->table('mon_hoc')->where('ma_mon', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy môn học.');
            }
            $patch = [];
            if (isset($d['ma_khoa'])) {
                if (!$db->table('khoa_on_luyen')->where('ma_khoa', $d['ma_khoa'])->exists()) {
                    throw new BadRequestException('Khóa ôn luyện không tồn tại.');
                }
                $patch['ma_khoa'] = (string) $d['ma_khoa'];
            }
            if (array_key_exists('ten_mon', $d)) {
                $name = trim((string) $d['ten_mon']);
                if ($name === '') {
                    throw new BadRequestException('Tên môn học không được để trống.');
                }
                $patch['ten_mon'] = $name;
            }
            if (array_key_exists('thu_tu', $d)) {
                $patch['thu_tu'] = (int) $d['thu_tu'];
            }
            if (array_key_exists('he_so_diem', $d)) {
                $patch['he_so_diem'] = round((float) $d['he_so_diem'], 2);
            }
            if (array_key_exists('la_mon_bat_buoc', $d)) {
                $patch['la_mon_bat_buoc'] = (bool) $d['la_mon_bat_buoc'];
            }
            if ($patch !== []) {
                $db->table('mon_hoc')->where('ma_mon', $id)->update($patch);
                self::audit($actor, 'CMS_SUBJECT_UPDATE', $id, array_keys($patch));
            }
            return ['item' => $this->findSubjectOrFail($id)];
        });
    }

    public function updateSubjectStatus(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'trang_thai' => 'required|in:draft,published,archived',
        ]);
        $target = (string) $d['trang_thai'];

        $db = DB::connection('pgsql');
        $changed = false;
        $result = $db->transaction(function () use ($db, $actor, $id, $target, &$changed): array {
            $old = $db->table('mon_hoc')->where('ma_mon', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy môn học.');
            }
            $changed = (string) ($old->trang_thai ?? 'published') !== $target;
            $db->table('mon_hoc')->where('ma_mon', $id)->update(['trang_thai' => $target]);
            self::audit($actor, 'CMS_SUBJECT_STATUS', $id, ['from' => $old->trang_thai ?? 'published', 'to' => $target]);
            return ['item' => $this->findSubjectOrFail($id)];
        });

        if ($changed) {
            $this->syncLessonsRagForHierarchy('subject', $id, $actor, $target === 'published');
        }
        return $result;
    }

    // -------------------------------------------------------------------------
    // 3. CHỦ ĐỀ / CHƯƠNG MỤC (`chu_de`) — Hỗ trợ `ma_chu_de_cha` & `la_trong_tam`
    // -------------------------------------------------------------------------

    public function createTopic(string $actor, array $body): array
    {
        $d = self::validate($body, [
            'ma_chu_de' => 'required|string|min:2|max:64',
            'ma_mon' => 'required|string|max:64',
            'ten_chu_de' => 'required|string|max:250',
            'ma_chu_de_cha' => 'nullable|string|max:64',
            'la_trong_tam' => 'sometimes|boolean',
            'khoi_lop' => 'nullable|integer|in:10,11,12',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
            'trang_thai' => 'sometimes|in:draft,published,archived',
        ]);

        $code = self::normalizeCode((string) $d['ma_chu_de'], 'Mã chủ đề');
        $name = trim((string) $d['ten_chu_de']);
        if ($name === '') {
            throw new BadRequestException('Tên chủ đề không được để trống.');
        }
        $parentId = isset($d['ma_chu_de_cha']) && trim((string) $d['ma_chu_de_cha']) !== ''
            ? trim((string) $d['ma_chu_de_cha'])
            : null;

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $d, $code, $name, $parentId): array {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261230, UnitOfWork::hashStringToInt((string) $d['ma_mon']));

            if (!$db->table('mon_hoc')->where('ma_mon', $d['ma_mon'])->exists()) {
                throw new BadRequestException('Môn học không tồn tại.');
            }
            if ($db->table('chu_de')->where('ma_chu_de', $code)->exists()) {
                throw new AppError("Mã chủ đề '{$code}' đã tồn tại.", 409, 'TOPIC_CODE_EXISTS');
            }
            if ($parentId !== null) {
                $this->assertValidParent($code, (string) $d['ma_mon'], $parentId);
            }

            $order = isset($d['thu_tu'])
                ? (int) $d['thu_tu']
                : ((int) $db->table('chu_de')->where('ma_mon', $d['ma_mon'])->max('thu_tu')) + 1;
            $status = (string) ($d['trang_thai'] ?? 'published');

            $db->table('chu_de')->insert([
                'ma_chu_de' => $code,
                'ma_mon' => (string) $d['ma_mon'],
                'ten_chu_de' => $name,
                'ma_chu_de_cha' => $parentId,
                'la_trong_tam' => (bool) ($d['la_trong_tam'] ?? false),
                'khoi_lop' => array_key_exists('khoi_lop', $d) ? $d['khoi_lop'] : 12,
                'thu_tu' => $order,
                'trang_thai' => $status,
            ]);

            self::audit($actor, 'CMS_TOPIC_CREATE', $code, [
                'ma_mon' => $d['ma_mon'],
                'ma_chu_de_cha' => $parentId,
                'la_trong_tam' => (bool) ($d['la_trong_tam'] ?? false),
            ]);
            return ['item' => $this->findTopicOrFail($code)];
        });
    }

    public function updateTopic(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'ten_chu_de' => 'sometimes|string|max:250',
            'ma_chu_de_cha' => 'nullable|string|max:64',
            'la_trong_tam' => 'sometimes|boolean',
            'khoi_lop' => 'nullable|integer|in:10,11,12',
            'thu_tu' => 'sometimes|integer|min:0|max:100000',
        ]);

        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $id, $d, $body): array {
            $old = $db->table('chu_de')->where('ma_chu_de', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy chủ đề.');
            }
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261230, UnitOfWork::hashStringToInt((string) $old->ma_mon));

            $patch = [];
            if (array_key_exists('ten_chu_de', $d)) {
                $name = trim((string) $d['ten_chu_de']);
                if ($name === '') {
                    throw new BadRequestException('Tên chủ đề không được để trống.');
                }
                $patch['ten_chu_de'] = $name;
            }
            if (array_key_exists('ma_chu_de_cha', $body)) {
                $parentId = isset($d['ma_chu_de_cha']) && trim((string) $d['ma_chu_de_cha']) !== ''
                    ? trim((string) $d['ma_chu_de_cha'])
                    : null;
                if ($parentId !== null) {
                    $this->assertValidParent($id, (string) $old->ma_mon, $parentId);
                }
                $patch['ma_chu_de_cha'] = $parentId;
            }
            if (array_key_exists('la_trong_tam', $d)) {
                $patch['la_trong_tam'] = (bool) $d['la_trong_tam'];
            }
            if (array_key_exists('khoi_lop', $body)) {
                $patch['khoi_lop'] = $d['khoi_lop'] ?? null;
            }
            if (array_key_exists('thu_tu', $d)) {
                $patch['thu_tu'] = (int) $d['thu_tu'];
            }

            if ($patch !== []) {
                $db->table('chu_de')->where('ma_chu_de', $id)->update($patch);
                self::audit($actor, 'CMS_TOPIC_UPDATE', $id, array_keys($patch));
            }
            return ['item' => $this->findTopicOrFail($id)];
        });
    }

    public function updateTopicStatus(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, [
            'trang_thai' => 'required|in:draft,published,archived',
        ]);
        $target = (string) $d['trang_thai'];

        $db = DB::connection('pgsql');
        $changed = false;
        $result = $db->transaction(function () use ($db, $actor, $id, $target, &$changed): array {
            $old = $db->table('chu_de')->where('ma_chu_de', $id)->lockForUpdate()->first();
            if (!$old) {
                throw new NotFoundException('Không tìm thấy chủ đề.');
            }
            $changed = (string) ($old->trang_thai ?? 'published') !== $target;
            $db->table('chu_de')->where('ma_chu_de', $id)->update(['trang_thai' => $target]);
            self::audit($actor, 'CMS_TOPIC_STATUS', $id, ['from' => $old->trang_thai, 'to' => $target]);
            return ['item' => $this->findTopicOrFail($id)];
        });

        if ($changed) {
            $this->syncLessonsRagForHierarchy('topic', $id, $actor, $target === 'published');
        }
        return $result;
    }

    /**
     * Đồng bộ lại trạng thái tài liệu RAG `TL_BG_*` của các bài giảng thuộc khóa/môn/chủ đề vừa đổi trạng thái
     * (thu hồi & xóa chunk + xóa rag_semantic_cache khi cha bị draft/archived; khôi phục khi cha published trở lại).
     */
    private function syncLessonsRagForHierarchy(string $scope, string $scopeId, string $actor, bool $triggerIndexing): void
    {
        try {
            $db = DB::connection('pgsql');
            $query = $db->table('bai_giang as b')
                ->join('chu_de as c', 'c.ma_chu_de', '=', 'b.ma_chu_de')
                ->join('mon_hoc as m', 'm.ma_mon', '=', 'c.ma_mon')
                ->leftJoin('tai_lieu_tri_thuc as tl', static function ($join): void {
                    $join->on('tl.ma_bai_giang_nguon', '=', 'b.ma_bai_giang')
                        ->where('tl.nguon_loai', '=', \Scholyx\Modules\AI\Services\LessonRagSyncService::SOURCE_KIND_LESSON);
                })
                ->where(static function ($q): void {
                    $q->where('b.trang_thai', 'published')->orWhereNotNull('tl.ma_tai_lieu');
                });

            if ($scope === 'course') {
                $query->where('m.ma_khoa', $scopeId);
            } elseif ($scope === 'subject') {
                $query->where('c.ma_mon', $scopeId);
            } else {
                $query->where('b.ma_chu_de', $scopeId);
            }

            $lessonIds = $query->distinct()->pluck('b.ma_bai_giang')->all();
            if ($lessonIds === []) {
                return;
            }
            $syncer = new \Scholyx\Modules\AI\Services\LessonRagSyncService();
            foreach ($lessonIds as $lessonId) {
                $syncer->syncLesson((string) $lessonId, $actor, $triggerIndexing);
            }
        } catch (\Throwable) {
            // Non-fatal: không làm fail thao tác cập nhật trạng thái cây chương trình
        }
    }

    /**
     * Cập nhật hàng loạt thứ tự (`thu_tu`) và tùy chọn `ma_chu_de_cha` của các chủ đề trong cùng một môn học.
     */
    public function reorderTopics(string $actor, array $body): array
    {
        $d = self::validate($body, [
            'ma_mon' => 'required|string|max:64',
            'items' => 'required|array|min:1|max:500',
            'items.*.ma_chu_de' => 'required|string|max:64|distinct',
            'items.*.thu_tu' => 'required|integer|min:0|max:100000',
            'items.*.ma_chu_de_cha' => 'nullable|string|max:64',
        ]);

        $subjectId = (string) $d['ma_mon'];
        $db = DB::connection('pgsql');
        return $db->transaction(function () use ($db, $actor, $subjectId, $d): array {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261230, UnitOfWork::hashStringToInt($subjectId));

            $existing = $db->table('chu_de')
                ->where('ma_mon', $subjectId)
                ->lockForUpdate()
                ->get(['ma_chu_de', 'ma_chu_de_cha'])
                ->keyBy('ma_chu_de');

            // Xây bản đồ parent dự kiến để kiểm tra vòng lặp trước khi ghi
            /** @var array<string, ?string> $proposedParents */
            $proposedParents = [];
            foreach ($existing as $code => $row) {
                $proposedParents[(string) $code] = $row->ma_chu_de_cha !== null ? (string) $row->ma_chu_de_cha : null;
            }

            foreach ($d['items'] as $entry) {
                $topicId = (string) $entry['ma_chu_de'];
                if (!$existing->has($topicId)) {
                    throw new BadRequestException("Chủ đề '{$topicId}' không thuộc môn '{$subjectId}'.");
                }
                if (array_key_exists('ma_chu_de_cha', $entry)) {
                    $p = $entry['ma_chu_de_cha'] !== null && trim((string) $entry['ma_chu_de_cha']) !== ''
                        ? trim((string) $entry['ma_chu_de_cha'])
                        : null;
                    if ($p !== null && !$existing->has($p)) {
                        throw new BadRequestException("Chủ đề cha '{$p}' không tồn tại trong môn '{$subjectId}'.", 'TOPIC_PARENT_SUBJECT_MISMATCH');
                    }
                    $proposedParents[$topicId] = $p;
                }
            }

            // Kiểm tra vòng lặp trên toàn bộ đồ thị cha-con của môn học
            foreach ($proposedParents as $node => $parent) {
                $seen = [$node => true];
                $cursor = $parent;
                while ($cursor !== null) {
                    if (isset($seen[$cursor])) {
                        throw new BadRequestException(
                            "Phát hiện vòng lặp phân cấp chủ đề cha-con liên quan tới '{$node}'.",
                            'TOPIC_CYCLE_DETECTED'
                        );
                    }
                    $seen[$cursor] = true;
                    $cursor = $proposedParents[$cursor] ?? null;
                }
            }

            foreach ($d['items'] as $entry) {
                $topicId = (string) $entry['ma_chu_de'];
                $upd = ['thu_tu' => (int) $entry['thu_tu']];
                if (array_key_exists('ma_chu_de_cha', $entry)) {
                    $upd['ma_chu_de_cha'] = $proposedParents[$topicId];
                }
                $db->table('chu_de')->where('ma_chu_de', $topicId)->update($upd);
            }

            self::audit($actor, 'CMS_TOPIC_REORDER', $subjectId, ['count' => count($d['items'])]);
            return $this->tree();
        });
    }

    private function assertValidParent(string $topicId, string $subjectId, string $parentId): void
    {
        if ($topicId === $parentId) {
            throw new BadRequestException('Chủ đề không thể tự chọn chính mình làm chủ đề cha.', 'TOPIC_CYCLE_DETECTED');
        }

        $db = DB::connection('pgsql');
        $parent = $db->table('chu_de')->where('ma_chu_de', $parentId)->first(['ma_chu_de', 'ma_mon', 'ma_chu_de_cha']);
        if (!$parent) {
            throw new BadRequestException("Chủ đề cha '{$parentId}' không tồn tại.");
        }
        if ((string) $parent->ma_mon !== $subjectId) {
            throw new BadRequestException('Chủ đề cha phải thuộc cùng môn học.', 'TOPIC_PARENT_SUBJECT_MISMATCH');
        }

        // Duyệt ngược chuỗi tổ tiên để phát hiện mọi chu trình A -> B -> ... -> A
        $visited = [$topicId => true, $parentId => true];
        $cursor = $parent->ma_chu_de_cha !== null ? (string) $parent->ma_chu_de_cha : null;
        $hops = 0;
        while ($cursor !== null && $hops < 64) {
            if (isset($visited[$cursor])) {
                throw new BadRequestException('Không thể gán chủ đề cha vì sẽ tạo vòng lặp phân cấp.', 'TOPIC_CYCLE_DETECTED');
            }
            $visited[$cursor] = true;
            $next = $db->table('chu_de')->where('ma_chu_de', $cursor)->value('ma_chu_de_cha');
            $cursor = is_string($next) && $next !== '' ? $next : null;
            $hops++;
        }
    }

    private function findCourseOrFail(string $id): array
    {
        $row = DB::connection('pgsql')->table('khoa_on_luyen')->where('ma_khoa', $id)->first();
        if (!$row) {
            throw new NotFoundException('Không tìm thấy khóa ôn luyện.');
        }
        return [
            'ma_khoa' => (string) $row->ma_khoa,
            'ten_khoa' => (string) $row->ten_khoa,
            'khoi_lop' => $row->khoi_lop === null ? null : (int) $row->khoi_lop,
            'trang_thai' => (string) $row->trang_thai,
            'mo_ta' => $row->mo_ta !== null ? (string) $row->mo_ta : '',
            'thu_tu' => (int) ($row->thu_tu ?? 0),
        ];
    }

    private function findSubjectOrFail(string $id): array
    {
        $row = DB::connection('pgsql')->table('mon_hoc')->where('ma_mon', $id)->first();
        if (!$row) {
            throw new NotFoundException('Không tìm thấy môn học.');
        }
        return [
            'ma_mon' => (string) $row->ma_mon,
            'ma_khoa' => (string) $row->ma_khoa,
            'ten_mon' => (string) $row->ten_mon,
            'thu_tu' => (int) ($row->thu_tu ?? 0),
            'he_so_diem' => (float) ($row->he_so_diem ?? 1.0),
            'la_mon_bat_buoc' => (bool) ($row->la_mon_bat_buoc ?? false),
            'trang_thai' => (string) ($row->trang_thai ?? 'published'),
        ];
    }

    private function findTopicOrFail(string $id): array
    {
        $row = DB::connection('pgsql')->table('chu_de')->where('ma_chu_de', $id)->first();
        if (!$row) {
            throw new NotFoundException('Không tìm thấy chủ đề.');
        }
        return [
            'ma_chu_de' => (string) $row->ma_chu_de,
            'ma_mon' => (string) $row->ma_mon,
            'ten_chu_de' => (string) $row->ten_chu_de,
            'la_trong_tam' => (bool) ($row->la_trong_tam ?? false),
            'ma_chu_de_cha' => $row->ma_chu_de_cha !== null ? (string) $row->ma_chu_de_cha : null,
            'khoi_lop' => $row->khoi_lop === null ? null : (int) $row->khoi_lop,
            'thu_tu' => (int) ($row->thu_tu ?? 0),
            'trang_thai' => (string) ($row->trang_thai ?? 'published'),
        ];
    }

    private static function normalizeCode(string $raw, string $label): string
    {
        $code = strtoupper(trim($raw));
        if (!preg_match(self::CODE_REGEX, $code)) {
            throw new BadRequestException("{$label} chỉ chấp nhận chữ in hoa, số, gạch dưới hoặc gạch nối (2–64 ký tự).");
        }
        return $code;
    }

    /**
     * @param array<string, mixed> $input
     * @param array<string, mixed> $rules
     * @return array<string, mixed>
     */
    private static function validate(array $input, array $rules): array
    {
        $v = Validator::make($input, $rules);
        if ($v->fails()) {
            throw new BadRequestException('Dữ liệu cây chương trình không hợp lệ.', 'VALIDATION_ERROR', $v->errors()->toArray());
        }
        return $v->validated();
    }

    /**
     * @param array<string|int, mixed> $details
     */
    private static function audit(string $actor, string $action, string $target, array $details): void
    {
        if (trim($actor) === '') {
            return;
        }
        $pdo = DB::connection('pgsql')->getPdo();
        (new AuditLogRepository($pdo))->record($actor, $action, $target, $details);
    }
}
