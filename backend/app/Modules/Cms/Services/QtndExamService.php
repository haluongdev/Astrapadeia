<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\{AppError, BadRequestException, NotFoundException};

final class QtndExamService
{
    public function __construct(private readonly QuestionBankService $shared) {}

    public function list(array $query = []): array
    {
        $db = $this->shared->db();

        $qAgg = $db->table('cau_hoi_trong_de')
            ->selectRaw(
                "ma_de,
                 COUNT(*)::int AS so_cau_thuc_te,
                 COALESCE(SUM(diem_toi_da), 0)::numeric(6,2) AS tong_diem_toi_da,
                 COUNT(*) FILTER (WHERE phan_thi = 'phan_I')::int AS so_cau_phan_1,
                 COUNT(*) FILTER (WHERE phan_thi = 'phan_II')::int AS so_cau_phan_2,
                 COUNT(*) FILTER (WHERE phan_thi = 'phan_III')::int AS so_cau_phan_3"
            )
            ->groupBy('ma_de');

        $attAgg = $db->table('bai_lam')
            ->whereNotNull('ma_de')
            ->selectRaw('ma_de, COUNT(*)::int AS so_luot_lam')
            ->groupBy('ma_de');

        $q = $db->table('de_thi as d')
            ->leftJoin('mon_hoc as m', 'm.ma_mon', '=', 'd.ma_mon')
            ->leftJoin('khuon_mau_de as km', 'km.ma_khuon', '=', 'd.ma_khuon')
            ->leftJoinSub($qAgg, 'qa', 'qa.ma_de', '=', 'd.ma_de')
            ->leftJoinSub($attAgg, 'aa', 'aa.ma_de', '=', 'd.ma_de')
            ->selectRaw(
                'd.ma_de, d.ma_mon, m.ten_mon, d.tieu_de, d.ten_de, d.loai_de,
                 d.thoi_gian_phut, d.trang_thai, d.muc_truy_cap, d.thang_diem, d.nguong_dat,
                 d.nam, d.so_lan_lam_toi_da, d.mo_luc, d.dong_luc,
                 d.xao_tron_cau, d.xao_tron_phuong_an, d.hien_dap_an,
                 d.scheduled_publish_at, d.slug, d.meta_title, d.meta_description, d.og_image,
                 d.phien_ban, d.ma_khuon, km.ten_khuon, d.created_at, d.updated_at,
                 COALESCE(qa.so_cau_thuc_te, 0)::int AS so_cau_thuc_te,
                 COALESCE(qa.tong_diem_toi_da, 0)::numeric(6,2) AS tong_diem_toi_da,
                 COALESCE(qa.so_cau_phan_1, 0)::int AS so_cau_phan_1,
                 COALESCE(qa.so_cau_phan_2, 0)::int AS so_cau_phan_2,
                 COALESCE(qa.so_cau_phan_3, 0)::int AS so_cau_phan_3,
                 COALESCE(aa.so_luot_lam, 0)::int AS so_luot_lam'
            );

        $subjectId = trim((string) ($query['subjectId'] ?? ''));
        if ($subjectId !== '') {
            $q->where('d.ma_mon', $subjectId);
        }
        $status = trim((string) ($query['status'] ?? ''));
        if (in_array($status, ['draft', 'in_review', 'scheduled', 'published', 'archived'], true)) {
            $q->where('d.trang_thai', $status);
        }
        $tier = trim((string) ($query['tier'] ?? ''));
        if (in_array($tier, ['public', 'free', 'vip'], true)) {
            $q->where('d.muc_truy_cap', $tier);
        }
        $examType = trim((string) ($query['examType'] ?? ''));
        if (in_array($examType, ['luyen_de', 'thi_thu', 'chuyen_de', 'kiem_tra_dau_vao'], true)) {
            $q->where('d.loai_de', $examType);
        }
        $search = trim((string) ($query['q'] ?? ''));
        if ($search !== '') {
            $escaped = addcslashes(mb_substr($search, 0, 120), '\\%_');
            $like = '%' . $escaped . '%';
            $q->where(static function ($sub) use ($like): void {
                $sub->where('d.tieu_de', 'ilike', $like)
                    ->orWhere('d.ten_de', 'ilike', $like)
                    ->orWhere('d.ma_de', 'ilike', $like);
            });
        }

        $page = max(1, (int) ($query['page'] ?? 1));
        $limit = max(1, min(100, (int) ($query['limit'] ?? 50)));
        $offset = ($page - 1) * $limit;

        $total = (clone $q)->count('d.ma_de');
        $items = $q->orderByDesc('d.updated_at')
            ->orderByDesc('d.created_at')
            ->orderByDesc('d.ma_de')
            ->offset($offset)
            ->limit($limit)
            ->get()
            ->map(static fn (object $row): array => self::formatExamRow($row))
            ->all();

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'hasMore' => ($offset + count($items)) < $total,
        ];
    }

    public function detail(string $id): array
    {
        $db = $this->shared->db();
        $exam = $db->table('de_thi as d')
            ->leftJoin('mon_hoc as m', 'm.ma_mon', '=', 'd.ma_mon')
            ->leftJoin('khuon_mau_de as km', 'km.ma_khuon', '=', 'd.ma_khuon')
            ->select(
                'd.ma_de',
                'd.ma_mon',
                'm.ten_mon',
                'd.tieu_de',
                'd.ten_de',
                'd.loai_de',
                'd.thoi_gian_phut',
                'd.trang_thai',
                'd.muc_truy_cap',
                'd.thang_diem',
                'd.nguong_dat',
                'd.nam',
                'd.so_lan_lam_toi_da',
                'd.mo_luc',
                'd.dong_luc',
                'd.xao_tron_cau',
                'd.xao_tron_phuong_an',
                'd.hien_dap_an',
                'd.scheduled_publish_at',
                'd.slug',
                'd.meta_title',
                'd.meta_description',
                'd.og_image',
                'd.phien_ban',
                'd.ma_khuon',
                'km.ten_khuon',
                'd.created_at',
                'd.updated_at',
                $db->raw('(SELECT COUNT(*)::int FROM bai_lam bl WHERE bl.ma_de = d.ma_de) AS so_luot_lam')
            )
            ->where('d.ma_de', $id)
            ->first() ?? throw new NotFoundException('Không tìm thấy đề thi.');

        $rows = $this->loadExamQuestionRows($id, false);
        $questions = [];
        $totalScoreCents = 0;
        $partCounts = ['phan_I' => 0, 'phan_II' => 0, 'phan_III' => 0];

        foreach ($rows as $row) {
            $effectiveTier = QuestionBankService::effectiveTier(
                $row->bank_muc_truy_cap !== null ? (string) $row->bank_muc_truy_cap : null,
                (string) $row->muc_truy_cap
            );
            $part = (string) $row->phan_thi;
            if (isset($partCounts[$part])) {
                $partCounts[$part]++;
            }
            $totalScoreCents += (int) round((float) $row->diem_toi_da * 100);
            $questions[] = [
                'thu_tu' => (int) $row->thu_tu,
                'phan_thi' => $part,
                'diem_toi_da' => (float) $row->diem_toi_da,
                'ma_cau_hoi' => (string) $row->ma_cau_hoi,
                'noi_dung' => (string) $row->noi_dung,
                'dinh_dang_cau' => (string) $row->dinh_dang_cau,
                'muc_do' => (string) $row->muc_do,
                'du_lieu_cau_hoi' => DatabaseConnection::decodeJson($row->du_lieu_cau_hoi ?? '{}', []),
                'dap_an_dung' => DatabaseConnection::decodeJson($row->dap_an_dung ?? '{}', []),
                'loi_giai' => $row->loi_giai !== null ? (string) $row->loi_giai : '',
                'trang_thai' => (string) $row->trang_thai,
                'da_duyet' => (bool) $row->da_duyet,
                'muc_truy_cap' => (string) $row->muc_truy_cap,
                'effective_tier' => $effectiveTier,
                'ma_ngan_hang' => $row->ma_ngan_hang !== null ? (string) $row->ma_ngan_hang : null,
                'ten_ngan_hang' => $row->ten_ngan_hang !== null ? (string) $row->ten_ngan_hang : null,
                'bank_trang_thai' => $row->bank_trang_thai !== null ? (string) $row->bank_trang_thai : null,
                'ma_chu_de' => (string) $row->ma_chu_de,
                'ten_chu_de' => $row->ten_chu_de !== null ? (string) $row->ten_chu_de : null,
                'topic_trang_thai' => $row->topic_trang_thai !== null ? (string) $row->topic_trang_thai : null,
                'sinh_boi_ai' => (bool) ($row->sinh_boi_ai ?? false),
            ];
        }

        $issues = $this->collectIntegrityIssues($rows, (string) $exam->muc_truy_cap, true);
        $exam->so_cau_thuc_te = count($questions);
        $exam->tong_diem_toi_da = round($totalScoreCents / 100, 2);
        $exam->so_cau_phan_1 = $partCounts['phan_I'];
        $exam->so_cau_phan_2 = $partCounts['phan_II'];
        $exam->so_cau_phan_3 = $partCounts['phan_III'];

        return [
            'item' => self::formatExamRow($exam),
            'questions' => $questions,
            'validation' => [
                'canPublish' => $issues === [],
                'issues' => $issues,
                'questionCount' => count($questions),
                'totalScore' => round($totalScoreCents / 100, 2),
                'attemptCount' => (int) ($exam->so_luot_lam ?? 0),
            ],
        ];
    }

    public function update(string $actor, string $id, array $body): array
    {
        $normalized = $body;
        $aliasMap = [
            'nam' => 'year',
            'so_lan_lam_toi_da' => 'maxAttempts',
            'mo_luc' => 'openAt',
            'dong_luc' => 'closeAt',
            'xao_tron_cau' => 'shuffleQuestions',
            'xao_tron_phuong_an' => 'shuffleOptions',
            'hien_dap_an' => 'showAnswersPolicy',
            'meta_title' => 'metaTitle',
            'meta_description' => 'metaDescription',
            'og_image' => 'ogImage',
        ];
        foreach ($aliasMap as $snake => $camel) {
            if (!array_key_exists($camel, $normalized) && array_key_exists($snake, $normalized)) {
                $normalized[$camel] = $normalized[$snake];
            }
        }
        foreach (['openAt', 'closeAt', 'slug', 'metaTitle', 'metaDescription', 'ogImage'] as $strKey) {
            if (array_key_exists($strKey, $normalized) && is_string($normalized[$strKey]) && trim($normalized[$strKey]) === '') {
                $normalized[$strKey] = null;
            }
        }
        if (isset($normalized['slug']) && is_string($normalized['slug'])) {
            $normalized['slug'] = strtolower(trim($normalized['slug']));
        }
        foreach (['year', 'maxAttempts'] as $intKey) {
            if (array_key_exists($intKey, $normalized) && ($normalized[$intKey] === '' || $normalized[$intKey] === null)) {
                $normalized[$intKey] = null;
            }
        }

        $d = QuestionBankService::validate($normalized, [
            'title' => 'sometimes|string|max:250',
            'duration' => 'sometimes|integer|min:1|max:600',
            'examType' => 'sometimes|in:luyen_de,thi_thu,chuyen_de,kiem_tra_dau_vao',
            'tier' => 'sometimes|in:public,free,vip',
            'passCents' => 'sometimes|integer|min:0|max:9999',
            'year' => 'nullable|integer|min:2000|max:2100',
            'maxAttempts' => 'nullable|integer|min:1|max:100',
            'openAt' => 'nullable|date',
            'closeAt' => 'nullable|date',
            'shuffleQuestions' => 'sometimes|boolean',
            'shuffleOptions' => 'sometimes|boolean',
            'showAnswersPolicy' => 'sometimes|in:sau_khi_nop,sau_khi_dong,khong_hien',
            'slug' => ['nullable', 'string', 'max:160', 'regex:/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/'],
            'metaTitle' => 'nullable|string|max:160',
            'metaDescription' => 'nullable|string|max:320',
            'ogImage' => [
                'nullable', 'string', 'max:2048',
                static function (string $attribute, mixed $value, \Closure $fail): void {
                    if (is_string($value) && trim($value) !== '' && !\Scholyx\Modules\Curriculum\Services\CurriculumService::isAllowedKeyPointImageUrl($value)) {
                        $fail('Ảnh đại diện SEO (ogImage) phải là URL https:// hoặc ảnh từ Kho Media CMS.');
                    }
                },
            ],
            'expectedVersion' => 'required|integer|min:1',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $normalized, $d) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($id));
            $old = $db->table('de_thi')->where('ma_de', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($old, $normalized);

            $newTitle = isset($d['title']) ? trim((string) $d['title']) : (string) $old->tieu_de;
            if ($newTitle === '') {
                throw new BadRequestException('Tiêu đề đề thi không được để trống.');
            }
            $newDuration = isset($d['duration']) ? (int) $d['duration'] : (int) $old->thoi_gian_phut;
            $newType = isset($d['examType']) ? (string) $d['examType'] : (string) $old->loai_de;
            $newTier = isset($d['tier']) ? (string) $d['tier'] : (string) $old->muc_truy_cap;
            $scaleCents = (int) round((float) $old->thang_diem * 100);
            $newPassCents = isset($d['passCents'])
                ? (int) $d['passCents']
                : (int) round((float) $old->nguong_dat * 100);
            if ($newPassCents > $scaleCents) {
                throw new BadRequestException('Ngưỡng đạt không được lớn hơn thang điểm của đề thi.');
            }

            $newYear = array_key_exists('year', $normalized)
                ? ($d['year'] !== null ? (int) $d['year'] : null)
                : ($old->nam !== null ? (int) $old->nam : null);
            $newMaxAttempts = array_key_exists('maxAttempts', $normalized)
                ? ($d['maxAttempts'] !== null ? (int) $d['maxAttempts'] : null)
                : ($old->so_lan_lam_toi_da !== null ? (int) $old->so_lan_lam_toi_da : null);
            $newOpenAt = array_key_exists('openAt', $normalized)
                ? ($d['openAt'] !== null ? date('c', strtotime((string) $d['openAt'])) : null)
                : ($old->mo_luc !== null ? (string) $old->mo_luc : null);
            $newCloseAt = array_key_exists('closeAt', $normalized)
                ? ($d['closeAt'] !== null ? date('c', strtotime((string) $d['closeAt'])) : null)
                : ($old->dong_luc !== null ? (string) $old->dong_luc : null);

            if ($newOpenAt !== null && $newCloseAt !== null) {
                $openTs = strtotime($newOpenAt);
                $closeTs = strtotime($newCloseAt);
                if ($openTs === false || $closeTs === false || $closeTs <= $openTs) {
                    throw new BadRequestException(
                        'Thời gian đóng đề phải sau thời gian mở đề.',
                        'INVALID_EXAM_WINDOW'
                    );
                }
            }

            $newShuffleQuestions = array_key_exists('shuffleQuestions', $d)
                ? (bool) $d['shuffleQuestions']
                : (bool) ($old->xao_tron_cau ?? false);
            $newShuffleOptions = array_key_exists('shuffleOptions', $d)
                ? (bool) $d['shuffleOptions']
                : (bool) ($old->xao_tron_phuong_an ?? false);
            $newShowAnswers = array_key_exists('showAnswersPolicy', $d)
                ? (string) $d['showAnswersPolicy']
                : (string) ($old->hien_dap_an ?? 'sau_khi_nop');
            $newSlug = array_key_exists('slug', $normalized)
                ? ($d['slug'] !== null ? (string) $d['slug'] : null)
                : ($old->slug ?? null);
            $newMetaTitle = array_key_exists('metaTitle', $normalized)
                ? ($d['metaTitle'] !== null ? trim((string) $d['metaTitle']) : null)
                : ($old->meta_title ?? null);
            $newMetaDesc = array_key_exists('metaDescription', $normalized)
                ? ($d['metaDescription'] !== null ? trim((string) $d['metaDescription']) : null)
                : ($old->meta_description ?? null);
            $newOgImage = array_key_exists('ogImage', $normalized)
                ? ($d['ogImage'] !== null ? trim((string) $d['ogImage']) : null)
                : ($old->og_image ?? null);

            if ($newSlug !== null) {
                $slugConflict = $db->table('de_thi')
                    ->whereRaw('lower(slug) = ?', [$newSlug])
                    ->where('ma_de', '<>', $id)
                    ->exists();
                if ($slugConflict) {
                    throw new AppError("Slug '{$newSlug}' đã được sử dụng bởi đề thi khác.", 409, 'SLUG_EXISTS');
                }
            }

            $rows = $this->loadExamQuestionRows($id, true);
            $tierChanged = $newTier !== (string) $old->muc_truy_cap;
            $isPublished = (string) $old->trang_thai === 'published';

            if ($tierChanged || $isPublished) {
                $issues = $this->collectIntegrityIssues($rows, $newTier, $isPublished);
                if ($issues !== []) {
                    throw new BadRequestException(
                        implode(' ', $issues),
                        'EXAM_TIER_OR_PUBLISH_VIOLATION',
                        ['issues' => $issues]
                    );
                }
            }

            $db->table('de_thi')->where('ma_de', $id)->update([
                'tieu_de' => $newTitle,
                'ten_de' => $newTitle,
                'thoi_gian_phut' => $newDuration,
                'loai_de' => $newType,
                'muc_truy_cap' => $newTier,
                'nguong_dat' => sprintf('%d.%02d', intdiv($newPassCents, 100), $newPassCents % 100),
                'nam' => $newYear,
                'so_lan_lam_toi_da' => $newMaxAttempts,
                'mo_luc' => $newOpenAt,
                'dong_luc' => $newCloseAt,
                'xao_tron_cau' => $newShuffleQuestions,
                'xao_tron_phuong_an' => $newShuffleOptions,
                'hien_dap_an' => $newShowAnswers,
                'slug' => $newSlug,
                'meta_title' => $newMetaTitle,
                'meta_description' => $newMetaDesc,
                'og_image' => $newOgImage,
                'updated_by' => \Illuminate\Support\Str::isUuid($actor) ? $actor : null,
                'phien_ban' => (int) $old->phien_ban + 1,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_UPDATE', $id, [
                'tierFrom' => $old->muc_truy_cap,
                'tierTo' => $newTier,
                'duration' => $newDuration,
                'year' => $newYear,
                'maxAttempts' => $newMaxAttempts,
                'shuffleQuestions' => $newShuffleQuestions,
                'shuffleOptions' => $newShuffleOptions,
                'showAnswersPolicy' => $newShowAnswers,
            ]);

            return $this->detail($id);
        });
    }

    /**
     * Gợi ý các câu hỏi tương đương đã xuất bản để hoán đổi hoặc thêm mới vào đề nháp.
     */
    public function replacementCandidates(string $examId, array $query = []): array
    {
        $db = $this->shared->db();
        $exam = $db->table('de_thi')
            ->where('ma_de', $examId)
            ->first(['ma_de', 'ma_mon', 'muc_truy_cap', 'trang_thai'])
            ?? throw new NotFoundException('Không tìm thấy đề thi.');

        $existingIds = $db->table('cau_hoi_trong_de')
            ->where('ma_de', $examId)
            ->pluck('ma_cau_hoi')
            ->all();

        $sourceQuestionId = trim((string) ($query['questionId'] ?? ''));
        $part = trim((string) ($query['part'] ?? ''));
        $preferredTopicId = trim((string) ($query['topicId'] ?? ''));
        $preferredLevel = trim((string) ($query['level'] ?? ''));
        $requiredFormat = null;

        if ($sourceQuestionId !== '') {
            $slot = $db->table('cau_hoi_trong_de as ctd')
                ->join('cau_hoi as q', 'q.ma_cau_hoi', '=', 'ctd.ma_cau_hoi')
                ->where('ctd.ma_de', $examId)
                ->where('ctd.ma_cau_hoi', $sourceQuestionId)
                ->first(['ctd.phan_thi', 'q.dinh_dang_cau', 'q.ma_chu_de', 'q.muc_do']);
            if (!$slot) {
                throw new NotFoundException('Không tìm thấy câu hỏi nguồn trong đề thi.');
            }
            $part = (string) $slot->phan_thi;
            $requiredFormat = (string) $slot->dinh_dang_cau;
            if ($preferredTopicId === '') {
                $preferredTopicId = (string) $slot->ma_chu_de;
            }
            if ($preferredLevel === '') {
                $preferredLevel = (string) $slot->muc_do;
            }
        } elseif ($part !== '') {
            $requiredFormat = self::formatForPart($part);
        }

        $q = $db->table('cau_hoi as q')
            ->join('chu_de as t', 't.ma_chu_de', '=', 'q.ma_chu_de')
            ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
            ->where('t.ma_mon', $exam->ma_mon)
            ->where('t.trang_thai', 'published')
            ->where('q.trang_thai', 'published')
            ->where('q.da_duyet', true)
            ->where(static function ($sub): void {
                $sub->whereNull('q.ma_ngan_hang')
                    ->orWhere('b.trang_thai', 'active');
            });

        if ($existingIds !== []) {
            $q->whereNotIn('q.ma_cau_hoi', $existingIds);
        }
        if ($requiredFormat !== null) {
            $q->where('q.dinh_dang_cau', $requiredFormat);
        }

        $strictTopic = trim((string) ($query['filterTopicId'] ?? ''));
        if ($strictTopic !== '') {
            $q->where('q.ma_chu_de', $strictTopic);
        }
        $strictLevel = trim((string) ($query['filterLevel'] ?? ''));
        if (in_array($strictLevel, ['biet', 'hieu', 'van_dung'], true)) {
            $q->where('q.muc_do', $strictLevel);
        }

        $search = trim((string) ($query['q'] ?? ''));
        if ($search !== '') {
            $like = '%' . addcslashes(mb_substr($search, 0, 120), '\\%_') . '%';
            $q->where(static function ($sub) use ($like): void {
                $sub->where('q.noi_dung', 'ilike', $like)
                    ->orWhere('q.ma_cau_hoi', 'ilike', $like)
                    ->orWhere('t.ten_chu_de', 'ilike', $like);
            });
        }

        $limit = max(1, min(50, (int) ($query['limit'] ?? 25)));
        $examTierRank = QuestionBankService::tierRank((string) $exam->muc_truy_cap);

        $rawRows = $q->select(
            'q.ma_cau_hoi',
            'q.noi_dung',
            'q.dinh_dang_cau',
            'q.muc_do',
            'q.muc_truy_cap',
            'q.ma_chu_de',
            'q.ma_ngan_hang',
            'q.phien_ban',
            't.ten_chu_de',
            'b.ten_ngan_hang',
            'b.muc_truy_cap as bank_muc_truy_cap'
        )
            ->orderByDesc('q.updated_at')
            ->limit(250)
            ->get();

        $candidates = [];
        foreach ($rawRows as $row) {
            $effectiveTier = QuestionBankService::effectiveTier(
                $row->bank_muc_truy_cap !== null ? (string) $row->bank_muc_truy_cap : null,
                (string) $row->muc_truy_cap
            );
            if (QuestionBankService::tierRank($effectiveTier) > $examTierRank) {
                continue;
            }
            $sameTopic = $preferredTopicId !== '' && (string) $row->ma_chu_de === $preferredTopicId;
            $sameLevel = $preferredLevel !== '' && (string) $row->muc_do === $preferredLevel;
            $matchScore = ($sameTopic ? 2 : 0) + ($sameLevel ? 1 : 0);

            $candidates[] = [
                'ma_cau_hoi' => (string) $row->ma_cau_hoi,
                'noi_dung' => (string) $row->noi_dung,
                'dinh_dang_cau' => (string) $row->dinh_dang_cau,
                'phan_thi_de_xuat' => self::partForFormat((string) $row->dinh_dang_cau),
                'muc_do' => (string) $row->muc_do,
                'ma_chu_de' => (string) $row->ma_chu_de,
                'ten_chu_de' => (string) $row->ten_chu_de,
                'ma_ngan_hang' => $row->ma_ngan_hang !== null ? (string) $row->ma_ngan_hang : null,
                'ten_ngan_hang' => $row->ten_ngan_hang !== null ? (string) $row->ten_ngan_hang : null,
                'effective_tier' => $effectiveTier,
                'same_topic' => $sameTopic,
                'same_level' => $sameLevel,
                'match_score' => $matchScore,
            ];
        }

        usort($candidates, static fn (array $a, array $b): int => $b['match_score'] <=> $a['match_score']);
        return [
            'examId' => $examId,
            'items' => array_slice($candidates, 0, $limit),
            'totalEligible' => count($candidates),
        ];
    }

    /**
     * Hoán đổi 1-1 câu hỏi tương đương trong đề thi nháp (giữ nguyên phần thi, thứ tự, điểm tối đa).
     */
    public function swapQuestion(string $actor, string $examId, string $oldQuestionId, array $body): array
    {
        $d = QuestionBankService::validate($body, [
            'replacementQuestionId' => 'required|string|max:120',
            'expectedVersion' => 'required|integer|min:1',
        ]);
        $replacementId = trim((string) $d['replacementQuestionId']);
        if ($replacementId === $oldQuestionId) {
            throw new BadRequestException('Câu hỏi thay thế phải khác câu hỏi hiện tại.');
        }

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $examId, $oldQuestionId, $replacementId, $body): array {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($examId));
            $exam = $db->table('de_thi')->where('ma_de', $examId)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($exam, $body);
            $this->assertDraftAndEditable($exam);

            $slot = $db->table('cau_hoi_trong_de')
                ->where('ma_de', $examId)
                ->where('ma_cau_hoi', $oldQuestionId)
                ->lockForUpdate()
                ->first();
            if (!$slot) {
                throw new NotFoundException('Câu hỏi cần thay thế không nằm trong đề thi.');
            }

            if ($db->table('cau_hoi_trong_de')->where('ma_de', $examId)->where('ma_cau_hoi', $replacementId)->exists()) {
                throw new BadRequestException('Câu hỏi thay thế đã tồn tại trong đề thi này.');
            }

            $candidate = $db->table('cau_hoi as q')
                ->join('chu_de as t', 't.ma_chu_de', '=', 'q.ma_chu_de')
                ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
                ->where('q.ma_cau_hoi', $replacementId)
                ->lock('FOR SHARE OF q, t')
                ->first([
                    'q.ma_cau_hoi', 'q.dinh_dang_cau', 'q.trang_thai', 'q.da_duyet',
                    'q.muc_truy_cap', 'q.phien_ban', 'q.ma_ngan_hang',
                    't.ma_mon', 't.trang_thai as topic_trang_thai',
                    'b.trang_thai as bank_trang_thai', 'b.muc_truy_cap as bank_muc_truy_cap',
                ]);
            if (!$candidate) {
                throw new NotFoundException('Không tìm thấy câu hỏi thay thế.');
            }

            $this->assertQuestionEligibleForSlot($exam, $candidate, (string) $slot->phan_thi);

            $db->table('cau_hoi_trong_de')
                ->where('id', $slot->id)
                ->update([
                    'ma_cau_hoi' => $replacementId,
                    'phien_ban_cau_hoi' => (int) ($candidate->phien_ban ?? 1),
                ]);

            $db->table('de_thi')->where('ma_de', $examId)->update([
                'phien_ban' => (int) $exam->phien_ban + 1,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_QUESTION_SWAP', $examId, [
                'from' => $oldQuestionId,
                'to' => $replacementId,
                'part' => $slot->phan_thi,
                'order' => (int) $slot->thu_tu,
            ]);

            return $this->detail($examId);
        });
    }

    /**
     * Thêm, xóa hoặc sắp xếp lại danh sách câu hỏi (`cau_hoi_trong_de`) của đề thi nháp.
     */
    public function updateQuestions(string $actor, string $examId, array $body): array
    {
        $d = QuestionBankService::validate($body, [
            'expectedVersion' => 'required|integer|min:1',
            'items' => 'present|array|max:200',
            'items.*.ma_cau_hoi' => 'required|string|max:120|distinct',
            'items.*.phan_thi' => 'required|in:phan_I,phan_II,phan_III',
            'items.*.diem_toi_da' => 'required|numeric|gt:0|max:10',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $examId, $body, $d): array {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($examId));
            $exam = $db->table('de_thi')->where('ma_de', $examId)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($exam, $body);
            $this->assertDraftAndEditable($exam);

            $items = $d['items'];
            $questionIds = array_map(static fn (array $it): string => (string) $it['ma_cau_hoi'], $items);

            /** @var \Illuminate\Support\Collection<string, object> $questionMap */
            $questionMap = collect();
            if ($questionIds !== []) {
                $questionMap = $db->table('cau_hoi as q')
                    ->join('chu_de as t', 't.ma_chu_de', '=', 'q.ma_chu_de')
                    ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
                    ->whereIn('q.ma_cau_hoi', $questionIds)
                    ->orderBy('q.ma_cau_hoi')
                    ->lock('FOR SHARE OF q, t')
                    ->get([
                        'q.ma_cau_hoi', 'q.dinh_dang_cau', 'q.trang_thai', 'q.da_duyet',
                        'q.muc_truy_cap', 'q.phien_ban', 'q.ma_ngan_hang',
                        't.ma_mon', 't.trang_thai as topic_trang_thai',
                        'b.trang_thai as bank_trang_thai', 'b.muc_truy_cap as bank_muc_truy_cap',
                    ])
                    ->keyBy('ma_cau_hoi');
            }

            // Nhóm ổn định theo thứ tự Phần I -> Phần II -> Phần III, giữ nguyên thứ tự người dùng chọn trong từng phần
            $byPart = ['phan_I' => [], 'phan_II' => [], 'phan_III' => []];
            foreach ($items as $entry) {
                $qid = (string) $entry['ma_cau_hoi'];
                $part = (string) $entry['phan_thi'];
                $points = round((float) $entry['diem_toi_da'], 2);
                if ($points <= 0) {
                    throw new BadRequestException("Điểm tối đa của câu {$qid} phải lớn hơn 0.");
                }
                $qRow = $questionMap->get($qid);
                if (!$qRow) {
                    throw new BadRequestException("Không tìm thấy câu hỏi '{$qid}'.");
                }
                $this->assertQuestionEligibleForSlot($exam, $qRow, $part, requirePublished: false);
                $byPart[$part][] = [
                    'ma_cau_hoi' => $qid,
                    'phan_thi' => $part,
                    'diem_toi_da' => $points,
                    'phien_ban_cau_hoi' => (int) ($qRow->phien_ban ?? 1),
                ];
            }

            $ordered = [...$byPart['phan_I'], ...$byPart['phan_II'], ...$byPart['phan_III']];

            $db->table('cau_hoi_trong_de')->where('ma_de', $examId)->delete();
            if ($ordered !== []) {
                $insertRows = [];
                foreach ($ordered as $idx => $row) {
                    $insertRows[] = [
                        'ma_de' => $examId,
                        'ma_cau_hoi' => $row['ma_cau_hoi'],
                        'phan_thi' => $row['phan_thi'],
                        'thu_tu' => $idx + 1,
                        'diem_toi_da' => sprintf('%.2f', $row['diem_toi_da']),
                        'phien_ban_cau_hoi' => $row['phien_ban_cau_hoi'],
                    ];
                }
                $db->table('cau_hoi_trong_de')->insert($insertRows);
            }

            $db->table('de_thi')->where('ma_de', $examId)->update([
                'phien_ban' => (int) $exam->phien_ban + 1,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_QUESTIONS_UPDATED', $examId, [
                'questionCount' => count($ordered),
                'phan_I' => count($byPart['phan_I']),
                'phan_II' => count($byPart['phan_II']),
                'phan_III' => count($byPart['phan_III']),
            ]);

            return $this->detail($examId);
        });
    }

    private function assertDraftAndEditable(object $exam): void
    {
        if ((string) $exam->trang_thai !== 'draft') {
            throw new AppError(
                'Chỉ được thêm, xóa, sắp xếp hoặc hoán đổi câu hỏi khi đề thi đang ở trạng thái Bản nháp.',
                409,
                'EXAM_LOCKED'
            );
        }
        $attemptCount = (int) $this->shared->db()->table('bai_lam')->where('ma_de', (string) $exam->ma_de)->count();
        if ($attemptCount > 0) {
            throw new AppError(
                "Đề thi đã có {$attemptCount} lượt học sinh làm bài; không thể chỉnh sửa cấu trúc câu hỏi.",
                409,
                'EXAM_LOCKED',
                ['attemptCount' => $attemptCount]
            );
        }
    }

    private function assertQuestionEligibleForSlot(object $exam, object $candidate, string $part, bool $requirePublished = true): void
    {
        if ((string) $candidate->ma_mon !== (string) $exam->ma_mon) {
            throw new BadRequestException("Câu hỏi {$candidate->ma_cau_hoi} không thuộc môn học của đề thi.");
        }
        $expectedFormat = self::formatForPart($part);
        if ((string) $candidate->dinh_dang_cau !== $expectedFormat) {
            throw new BadRequestException(
                "Câu hỏi {$candidate->ma_cau_hoi} có định dạng {$candidate->dinh_dang_cau} không khớp với {$part} (yêu cầu {$expectedFormat})."
            );
        }
        if ($requirePublished) {
            if ((string) $candidate->trang_thai !== 'published' || !(bool) $candidate->da_duyet) {
                throw new BadRequestException("Câu hỏi {$candidate->ma_cau_hoi} chưa được xuất bản/phê duyệt.");
            }
            if ((string) ($candidate->topic_trang_thai ?? 'published') !== 'published') {
                throw new BadRequestException("Câu hỏi {$candidate->ma_cau_hoi} thuộc chủ đề chưa xuất bản.");
            }
            if ($candidate->ma_ngan_hang !== null && (string) ($candidate->bank_trang_thai ?? '') !== 'active') {
                throw new BadRequestException("Câu hỏi {$candidate->ma_cau_hoi} thuộc ngân hàng không hoạt động.");
            }
        }
        $effectiveTier = QuestionBankService::effectiveTier(
            $candidate->bank_muc_truy_cap !== null ? (string) $candidate->bank_muc_truy_cap : null,
            (string) $candidate->muc_truy_cap
        );
        if (QuestionBankService::tierRank($effectiveTier) > QuestionBankService::tierRank((string) $exam->muc_truy_cap)) {
            throw new BadRequestException(
                "Câu hỏi {$candidate->ma_cau_hoi} có gói truy cập hiệu lực ({$effectiveTier}) cao hơn gói của đề ({$exam->muc_truy_cap}).",
                'EXAM_TIER_OR_PUBLISH_VIOLATION'
            );
        }
    }

    private static function formatForPart(string $part): string
    {
        return match ($part) {
            'phan_I' => 'nhieu_lua_chon',
            'phan_II' => 'dung_sai',
            'phan_III' => 'tra_loi_ngan',
            default => throw new BadRequestException('Phần thi không hợp lệ.'),
        };
    }

    private static function partForFormat(string $format): string
    {
        return match ($format) {
            'nhieu_lua_chon' => 'phan_I',
            'dung_sai' => 'phan_II',
            'tra_loi_ngan' => 'phan_III',
            default => 'phan_I',
        };
    }

    public function updateStatus(string $actor, string $id, array $body): array
    {
        $normalized = $body;
        if (!array_key_exists('scheduledPublishAt', $normalized) && array_key_exists('scheduled_publish_at', $normalized)) {
            $normalized['scheduledPublishAt'] = $normalized['scheduled_publish_at'];
        }
        if (array_key_exists('scheduledPublishAt', $normalized) && is_string($normalized['scheduledPublishAt']) && trim($normalized['scheduledPublishAt']) === '') {
            $normalized['scheduledPublishAt'] = null;
        }

        $d = QuestionBankService::validate($normalized, [
            'status' => 'required|in:draft,in_review,scheduled,published,archived',
            'scheduledPublishAt' => 'nullable|date',
            'expectedVersion' => 'required|integer|min:1',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $normalized, $d) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($id));
            $old = $db->table('de_thi')->where('ma_de', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($old, $normalized);

            $targetStatus = (string) $d['status'];
            $attemptCount = (int) $db->table('bai_lam')->where('ma_de', $id)->count();

            if (in_array($targetStatus, ['draft', 'in_review', 'scheduled'], true) && $attemptCount > 0) {
                throw new AppError(
                    'Đề thi đã có học sinh làm bài (' . $attemptCount . ' lượt), không thể chuyển về Bản nháp/Chờ duyệt/Hẹn giờ. Vui lòng chuyển sang Lưu trữ để bảo toàn lịch sử bài thi.',
                    409,
                    'EXAM_IN_USE',
                    ['attemptCount' => $attemptCount]
                );
            }

            $scheduledIso = null;
            if ($targetStatus === 'scheduled') {
                $rawAt = $d['scheduledPublishAt'] ?? ($old->mo_luc !== null ? (string) $old->mo_luc : null);
                if (!is_string($rawAt) || trim($rawAt) === '') {
                    throw new BadRequestException(
                        'Vui lòng chọn thời điểm hẹn giờ xuất bản (hoặc thiết lập Thời gian mở đề `mo_luc` ở tương lai).',
                        'INVALID_SCHEDULE_TIME'
                    );
                }
                $schedTs = strtotime($rawAt);
                if ($schedTs === false || $schedTs <= time()) {
                    throw new BadRequestException(
                        'Thời điểm hẹn giờ xuất bản đề thi phải nằm trong tương lai.',
                        'INVALID_SCHEDULE_TIME'
                    );
                }
                $scheduledIso = date('c', $schedTs);
            }

            if (in_array($targetStatus, ['published', 'scheduled'], true)) {
                $rows = $this->loadExamQuestionRows($id, true);
                $issues = $this->collectIntegrityIssues($rows, (string) $old->muc_truy_cap, true);
                if ($issues !== []) {
                    throw new BadRequestException(
                        'Không thể xuất bản/hẹn giờ đề thi: ' . implode(' ', $issues),
                        'EXAM_PUBLISH_BLOCKED',
                        ['issues' => $issues]
                    );
                }
            }

            $db->table('de_thi')->where('ma_de', $id)->update([
                'trang_thai' => $targetStatus,
                'scheduled_publish_at' => $scheduledIso,
                'phien_ban' => (int) $old->phien_ban + 1,
                'updated_by' => \Illuminate\Support\Str::isUuid($actor) ? $actor : null,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_STATUS', $id, [
                'from' => $old->trang_thai,
                'to' => $targetStatus,
                'scheduledPublishAt' => $scheduledIso,
                'attemptCount' => $attemptCount,
            ]);

            return $this->detail($id);
        });
    }

    /**
     * Dùng nội bộ cho `ScheduledPublishService` kiểm tra toàn vẹn đề thi trước khi tự động phát hành.
     *
     * @return string[]
     */
    public function evaluateIntegrityForScheduledPublish(string $examId, string $examTier): array
    {
        $rows = $this->loadExamQuestionRows($examId, true);
        return $this->collectIntegrityIssues($rows, $examTier, true);
    }

    /**
     * @return array<int, object>
     */
    private function loadExamQuestionRows(string $examId, bool $lockForShare): array
    {
        $db = $this->shared->db();
        $q = $db->table('cau_hoi_trong_de as ctd')
            ->join('cau_hoi as q', 'q.ma_cau_hoi', '=', 'ctd.ma_cau_hoi')
            ->join('chu_de as t', 't.ma_chu_de', '=', 'q.ma_chu_de')
            ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
            ->where('ctd.ma_de', $examId)
            ->orderByRaw("CASE ctd.phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END")
            ->orderBy('ctd.thu_tu')
            ->select(
                'ctd.thu_tu',
                'ctd.phan_thi',
                'ctd.diem_toi_da',
                'q.ma_cau_hoi',
                'q.noi_dung',
                'q.dinh_dang_cau',
                'q.muc_do',
                'q.du_lieu_cau_hoi',
                'q.dap_an_dung',
                'q.loi_giai',
                'q.trang_thai',
                'q.da_duyet',
                'q.muc_truy_cap',
                'q.ma_ngan_hang',
                'q.ma_chu_de',
                'q.sinh_boi_ai',
                't.ten_chu_de',
                't.trang_thai as topic_trang_thai',
                'b.ten_ngan_hang',
                'b.trang_thai as bank_trang_thai',
                'b.muc_truy_cap as bank_muc_truy_cap'
            );

        if ($lockForShare) {
            $q->lock('FOR SHARE OF ctd, q, t');
        }

        return $q->get()->all();
    }

    /**
     * Kiểm tra tính toàn vẹn của đề thi trước khi xuất bản hoặc thay đổi gói truy cập.
     *
     * @param array<int, object> $rows
     * @return string[]
     */
    private function collectIntegrityIssues(array $rows, string $examTier, bool $requirePublishReady): array
    {
        $issues = [];
        if ($requirePublishReady && $rows === []) {
            $issues[] = 'Đề thi phải có ít nhất 1 câu hỏi trước khi xuất bản.';
            return $issues;
        }

        $examTierRank = QuestionBankService::tierRank($examTier);
        $unpublishedCount = 0;
        $archivedBankCount = 0;
        $unpublishedTopicCount = 0;
        $tierViolationCount = 0;

        foreach ($rows as $row) {
            $effectiveTier = QuestionBankService::effectiveTier(
                $row->bank_muc_truy_cap !== null ? (string) $row->bank_muc_truy_cap : null,
                (string) $row->muc_truy_cap
            );
            if (QuestionBankService::tierRank($effectiveTier) > $examTierRank) {
                $tierViolationCount++;
            }

            if ($requirePublishReady) {
                if ((string) $row->trang_thai !== 'published' || !(bool) $row->da_duyet) {
                    $unpublishedCount++;
                }
                if ($row->ma_ngan_hang !== null && (string) ($row->bank_trang_thai ?? '') !== 'active') {
                    $archivedBankCount++;
                }
                if ((string) ($row->topic_trang_thai ?? 'published') !== 'published') {
                    $unpublishedTopicCount++;
                }
            }
        }

        if ($unpublishedCount > 0) {
            $issues[] = "Có {$unpublishedCount} câu hỏi trong đề chưa ở trạng thái Đã xuất bản/Đã duyệt.";
        }
        if ($archivedBankCount > 0) {
            $issues[] = "Có {$archivedBankCount} câu hỏi thuộc ngân hàng đang lưu trữ (không hoạt động).";
        }
        if ($unpublishedTopicCount > 0) {
            $issues[] = "Có {$unpublishedTopicCount} câu hỏi thuộc chủ đề chưa xuất bản.";
        }
        if ($tierViolationCount > 0) {
            $issues[] = "Có {$tierViolationCount} câu hỏi có mức truy cập hiệu lực cao hơn gói truy cập của đề ({$examTier}); không thể hạ gói hoặc xuất bản để tránh rò rỉ câu hỏi VIP/nâng cao.";
        }

        return $issues;
    }

    private static function formatExamRow(object $row): array
    {
        return [
            'ma_de' => (string) $row->ma_de,
            'ma_mon' => (string) $row->ma_mon,
            'ten_mon' => $row->ten_mon !== null ? (string) $row->ten_mon : (string) $row->ma_mon,
            'tieu_de' => (string) $row->tieu_de,
            'ten_de' => $row->ten_de !== null ? (string) $row->ten_de : (string) $row->tieu_de,
            'loai_de' => (string) $row->loai_de,
            'thoi_gian_phut' => (int) $row->thoi_gian_phut,
            'trang_thai' => (string) $row->trang_thai,
            'muc_truy_cap' => (string) $row->muc_truy_cap,
            'thang_diem' => (float) $row->thang_diem,
            'nguong_dat' => (float) $row->nguong_dat,
            'nam' => isset($row->nam) && $row->nam !== null ? (int) $row->nam : null,
            'so_lan_lam_toi_da' => isset($row->so_lan_lam_toi_da) && $row->so_lan_lam_toi_da !== null ? (int) $row->so_lan_lam_toi_da : null,
            'mo_luc' => isset($row->mo_luc) && $row->mo_luc !== null ? DatabaseConnection::toIso8601((string) $row->mo_luc) : null,
            'dong_luc' => isset($row->dong_luc) && $row->dong_luc !== null ? DatabaseConnection::toIso8601((string) $row->dong_luc) : null,
            'xao_tron_cau' => (bool) ($row->xao_tron_cau ?? false),
            'xao_tron_phuong_an' => (bool) ($row->xao_tron_phuong_an ?? false),
            'hien_dap_an' => (string) ($row->hien_dap_an ?? 'sau_khi_nop'),
            'scheduled_publish_at' => isset($row->scheduled_publish_at) && $row->scheduled_publish_at !== null
                ? DatabaseConnection::toIso8601((string) $row->scheduled_publish_at)
                : null,
            'slug' => $row->slug ?? null,
            'meta_title' => $row->meta_title ?? null,
            'meta_description' => $row->meta_description ?? null,
            'og_image' => $row->og_image ?? null,
            'phien_ban' => (int) ($row->phien_ban ?? 1),
            'ma_khuon' => $row->ma_khuon !== null ? (string) $row->ma_khuon : null,
            'ten_khuon' => $row->ten_khuon !== null ? (string) $row->ten_khuon : null,
            'so_cau_thuc_te' => (int) ($row->so_cau_thuc_te ?? 0),
            'tong_diem_toi_da' => (float) ($row->tong_diem_toi_da ?? 0),
            'so_cau_phan_1' => (int) ($row->so_cau_phan_1 ?? 0),
            'so_cau_phan_2' => (int) ($row->so_cau_phan_2 ?? 0),
            'so_cau_phan_3' => (int) ($row->so_cau_phan_3 ?? 0),
            'so_luot_lam' => (int) ($row->so_luot_lam ?? 0),
            'created_at' => $row->created_at !== null ? (string) $row->created_at : null,
            'updated_at' => $row->updated_at !== null ? (string) $row->updated_at : null,
        ];
    }
}
