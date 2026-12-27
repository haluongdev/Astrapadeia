<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\{AppError, BadRequestException, NotFoundException};

final class QuestionBankService
{
    public const FORMATS = 'nhieu_lua_chon,dung_sai,tra_loi_ngan';
    public const LEVELS = 'biet,hieu,van_dung';
    private const TIER_RANK = ['public' => 0, 'free' => 1, 'vip' => 2];
    private static ?bool $bankHasUpdatedAt = null;

    public function db()
    {
        return DB::connection('pgsql');
    }

    public static function validate(array $body, array $rules): array
    {
        $v = Validator::make($body, $rules);
        if ($v->fails()) {
            throw new BadRequestException('Dữ liệu không hợp lệ', 'VALIDATION_ERROR', $v->errors()->toArray());
        }
        return $v->validated();
    }

    public static function version(object $row, array $input): void
    {
        if (!is_int($input['expectedVersion'] ?? null) || $input['expectedVersion'] !== (int) $row->phien_ban) {
            throw new AppError(
                'Phiên bản đã đổi hoặc thiếu expectedVersion.',
                409,
                'VERSION_CONFLICT',
                ['currentVersion' => (int) $row->phien_ban]
            );
        }
    }

    public static function json(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }

    public function audit(string $actor, string $action, string $id, array $details = []): void
    {
        (new AuditLogRepository($this->db()->getPdo()))->record($actor, $action, $id, $details);
    }

    private function bankSupportsUpdatedAt(): bool
    {
        if (self::$bankHasUpdatedAt === null) {
            self::$bankHasUpdatedAt = Schema::connection('pgsql')->hasColumn('ngan_hang_cau_hoi', 'updated_at');
        }
        return self::$bankHasUpdatedAt;
    }

    private static function normalizeComparisonText(string $value): string
    {
        $collapsed = (string) preg_replace('/\s+/u', ' ', trim($value));
        return mb_strtolower($collapsed, 'UTF-8');
    }

    public static function contentHash(string $value): string
    {
        return md5(self::normalizeComparisonText($value));
    }

    private static function escapeLike(string $value): string
    {
        return addcslashes(mb_substr(trim($value), 0, 120), '\\%_');
    }

    public static function tierRank(string $tier): int
    {
        return self::TIER_RANK[$tier] ?? 1;
    }

    public static function effectiveTier(?string $bankTier, string $questionTier): string
    {
        $bRank = $bankTier !== null ? (self::TIER_RANK[$bankTier] ?? 0) : 0;
        $qRank = self::TIER_RANK[$questionTier] ?? 1;
        $max = max($bRank, $qRank);
        return match ($max) {
            2 => 'vip',
            1 => 'free',
            default => 'public',
        };
    }

    private function isQuestionInUse(string $id): bool
    {
        foreach (['cau_hoi_trong_de', 'cau_tra_loi', 'bai_luyen_tap_cau_hoi', 'so_cau_sai'] as $table) {
            if ($this->db()->table($table)->where('ma_cau_hoi', $id)->exists()) {
                return true;
            }
        }
        return false;
    }

