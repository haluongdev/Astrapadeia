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
        if (in_array($status, ['draft', 'published', 'archived'], true)) {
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
        $d = QuestionBankService::validate($body, [
            'title' => 'sometimes|string|max:250',
            'duration' => 'sometimes|integer|min:1|max:600',
            'examType' => 'sometimes|in:luyen_de,thi_thu,chuyen_de,kiem_tra_dau_vao',
            'tier' => 'sometimes|in:public,free,vip',
            'passCents' => 'sometimes|integer|min:0|max:9999',
            'expectedVersion' => 'required|integer|min:1',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $body, $d) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($id));
            $old = $db->table('de_thi')->where('ma_de', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($old, $body);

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
                'phien_ban' => (int) $old->phien_ban + 1,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_UPDATE', $id, [
                'tierFrom' => $old->muc_truy_cap,
                'tierTo' => $newTier,
                'duration' => $newDuration,
            ]);

            return $this->detail($id);
        });
    }

    public function updateStatus(string $actor, string $id, array $body): array
    {
        $d = QuestionBankService::validate($body, [
            'status' => 'required|in:draft,published,archived',
            'expectedVersion' => 'required|integer|min:1',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $body, $d) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261222, UnitOfWork::hashStringToInt($id));
            $old = $db->table('de_thi')->where('ma_de', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy đề thi.');
            QuestionBankService::version($old, $body);

            $targetStatus = (string) $d['status'];
            $attemptCount = (int) $db->table('bai_lam')->where('ma_de', $id)->count();

            if ($targetStatus === 'draft' && $attemptCount > 0) {
                throw new AppError(
                    'Đề thi đã có học sinh làm bài (' . $attemptCount . ' lượt), không thể hạ về Bản nháp. Vui lòng chuyển sang Lưu trữ để bảo toàn lịch sử bài thi.',
                    409,
                    'EXAM_IN_USE',
                    ['attemptCount' => $attemptCount]
                );
            }

            if ($targetStatus === 'published') {
                $rows = $this->loadExamQuestionRows($id, true);
                $issues = $this->collectIntegrityIssues($rows, (string) $old->muc_truy_cap, true);
                if ($issues !== []) {
                    throw new BadRequestException(
                        'Không thể xuất bản đề thi: ' . implode(' ', $issues),
                        'EXAM_PUBLISH_BLOCKED',
                        ['issues' => $issues]
                    );
                }
            }

            $db->table('de_thi')->where('ma_de', $id)->update([
                'trang_thai' => $targetStatus,
                'phien_ban' => (int) $old->phien_ban + 1,
                'updated_at' => $db->raw('NOW()'),
            ]);

            $this->shared->audit($actor, 'CMS_EXAM_STATUS', $id, [
                'from' => $old->trang_thai,
                'to' => $targetStatus,
                'attemptCount' => $attemptCount,
            ]);

            return $this->detail($id);
        });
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