    /**
     * @param array<string, mixed> $filters
     */
    public function bank(?string $id, array $filters = []): array
    {
        $counts = $this->db()->table('cau_hoi')
            ->selectRaw("ma_ngan_hang,
                COUNT(*)::int AS question_count,
                COUNT(*) FILTER (WHERE trang_thai = 'published')::int AS published_count,
                COUNT(*) FILTER (WHERE trang_thai = 'draft')::int AS draft_count,
                COUNT(*) FILTER (WHERE trang_thai = 'archived')::int AS archived_count")
            ->whereNotNull('ma_ngan_hang')
            ->groupBy('ma_ngan_hang');

        $q = $this->db()->table('ngan_hang_cau_hoi as b')
            ->leftJoin('chu_de as t', 't.ma_chu_de', '=', 'b.ma_chu_de')
            ->leftJoinSub($counts, 'qc', static function ($join): void {
                $join->on('qc.ma_ngan_hang', '=', 'b.ma_ngan_hang');
            })
            ->selectRaw('b.*, t.khoi_lop,
                COALESCE(qc.question_count, 0)::int AS question_count,
                COALESCE(qc.published_count, 0)::int AS published_count,
                COALESCE(qc.draft_count, 0)::int AS draft_count,
                COALESCE(qc.archived_count, 0)::int AS archived_count');

        if ($id !== null) {
            $row = $q->where('b.ma_ngan_hang', $id)->first() ?? throw new NotFoundException('Không tìm thấy ngân hàng');
            return ['item' => $row];
        }

        if (is_string($filters['subjectId'] ?? null) && $filters['subjectId'] !== '') {
            $q->where('b.ma_mon', $filters['subjectId']);
        }
        if (is_string($filters['tier'] ?? null) && in_array($filters['tier'], ['public', 'free', 'vip'], true)) {
            $q->where('b.muc_truy_cap', $filters['tier']);
        }
        if (is_string($filters['status'] ?? null) && in_array($filters['status'], ['active', 'archived'], true)) {
            $q->where('b.trang_thai', $filters['status']);
        }
        if (is_string($filters['search'] ?? null) && trim($filters['search']) !== '') {
            $needle = '%' . self::escapeLike($filters['search']) . '%';
            $q->where(static function ($w) use ($needle): void {
                $w->where('b.ten_ngan_hang', 'ilike', $needle)
                    ->orWhere('b.ma_ngan_hang', 'ilike', $needle);
            });
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $limit = max(1, min(200, (int) ($filters['limit'] ?? 200)));
        $offset = ($page - 1) * $limit;

        $total = (clone $q)->count('b.ma_ngan_hang');
        $items = $q->orderBy('b.ma_ngan_hang')->offset($offset)->limit($limit)->get();
        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'hasMore' => ($offset + $items->count()) < $total,
        ];
    }

    public function saveBank(string $actor, ?string $id, array $body): array
    {
        $d = self::validate($body, [
            'title' => 'required|string|max:250',
            'subjectId' => 'required|string|max:120',
            'topicId' => 'nullable|string|max:120',
            'status' => 'required|in:active,archived',
            'tier' => 'required|in:public,free,vip',
        ]);
        $targetTopicId = !empty($d['topicId']) ? (string) $d['topicId'] : null;

        return $this->db()->transaction(function () use ($actor, $id, $d, $body, $targetTopicId) {
            $banks = $this->db()->table('ngan_hang_cau_hoi');
            $old = $id === null ? null : (clone $banks)->where('ma_ngan_hang', $id)->lockForUpdate()->first();
            if ($id !== null && !$old) {
                throw new NotFoundException('Không tìm thấy ngân hàng');
            }
            if ($old) {
                self::version($old, $body);
            }

            if (
                !$this->db()->table('mon_hoc')->where('ma_mon', $d['subjectId'])->sharedLock()->first()
                || ($targetTopicId !== null && !$this->db()->table('chu_de')
                    ->where('ma_mon', $d['subjectId'])
                    ->where('ma_chu_de', $targetTopicId)
                    ->sharedLock()
                    ->first())
            ) {
                throw new BadRequestException('Môn học hoặc chủ đề không tồn tại / không khớp môn học.');
            }

            // Smart scope check: allow widening (topic -> whole subject) or changing scope
            // as long as no existing question in this bank becomes incompatible with the new scope.
            if ($old && ($old->ma_mon !== $d['subjectId'] || $old->ma_chu_de !== $targetTopicId)) {
                $incompatible = $this->db()->table('cau_hoi as q')
                    ->join('chu_de as c', 'c.ma_chu_de', '=', 'q.ma_chu_de')
                    ->where('q.ma_ngan_hang', $id)
                    ->where(static function ($w) use ($d, $targetTopicId): void {
                        $w->where('c.ma_mon', '<>', $d['subjectId']);
                        if ($targetTopicId !== null) {
                            $w->orWhere('q.ma_chu_de', '<>', $targetTopicId);
                        }
                    })
                    ->count();

                if ($incompatible > 0) {
                    throw new AppError(
                        "Ngân hàng đang có {$incompatible} câu hỏi không thuộc phạm vi môn/chủ đề mới; không thể thu hẹp hoặc đổi môn.",
                        409,
                        'BANK_IN_USE',
                        ['incompatibleCount' => $incompatible]
                    );
                }
            }

            $id ??= 'BANK-' . Str::uuid();
            $values = [
                'ten_ngan_hang' => trim($d['title']),
                'ma_mon' => $d['subjectId'],
                'ma_chu_de' => $targetTopicId,
                'trang_thai' => $d['status'],
                'muc_truy_cap' => $d['tier'],
                'phien_ban' => $old ? $old->phien_ban + 1 : 1,
            ];
            if ($this->bankSupportsUpdatedAt()) {
                $values['updated_at'] = now();
            }

            $old
                ? $banks->where('ma_ngan_hang', $id)->update($values)
                : $banks->insert(['ma_ngan_hang' => $id] + $values);

            $this->audit($actor, 'CMS_QUESTION_BANK_SAVE', $id, [
                'tier' => $d['tier'],
                'status' => $d['status'],
                'topicId' => $targetTopicId,
            ]);
            return $this->bank($id);
        });
    }

    public function updateBankStatus(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, ['status' => 'required|in:active,archived']);

        return $this->db()->transaction(function () use ($actor, $id, $d, $body) {
            $banks = $this->db()->table('ngan_hang_cau_hoi');
            $old = (clone $banks)->where('ma_ngan_hang', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy ngân hàng');
            self::version($old, $body);

            $values = [
                'trang_thai' => $d['status'],
                'phien_ban' => $old->phien_ban + 1,
            ];
            if ($this->bankSupportsUpdatedAt()) {
                $values['updated_at'] = now();
            }

            $banks->where('ma_ngan_hang', $id)->update($values);
            $this->audit($actor, 'CMS_QUESTION_BANK_STATUS', $id, ['status' => $d['status']]);
            return $this->bank($id);
        });
    }

    private function enrichQuestionRow(array $raw): array
    {
        $norm = QuestionRepository::normalizeRow($raw);
        $bankTier = is_string($raw['bank_tier'] ?? null) ? $raw['bank_tier'] : null;
        $bankStatus = is_string($raw['bank_status'] ?? null) ? $raw['bank_status'] : null;
        $qTier = (string) ($norm['muc_truy_cap'] ?? 'free');

        $norm['bank_tier'] = $bankTier;
        $norm['bank_status'] = $bankStatus;
        $norm['ten_ngan_hang'] = $raw['ten_ngan_hang'] ?? null;
        $norm['effective_tier'] = self::effectiveTier($bankTier, $qTier);
        $norm['is_hidden_by_bank'] = !empty($norm['ma_ngan_hang']) && $bankStatus === 'archived';
        $norm['in_use'] = (bool) ($raw['in_use'] ?? false);
        return $norm;
    }

    /**
     * @param array<string, mixed>|string|null $filtersOrBank
     */
    public function questions(?string $id, array|string|null $filtersOrBank = null, int $page = 1): array
    {
        $filters = is_array($filtersOrBank)
            ? $filtersOrBank
            : ['bank' => $filtersOrBank, 'page' => $page];

        $q = $this->db()->table('cau_hoi as q')
            ->leftJoin('chu_de as c', 'c.ma_chu_de', '=', 'q.ma_chu_de')
            ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
            ->selectRaw('q.*, c.ma_mon, c.ten_chu_de, c.khoi_lop,
                b.ten_ngan_hang, b.muc_truy_cap AS bank_tier, b.trang_thai AS bank_status,
                (
                    EXISTS (SELECT 1 FROM cau_hoi_trong_de ctd WHERE ctd.ma_cau_hoi = q.ma_cau_hoi)
                    OR EXISTS (SELECT 1 FROM cau_tra_loi ctl WHERE ctl.ma_cau_hoi = q.ma_cau_hoi)
                    OR EXISTS (SELECT 1 FROM bai_luyen_tap_cau_hoi blq WHERE blq.ma_cau_hoi = q.ma_cau_hoi)
                ) AS in_use');

        if ($id !== null) {
            $row = $q->where('q.ma_cau_hoi', $id)->first()
                ?? throw new NotFoundException('Không tìm thấy câu hỏi');
            return ['item' => $this->enrichQuestionRow((array) $row)];
        }

        if (is_string($filters['bank'] ?? null) && $filters['bank'] !== '') {
            $q->where('q.ma_ngan_hang', $filters['bank']);
        }
        if (is_string($filters['subjectId'] ?? null) && $filters['subjectId'] !== '') {
            $q->where('c.ma_mon', $filters['subjectId']);
        }
        if (is_string($filters['topicId'] ?? null) && $filters['topicId'] !== '') {
            $q->where('q.ma_chu_de', $filters['topicId']);
        }
        if (is_string($filters['format'] ?? null) && in_array($filters['format'], ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'], true)) {
            $q->where('q.dinh_dang_cau', $filters['format']);
        }
        if (is_string($filters['level'] ?? null) && in_array($filters['level'], ['biet', 'hieu', 'van_dung'], true)) {
            $q->where('q.muc_do', $filters['level']);
        }
        if (is_string($filters['tier'] ?? null) && in_array($filters['tier'], ['public', 'free', 'vip'], true)) {
            $q->where('q.muc_truy_cap', $filters['tier']);
        }
        if (is_string($filters['status'] ?? null) && in_array($filters['status'], ['draft', 'published', 'archived'], true)) {
            $q->where('q.trang_thai', $filters['status']);
        }
        if (is_string($filters['search'] ?? null) && trim($filters['search']) !== '') {
            $needle = '%' . self::escapeLike($filters['search']) . '%';
            $tagNeedle = '%' . self::escapeLike((string) preg_replace('/\s+/u', ' ', trim($filters['search']))) . '%';
            $q->where(static function ($w) use ($needle, $tagNeedle): void {
                $w->where('q.noi_dung', 'ilike', $needle)
                    ->orWhere('q.ma_cau_hoi', 'ilike', $needle)
                    ->orWhereRaw("COALESCE(array_to_string(q.the, ' '), '') ILIKE ?", [$tagNeedle]);
            });
        }

        $resolvedPage = max(1, min(10000, (int) ($filters['page'] ?? $page)));
        $pageSize = 50;
        $total = (int) (clone $q)->count();

        $rows = $q->orderBy('q.ma_cau_hoi')
            ->offset(($resolvedPage - 1) * $pageSize)
            ->limit($pageSize + 1)
            ->get();

        return [
            'items' => $rows->take($pageSize)->map(fn ($r) => $this->enrichQuestionRow((array) $r))->values(),
            'hasMore' => $rows->count() > $pageSize,
            'total' => $total,
            'page' => $resolvedPage,
            'pageSize' => $pageSize,
        ];
    }

    public function questionData(array $body): array
    {
        // Allow short-answer payloads to omit or pass empty/null `options` without triggering size:4 validation.
        if (($body['format'] ?? null) === 'tra_loi_ngan' && array_key_exists('options', $body)) {
            if ($body['options'] === null || $body['options'] === []) {
                unset($body['options']);
            }
        }

        $d = self::validate($body, [
            'bankId' => 'required|string|max:120',
            'topicId' => 'required|string|max:120',
            'content' => 'required|string|max:20000',
            'format' => 'required|in:' . self::FORMATS,
            'level' => 'required|in:' . self::LEVELS,
            'explanation' => 'nullable|string|max:20000',
            'status' => 'required|in:draft,published,archived',
            'tier' => 'required|in:public,free,vip',
            'tags' => 'sometimes|array|list|max:30',
            'tags.*' => 'required|string|max:60',
            'options' => 'sometimes|array|list|size:4',
            'options.*' => 'required|string|max:3000',
            'answer' => 'present',
            'imageUrl' => 'nullable|string|max:2048',
            'tolerance' => 'nullable|numeric|min:0|max:9999.999999',
            'unit' => 'nullable|string|max:80',
            'don_vi' => 'nullable|string|max:80',
        ]);

        $errors = [];
        $content = trim($d['content']);
        if ($content === '') {
            $errors['content'][] = 'Nội dung đề bài không được để trống.';
        }

        $answer = $d['answer'];
        $options = array_map('trim', $d['options'] ?? []);
        $payload = [];
        $key = [];

        if ($d['format'] === 'nhieu_lua_chon') {
            if (count($options) !== 4 || in_array('', $options, true)) {
                $errors['options'][] = 'Phần I yêu cầu nhập đủ 4 phương án A, B, C, D không để trống.';
            } else {
                $normalizedOpts = array_map([self::class, 'normalizeComparisonText'], $options);
                if (count(array_unique($normalizedOpts)) !== 4) {
                    $errors['options'][] = '4 phương án A, B, C, D không được trùng lặp nội dung.';
                }
            }
            if (!is_int($answer) || $answer < 0 || $answer > 3) {
                $errors['answer'][] = 'Đáp án đúng Phần I phải là chỉ số nguyên từ 0 đến 3 (A–D).';
            }
            if (!$errors) {
                $payload = ['phuong_an' => $options];
                $key = ['index' => $answer];
            }
        } elseif ($d['format'] === 'dung_sai') {
            if (count($options) !== 4 || in_array('', $options, true)) {
                $errors['options'][] = 'Phần II yêu cầu nhập đủ 4 mệnh đề a, b, c, d không để trống.';
            } else {
                $normalizedStmts = array_map([self::class, 'normalizeComparisonText'], $options);
                if (count(array_unique($normalizedStmts)) !== 4) {
                    $errors['options'][] = '4 mệnh đề a, b, c, d không được trùng lặp nội dung.';
                }
            }
            if (!is_array($answer) || !array_is_list($answer) || count($answer) !== 4 || count(array_filter($answer, 'is_bool')) !== 4) {
                $errors['answer'][] = 'Đáp án Phần II phải là mảng đúng 4 giá trị boolean [a, b, c, d].';
            }
            if (!$errors) {
                $letters = ['a', 'b', 'c', 'd'];
                $payload = ['menh_de' => array_map(static fn ($i, $text) => ['id' => $i, 'text' => $text], $letters, $options)];
                $key = ['menh_de' => array_combine($letters, $answer)];
            }
        } elseif ($d['format'] === 'tra_loi_ngan') {
            $ansStr = (is_string($answer) || is_int($answer) || is_float($answer)) ? trim((string) $answer) : '';
            if ($ansStr === '' || mb_strlen($ansStr) > 200) {
                $errors['answer'][] = 'Đáp án Phần III không được để trống và tối đa 200 ký tự.';
            } else {
                $key = ['gia_tri' => $ansStr];
                $unit = trim((string) ($d['unit'] ?? $d['don_vi'] ?? ''));
                if ($unit !== '') {
                    $payload['don_vi'] = $unit;
                }
            }
        }

        $explanation = isset($d['explanation']) ? trim($d['explanation']) : null;
        if ($d['status'] === 'published' && ($explanation === null || $explanation === '')) {
            $errors['explanation'][] = 'Bắt buộc nhập lời giải chi tiết khi xuất bản câu hỏi.';
        }

        $rawImageUrl = isset($d['imageUrl']) ? trim((string) $d['imageUrl']) : '';
        if ($rawImageUrl !== '' && !QuestionImageService::isValidImageUrl($rawImageUrl)) {
            $errors['imageUrl'][] = 'Đường dẫn ảnh minh họa không hợp lệ (chỉ chấp nhận ảnh tải lên hệ thống hoặc đường dẫn HTTPS hợp lệ).';
        }

        if ($errors !== []) {
            $firstMsg = (string) (array_values($errors)[0][0] ?? 'Nội dung/đáp án sai định dạng hoặc thiếu lời giải khi xuất bản');
            throw new BadRequestException($firstMsg, 'VALIDATION_ERROR', $errors);
        }

        if ($rawImageUrl !== '') {
            $payload['imageUrl'] = $rawImageUrl;
        }

        // Normalize tags: trim, collapse consecutive spaces, drop empties,
        // and deduplicate case-insensitively while preserving natural accented Vietnamese and order.
        $cleanTags = [];
        $seenTags = [];
        foreach ($d['tags'] ?? [] as $rawTag) {
            $t = (string) preg_replace('/\s+/u', ' ', trim((string) $rawTag));
            if ($t === '') {
                continue;
            }
            $k = mb_strtolower($t, 'UTF-8');
            if (!isset($seenTags[$k])) {
                $seenTags[$k] = true;
                $cleanTags[] = $t;
            }
        }

        return [
            'ma_ngan_hang' => $d['bankId'],
            'ma_chu_de' => $d['topicId'],
            'noi_dung' => $content,
            'dinh_dang_cau' => $d['format'],
            'muc_do' => $d['level'],
            'du_lieu_cau_hoi' => self::json((object) $payload),
            'dap_an_dung' => self::json($key),
            'loi_giai' => $explanation === '' ? null : $explanation,
            'muc_truy_cap' => $d['tier'],
            'trang_thai' => $d['status'],
            'da_duyet' => $d['status'] === 'published',
            'the' => DatabaseConnection::toPgTextArray($cleanTags),
            'sai_so_cho_phep' => $d['format'] === 'tra_loi_ngan' ? ($d['tolerance'] ?? null) : null,
            'content_hash' => self::contentHash($d['content']),
        ];
    }

    private function checkDomain(
        array $data,
        bool $lock,
        bool $enforceTierFloor = true,
        ?array $preloadedBanks = null,
        ?array $preloadedTopics = null
    ): void {
        if ($preloadedBanks !== null && $preloadedTopics !== null) {
            $bank = $preloadedBanks[$data['ma_ngan_hang']] ?? null;
            $topic = $preloadedTopics[$data['ma_chu_de']] ?? null;
        } else {
            $b = $this->db()->table('ngan_hang_cau_hoi')->where('ma_ngan_hang', $data['ma_ngan_hang']);
            $t = $this->db()->table('chu_de')->where('ma_chu_de', $data['ma_chu_de']);
            $bank = ($lock ? $b->sharedLock() : $b)->first();
            $topic = ($lock ? $t->sharedLock() : $t)->first();
        }

        if (!$bank) {
            throw new BadRequestException('Ngân hàng câu hỏi không tồn tại.', 'VALIDATION_ERROR', ['bankId' => ['Ngân hàng không tồn tại.']]);
        }
        if (!$topic) {
            throw new BadRequestException('Chủ đề kiến thức không tồn tại.', 'VALIDATION_ERROR', ['topicId' => ['Chủ đề không tồn tại.']]);
        }
        if ($bank->ma_mon && $bank->ma_mon !== $topic->ma_mon) {
            throw new BadRequestException(
                'Chủ đề không thuộc môn học của ngân hàng đã chọn.',
                'VALIDATION_ERROR',
                ['topicId' => ["Chủ đề thuộc môn {$topic->ma_mon}, không khớp môn {$bank->ma_mon} của ngân hàng."]]
            );
        }
        if ($bank->ma_chu_de && $bank->ma_chu_de !== $topic->ma_chu_de) {
            throw new BadRequestException(
                'Ngân hàng chỉ giới hạn cho 1 chủ đề cố định; chủ đề câu hỏi không khớp.',
                'VALIDATION_ERROR',
                ['topicId' => ["Ngân hàng chỉ nhận chủ đề {$bank->ma_chu_de}."]]
            );
        }
        if ($data['trang_thai'] !== 'archived' && $bank->trang_thai !== 'active') {
            throw new BadRequestException(
                'Ngân hàng câu hỏi đang ở trạng thái Lưu trữ; không thể lưu hoặc xuất bản câu hỏi vào ngân hàng này.',
                'VALIDATION_ERROR',
                ['bankId' => ['Ngân hàng đang bị lưu trữ (archived).']]
            );
        }
        if (
            $enforceTierFloor
            && (self::TIER_RANK[$data['muc_truy_cap']] ?? 1) < (self::TIER_RANK[$bank->muc_truy_cap] ?? 0)
        ) {
            throw new BadRequestException(
                "Gói truy cập câu hỏi ({$data['muc_truy_cap']}) không được thấp hơn gói của ngân hàng ({$bank->muc_truy_cap}).",
                'VALIDATION_ERROR',
                ['tier' => ["Ngân hàng yêu cầu tối thiểu gói {$bank->muc_truy_cap}."]]
            );
        }
    }

    private function duplicate(array $d, ?string $except = null, ?string $ignoreParentId = null): ?object
    {
        $targetNorm = self::normalizeComparisonText((string) $d['noi_dung']);
        $targetHash = (string) ($d['content_hash'] ?? self::contentHash((string) $d['noi_dung']));

        $q = $this->db()->table('cau_hoi')
            ->where('ma_chu_de', $d['ma_chu_de'])
            ->where('dinh_dang_cau', $d['dinh_dang_cau'])
            ->where('trang_thai', '<>', 'archived')
            ->where('content_hash', $targetHash);
        if ($except !== null) {
            $q->where('ma_cau_hoi', '<>', $except);
        }
        if ($ignoreParentId !== null) {
            $q->where('ma_cau_hoi', '<>', $ignoreParentId);
        }
        foreach ($q->orderBy('ma_cau_hoi')->get(['ma_cau_hoi', 'noi_dung']) as $candidate) {
            if (self::normalizeComparisonText((string) $candidate->noi_dung) === $targetNorm) {
                return (object) ['ma_cau_hoi' => $candidate->ma_cau_hoi];
            }
        }
        return null;
    }

    /**
     * Khóa phân mảnh theo ma_chu_de (đồng nhất phạm vi chỉ mục chống trùng lặp) theo thứ tự tăng dần để chống deadlock.
     *
     * @param list<string> $topicIds
     */
    private function acquireTopicLocks(array $topicIds): void
    {
        $unique = array_values(array_unique(array_filter(array_map('strval', $topicIds))));
        sort($unique, SORT_STRING);
        $pdo = $this->db()->getPdo();
        foreach ($unique as $tid) {
            UnitOfWork::acquireAdvisoryLock($pdo, 20261217, UnitOfWork::hashStringToInt($tid));
        }
    }

    public function saveQuestion(string $actor, ?string $id, array $body): array
    {
        $d = $this->questionData($body);

        return $this->db()->transaction(function () use ($actor, $id, $body, $d) {
            $topicsToLock = [(string) $d['ma_chu_de']];
            if ($id !== null) {
                $existingTopic = $this->db()->table('cau_hoi')->where('ma_cau_hoi', $id)->value('ma_chu_de');
                if (is_string($existingTopic) && $existingTopic !== '') {
                    $topicsToLock[] = $existingTopic;
                }
            }
            $this->acquireTopicLocks($topicsToLock);
            $this->checkDomain($d, true);
            $q = $this->db()->table('cau_hoi');

            if ($id !== null) {
                $old = (clone $q)->where('ma_cau_hoi', $id)->lockForUpdate()->first()
                    ?? throw new NotFoundException('Không tìm thấy câu hỏi');
                self::version($old, $body);

                $ignoreParent = is_string($old->ma_cau_hoi_goc ?? null) ? $old->ma_cau_hoi_goc : null;
                if (
                    ($old->noi_dung !== $d['noi_dung'] || $old->ma_chu_de !== $d['ma_chu_de'] || $old->dinh_dang_cau !== $d['dinh_dang_cau'])
                    && $this->duplicate($d, $id, $ignoreParent)
                ) {
                    throw new AppError('Nội dung câu hỏi đã tồn tại.', 409, 'DUPLICATE_QUESTION');
                }
                if ($this->isQuestionInUse($id)) {
                    throw new AppError(
                        'Câu hỏi có tham chiếu trong đề thi/bài làm; hãy dùng Lưu trữ (chuyển trạng thái) hoặc Nhân bản thành phiên bản mới để không làm đổi lịch sử cũ.',
                        409,
                        'QUESTION_IN_USE'
                    );
                }

                (clone $q)->where('ma_cau_hoi', $id)->update($d + ['phien_ban' => $old->phien_ban + 1, 'updated_at' => now()]);
            } else {
                if ($this->duplicate($d)) {
                    throw new AppError('Nội dung câu hỏi đã tồn tại.', 409, 'DUPLICATE_QUESTION');
                }
                $id = 'Q-' . Str::uuid();
                $q->insert(['ma_cau_hoi' => $id, 'created_by' => $actor] + $d);
            }

            $this->audit($actor, 'CMS_QUESTION_SAVE', $id, ['state' => $d['trang_thai']]);
            return $this->questions($id);
        });
    }

    public function updateQuestionStatus(string $actor, string $id, array $body): array
    {
        $d = self::validate($body, ['status' => 'required|in:draft,published,archived']);
        $targetStatus = (string) $d['status'];

        return $this->db()->transaction(function () use ($actor, $id, $body, $targetStatus) {
            UnitOfWork::acquireAdvisoryLock($this->db()->getPdo(), 20261218, UnitOfWork::hashStringToInt($id));
            $q = $this->db()->table('cau_hoi');
            $old = (clone $q)->where('ma_cau_hoi', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy câu hỏi');
            self::version($old, $body);

            $inUse = $this->isQuestionInUse($id);
            if ($inUse && $targetStatus === 'draft') {
                throw new AppError(
                    'Câu hỏi đã được sử dụng trong đề thi/bài làm; chỉ cho phép chuyển qua lại giữa Xuất bản và Lưu trữ (không thể hạ về Bản nháp).',
                    409,
                    'QUESTION_IN_USE'
                );
            }

            if ($targetStatus === 'published') {
                $this->validateRowReadyForPublish($old);
                if (!empty($old->ma_ngan_hang)) {
                    $this->checkDomain([
                        'ma_ngan_hang' => (string) $old->ma_ngan_hang,
                        'ma_chu_de' => (string) $old->ma_chu_de,
                        'trang_thai' => 'published',
                        'muc_truy_cap' => (string) $old->muc_truy_cap,
                    ], true, enforceTierFloor: false);
                } else {
                    if (!$this->db()->table('chu_de')->where('ma_chu_de', $old->ma_chu_de)->sharedLock()->first()) {
                        throw new BadRequestException('Chủ đề câu hỏi không tồn tại.');
                    }
                }
            }

            (clone $q)->where('ma_cau_hoi', $id)->update([
                'trang_thai' => $targetStatus,
                'da_duyet' => $targetStatus === 'published',
                'phien_ban' => $old->phien_ban + 1,
                'updated_at' => now(),
            ]);

            $this->audit($actor, 'CMS_QUESTION_STATUS', $id, [
                'from' => $old->trang_thai,
                'to' => $targetStatus,
            ]);
            return $this->questions($id);
        });
    }

    public function validateRowReadyForPublish(object $row): void
    {
        $content = trim((string) ($row->noi_dung ?? ''));
        $explanation = trim((string) ($row->loi_giai ?? ''));
        $payload = DatabaseConnection::decodeJson($row->du_lieu_cau_hoi ?? '{}', []);
        $answer = DatabaseConnection::decodeJson($row->dap_an_dung ?? '{}', []);
        if (!is_array($payload)) {
            $payload = [];
        }
        if (!is_array($answer)) {
            $answer = [];
        }

        if ($content === '') {
            throw new BadRequestException('Nội dung đề bài trống; không thể xuất bản.');
        }
        if ($explanation === '') {
            throw new BadRequestException('Thiếu lời giải chi tiết; không thể xuất bản câu hỏi.');
        }
        if ($answer === []) {
            throw new BadRequestException('Thiếu đáp án đúng; không thể xuất bản câu hỏi.');
        }

        $fmt = (string) $row->dinh_dang_cau;
        if ($fmt === 'nhieu_lua_chon') {
            $opts = is_array($payload['phuong_an'] ?? null) ? array_map('trim', $payload['phuong_an']) : [];
            $normOpts = array_map([self::class, 'normalizeComparisonText'], $opts);
            $idx = $answer['index'] ?? $answer['correctOptionIndex'] ?? null;
            if (count($opts) !== 4 || in_array('', $opts, true) || count(array_unique($normOpts)) !== 4) {
                throw new BadRequestException('Câu Phần I phải có đủ 4 phương án không trống và không trùng nhau trước khi xuất bản.');
            }
            if (!is_numeric($idx) || (int) $idx < 0 || (int) $idx > 3) {
                throw new BadRequestException('Đáp án đúng Phần I không hợp lệ.');
            }
        } elseif ($fmt === 'dung_sai') {
            $stmts = is_array($payload['menh_de'] ?? null) ? $payload['menh_de'] : [];
            $texts = array_map(static fn ($m) => trim((string) (is_array($m) ? ($m['text'] ?? '') : '')), $stmts);
            $normTexts = array_map([self::class, 'normalizeComparisonText'], $texts);
            $ansMap = is_array($answer['menh_de'] ?? null) ? $answer['menh_de'] : [];
            $validKeys = count(array_filter(['a', 'b', 'c', 'd'], static fn ($k) => is_bool($ansMap[$k] ?? null))) === 4;
            if (count($texts) !== 4 || in_array('', $texts, true) || count(array_unique($normTexts)) !== 4 || !$validKeys) {
                throw new BadRequestException('Câu Phần II phải có đủ 4 mệnh đề hợp lệ và 4 đáp án Đúng/Sai trước khi xuất bản.');
            }
        } elseif ($fmt === 'tra_loi_ngan') {
            $val = trim((string) ($answer['gia_tri'] ?? $answer['shortAnswerKey'] ?? $answer['dap_an'] ?? ''));
            if ($val === '') {
                throw new BadRequestException('Câu Phần III thiếu đáp án trả lời ngắn.');
            }
        }
    }

    public function cloneQuestion(string $actor, string $id, array $body = []): array
    {
        $d = self::validate($body, [
            'archiveOriginal' => 'sometimes|boolean',
            'expectedVersion' => 'sometimes|integer',
        ]);
        $archiveOriginal = (bool) ($d['archiveOriginal'] ?? false);

        return $this->db()->transaction(function () use ($actor, $id, $body, $archiveOriginal) {
            UnitOfWork::acquireAdvisoryLock($this->db()->getPdo(), 20261218, UnitOfWork::hashStringToInt($id));
            $q = $this->db()->table('cau_hoi');
            $orig = (clone $q)->where('ma_cau_hoi', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy câu hỏi gốc để nhân bản');

            if ($archiveOriginal) {
                self::version($orig, $body);
                (clone $q)->where('ma_cau_hoi', $id)->update([
                    'trang_thai' => 'archived',
                    'da_duyet' => false,
                    'phien_ban' => $orig->phien_ban + 1,
                    'updated_at' => now(),
                ]);
            }

            // Lift cloned question tier to bank's current tier if bank is higher so the draft can be edited/saved smoothly.
            $targetTier = (string) $orig->muc_truy_cap;
            if (!empty($orig->ma_ngan_hang)) {
                $bank = $this->db()->table('ngan_hang_cau_hoi')->where('ma_ngan_hang', $orig->ma_ngan_hang)->sharedLock()->first();
                if ($bank) {
                    $targetTier = self::effectiveTier((string) $bank->muc_truy_cap, $targetTier);
                }
            }

            $newId = 'Q-' . Str::uuid();
            $this->db()->table('cau_hoi')->insert([
                'ma_cau_hoi' => $newId,
                'ma_ngan_hang' => $orig->ma_ngan_hang,
                'ma_chu_de' => $orig->ma_chu_de,
                'noi_dung' => $orig->noi_dung,
                'dinh_dang_cau' => $orig->dinh_dang_cau,
                'muc_do' => $orig->muc_do,
                'du_lieu_cau_hoi' => $orig->du_lieu_cau_hoi,
                'dap_an_dung' => $orig->dap_an_dung,
                'loi_giai' => $orig->loi_giai,
                'da_duyet' => false,
                'phien_ban' => 1,
                'ma_cau_hoi_goc' => $id,
                'sai_so_cho_phep' => $orig->sai_so_cho_phep,
                'the' => $orig->the,
                'muc_truy_cap' => $targetTier,
                'trang_thai' => 'draft',
                'content_hash' => self::contentHash((string) $orig->noi_dung),
                'created_by' => $actor,
            ]);

            $this->audit($actor, 'CMS_QUESTION_CLONE', $newId, [
                'sourceId' => $id,
                'archiveOriginal' => $archiveOriginal,
            ]);

            $res = $this->questions($newId);
            $res['originalArchived'] = $archiveOriginal;
            return $res;
        });
    }

    public function import(string $actor, array $body, bool $apply): array
    {
        $data = self::validate($body, [
            'rows' => 'required|array|list|min:1|max:100',
            'rows.*' => 'required|array',
            'allowPartial' => 'sometimes|boolean',
        ]);
        $allowPartial = (bool) ($data['allowPartial'] ?? false);

        return $this->db()->transaction(function () use ($actor, $data, $apply, $allowPartial) {
            // Thu thập trước danh sách chủ đề & ngân hàng để khóa phân mảnh tăng dần (chống deadlock) và tránh N+1 query trong vòng lặp
            $candidateBankIds = [];
            $candidateTopicIds = [];
            foreach ($data['rows'] as $rowInput) {
                if (is_array($rowInput)) {
                    $bId = trim((string) ($rowInput['bankId'] ?? ''));
                    $tId = trim((string) ($rowInput['topicId'] ?? ''));
                    if ($bId !== '') {
                        $candidateBankIds[] = $bId;
                    }
                    if ($tId !== '') {
                        $candidateTopicIds[] = $tId;
                    }
                }
            }
            $candidateBankIds = array_values(array_unique($candidateBankIds));
            $candidateTopicIds = array_values(array_unique($candidateTopicIds));

            if ($apply && $candidateTopicIds !== []) {
                $this->acquireTopicLocks($candidateTopicIds);
            }

            $bankQuery = $this->db()->table('ngan_hang_cau_hoi')->whereIn('ma_ngan_hang', $candidateBankIds ?: ['__none__']);
            $topicQuery = $this->db()->table('chu_de')->whereIn('ma_chu_de', $candidateTopicIds ?: ['__none__']);
            $preloadedBanks = ($apply ? $bankQuery->orderBy('ma_ngan_hang')->sharedLock() : $bankQuery)
                ->get()
                ->keyBy('ma_ngan_hang')
                ->all();
            $preloadedTopics = ($apply ? $topicQuery->orderBy('ma_chu_de')->sharedLock() : $topicQuery)
                ->get()
                ->keyBy('ma_chu_de')
                ->all();

            $seen = [];
            $items = [];
            $pendingInserts = [];
            $invalidCount = 0;
            $duplicateCount = 0;
            $warningCount = 0;

            foreach ($data['rows'] as $i => $input) {
                $row = $i + 1;
                $warning = null;
                if (($input['status'] ?? null) === 'published') {
                    $warning = 'Trạng thái "published" trong file nhập được tự động chuyển về "draft" để biên tập viên rà soát trước khi xuất bản.';
                    $warningCount++;
                }

                try {
                    $input['status'] = 'draft';
                    $d = $this->questionData($input);
                    $this->checkDomain($d, $apply, true, $preloadedBanks, $preloadedTopics);

                    $key = self::json([
                        $d['ma_chu_de'],
                        $d['dinh_dang_cau'],
                        self::normalizeComparisonText($d['noi_dung']),
                    ]);
                    $existing = $this->duplicate($d);
                    if ($existing || isset($seen[$key])) {
                        $duplicateCount++;
                        $entry = [
                            'row' => $row,
                            'state' => 'duplicate',
                            'id' => $existing->ma_cau_hoi ?? $seen[$key],
                        ];
                        if ($warning !== null) {
                            $entry['warning'] = $warning;
                        }
                        $items[] = $entry;
                        continue;
                    }

                    $id = $apply ? 'Q-' . Str::uuid() : null;
                    $seen[$key] = $id ?? 'row:' . $row;
                    $idx = count($items);
                    $entry = [
                        'row' => $row,
                        'state' => 'ready',
                        'id' => $id,
                    ];
                    if ($warning !== null) {
                        $entry['warning'] = $warning;
                    }
                    $items[] = $entry;
                    $pendingInserts[] = ['idx' => $idx, 'id' => $id, 'data' => $d];
                } catch (BadRequestException $e) {
                    $invalidCount++;
                    $entry = [
                        'row' => $row,
                        'state' => 'invalid',
                        'error' => $e->getMessage(),
                    ];
                    if ($e->details !== null) {
                        $entry['errors'] = $e->details;
                    }
                    $items[] = $entry;
                }
            }

            $rolledBack = false;
            $importedCount = 0;

            if ($apply) {
                if (!$allowPartial && $invalidCount > 0) {
                    $rolledBack = true;
                    // Clear provisional IDs since nothing was persisted in Atomic rollback mode.
                    foreach ($pendingInserts as $p) {
                        $items[$p['idx']]['id'] = null;
                    }
                } else {
                    foreach ($pendingInserts as $p) {
                        $this->db()->table('cau_hoi')->insert(
                            ['ma_cau_hoi' => $p['id'], 'created_by' => $actor] + $p['data']
                        );
                        $items[$p['idx']]['state'] = 'imported';
                        $importedCount++;
                    }
                    $this->audit($actor, 'CMS_QUESTION_IMPORT', 'cau_hoi', [
                        'rows' => count($items),
                        'imported' => $importedCount,
                        'duplicate' => $duplicateCount,
                        'invalid' => $invalidCount,
                        'allowPartial' => $allowPartial,
                    ]);
                }
            }

            $response = [
                'items' => $items,
                'atomic' => !$allowPartial,
                'rolledBack' => $rolledBack,
                'importedCount' => $importedCount,
                'invalidCount' => $invalidCount,
                'duplicateCount' => $duplicateCount,
                'warningCount' => $warningCount,
            ];
            if ($rolledBack) {
                $response['message'] = "Phát hiện {$invalidCount} dòng lỗi — đã hủy toàn bộ lô nhập (Atomic All-or-Nothing). Chưa có câu hỏi nào được lưu vào cơ sở dữ liệu.";
            }
            return $response;
        });
    }
}
