<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Str;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\{AppError, BadRequestException, NotFoundException};

final class ExamMatrixService
{
    private const PART = [
        'nhieu_lua_chon' => 'phan_I',
        'dung_sai' => 'phan_II',
        'tra_loi_ngan' => 'phan_III',
    ];

    private const PART_ORDER = [
        'phan_I' => 1,
        'phan_II' => 2,
        'phan_III' => 3,
    ];

    public function __construct(private readonly QuestionBankService $shared) {}

    public function read(?string $id, array $query = []): array
    {
        $db = $this->shared->db();
        if ($id === null) {
            $criteriaAgg = $db->table('tieu_chi_ma_tran')
                ->selectRaw('ma_khuon, COALESCE(SUM(so_cau), 0)::int AS tong_so_cau, COUNT(*)::int AS so_tieu_chi')
                ->groupBy('ma_khuon');
            $examAgg = $db->table('de_thi')
                ->whereNotNull('ma_khuon')
                ->selectRaw('ma_khuon, COUNT(*)::int AS so_de_da_sinh')
                ->groupBy('ma_khuon');

            $q = $db->table('khuon_mau_de as m')
                ->leftJoin('mon_hoc as mh', 'mh.ma_mon', '=', 'm.ma_mon')
                ->leftJoinSub($criteriaAgg, 'ca', 'ca.ma_khuon', '=', 'm.ma_khuon')
                ->leftJoinSub($examAgg, 'ea', 'ea.ma_khuon', '=', 'm.ma_khuon')
                ->selectRaw(
                    'm.*, mh.ten_mon,
                     COALESCE(ca.tong_so_cau, 0)::int AS tong_so_cau,
                     COALESCE(ca.so_tieu_chi, 0)::int AS so_tieu_chi,
                     COALESCE(ea.so_de_da_sinh, 0)::int AS so_de_da_sinh'
                );

            $subjectId = trim((string) ($query['subjectId'] ?? ''));
            if ($subjectId !== '') {
                $q->where('m.ma_mon', $subjectId);
            }
            $status = trim((string) ($query['status'] ?? ''));
            if (in_array($status, ['active', 'archived'], true)) {
                $q->where('m.trang_thai', $status);
            }
            $examType = trim((string) ($query['examType'] ?? ''));
            if (in_array($examType, ['luyen_de', 'thi_thu', 'chuyen_de', 'kiem_tra_dau_vao'], true)) {
                $q->where('m.loai_de', $examType);
            }
            $search = trim((string) ($query['q'] ?? ''));
            if ($search !== '') {
                $escaped = addcslashes(mb_substr($search, 0, 120), '\\%_');
                $like = '%' . $escaped . '%';
                $q->where(static function ($sub) use ($like): void {
                    $sub->where('m.ten_khuon', 'ilike', $like)
                        ->orWhere('m.ma_khuon', 'ilike', $like);
                });
            }

            $page = max(1, (int) ($query['page'] ?? 1));
            $limit = max(1, min(100, (int) ($query['limit'] ?? 100)));
            $offset = ($page - 1) * $limit;
            $total = (clone $q)->count('m.ma_khuon');
            $items = $q->orderByDesc('m.created_at')->orderBy('m.ma_khuon')->offset($offset)->limit($limit)->get();

            return [
                'items' => $items,
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'hasMore' => ($offset + $items->count()) < $total,
            ];
        }

        $item = $db->table('khuon_mau_de as m')
            ->leftJoin('mon_hoc as mh', 'mh.ma_mon', '=', 'm.ma_mon')
            ->select(
                'm.*',
                'mh.ten_mon',
                $db->raw('(SELECT COALESCE(SUM(tc.so_cau), 0)::int FROM tieu_chi_ma_tran tc WHERE tc.ma_khuon = m.ma_khuon) AS tong_so_cau'),
                $db->raw('(SELECT COUNT(*)::int FROM de_thi dt WHERE dt.ma_khuon = m.ma_khuon) AS so_de_da_sinh')
            )
            ->where('m.ma_khuon', $id)
            ->first() ?? throw new NotFoundException('Không tìm thấy ma trận');

        $criteria = $db->table('tieu_chi_ma_tran')
            ->where('ma_khuon', $id)
            ->orderByRaw("CASE phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END")
            ->orderBy('id')
            ->get();

        return ['item' => $item, 'criteria' => $criteria];
    }

    private static function money(int $cents): string
    {
        return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100);
    }

    private static function toCents(mixed $decimal): int
    {
        return (int) round((float) $decimal * 100);
    }

    public function save(string $actor, ?string $id, array $body): array
    {
        $d = QuestionBankService::validate($body, [
            'title' => 'required|string|max:250',
            'subjectId' => 'required|string|max:120',
            'duration' => 'required|integer|min:1|max:600',
            'examType' => 'required|in:luyen_de,thi_thu,chuyen_de,kiem_tra_dau_vao',
            'passCents' => 'required|integer|min:0|max:9999',
            'status' => 'required|in:active,archived',
            'criteria' => 'required|array|list|min:1|max:40',
            'criteria.*' => 'array:topicId,format,level,count,pointCents',
            'criteria.*.topicId' => 'nullable|string|max:120',
            'criteria.*.format' => 'required|in:' . QuestionBankService::FORMATS,
            'criteria.*.level' => 'required|in:' . QuestionBankService::LEVELS,
            'criteria.*.count' => 'required|integer|min:1|max:100',
            'criteria.*.pointCents' => 'required|integer|min:1|max:9999',
        ]);

        $total = 0;
        $count = 0;
        $keys = [];
        foreach ($d['criteria'] as $c) {
            $k = QuestionBankService::json([$c['topicId'] ?? null, $c['format'], $c['level']]);
            if (isset($keys[$k])) {
                throw new BadRequestException('Tiêu chí ma trận bị trùng lặp (cùng chủ đề, dạng câu và mức độ).');
            }
            $keys[$k] = true;
            $total += (int) $c['count'] * (int) $c['pointCents'];
            $count += (int) $c['count'];
        }

        if ($d['examType'] === 'thi_thu' && $total !== 1000) {
            throw new BadRequestException(
                'Ma trận đề Thi thử (chuẩn QĐ 764) phải có tổng điểm đúng bằng 10.00 điểm (hiện tại: ' . self::money($total) . ' điểm).'
            );
        }
        if ($total < 1 || $total > 9999 || $count > 200 || (int) $d['passCents'] > $total) {
            throw new BadRequestException('Sai tổng điểm, ngưỡng đạt vượt tổng điểm hoặc tổng số câu vượt giới hạn (200 câu).');
        }

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $body, $d, $total) {
            $q = $db->table('khuon_mau_de');
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261219, UnitOfWork::hashStringToInt((string) ($id ?? $d['subjectId'])));
            $old = $id === null
                ? null
                : ((clone $q)->where('ma_khuon', $id)->lockForUpdate()->first() ?? throw new NotFoundException('Không tìm thấy ma trận'));
            if ($old) {
                QuestionBankService::version($old, $body);
            }
            if (!$db->table('mon_hoc')->where('ma_mon', $d['subjectId'])->sharedLock()->first()) {
                throw new BadRequestException('Môn học không tồn tại.');
            }
            foreach ($d['criteria'] as $c) {
                if (!empty($c['topicId']) && !$db->table('chu_de')->where('ma_chu_de', $c['topicId'])->where('ma_mon', $d['subjectId'])->sharedLock()->first()) {
                    throw new BadRequestException('Chủ đề không thuộc môn học đã chọn.');
                }
            }
            $id ??= 'MATRIX-' . Str::uuid();
            $values = [
                'ten_khuon' => trim($d['title']),
                'ma_mon' => $d['subjectId'],
                'loai_de' => $d['examType'],
                'thoi_luong_phut' => (int) $d['duration'],
                'thang_diem' => self::money($total),
                'nguong_dat' => self::money((int) $d['passCents']),
                'khong_lap_cau' => true,
                'trang_thai' => $d['status'],
                'phien_ban' => $old ? ((int) $old->phien_ban + 1) : 1,
            ];
            $old ? (clone $q)->where('ma_khuon', $id)->update($values) : $q->insert(['ma_khuon' => $id] + $values);

            $db->table('tieu_chi_ma_tran')->where('ma_khuon', $id)->delete();
            foreach ($d['criteria'] as $c) {
                $db->table('tieu_chi_ma_tran')->insert([
                    'ma_khuon' => $id,
                    'ma_mon' => $d['subjectId'],
                    'ma_chu_de' => !empty($c['topicId']) ? $c['topicId'] : null,
                    'dinh_dang_cau' => $c['format'],
                    'muc_do' => $c['level'],
                    'so_cau' => (int) $c['count'],
                    'diem_moi_cau' => self::money((int) $c['pointCents']),
                    'phan_thi' => self::PART[$c['format']],
                ]);
            }
            $this->shared->audit($actor, 'CMS_MATRIX_SAVE', $id);
            return $this->read($id);
        });
    }

    public function updateStatus(string $actor, string $id, array $body): array
    {
        $d = QuestionBankService::validate($body, [
            'status' => 'required|in:active,archived',
            'expectedVersion' => 'required|integer|min:1',
        ]);

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $body, $d) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261219, UnitOfWork::hashStringToInt($id));
            $old = $db->table('khuon_mau_de')->where('ma_khuon', $id)->lockForUpdate()->first()
                ?? throw new NotFoundException('Không tìm thấy ma trận');
            QuestionBankService::version($old, $body);

            $db->table('khuon_mau_de')->where('ma_khuon', $id)->update([
                'trang_thai' => $d['status'],
                'phien_ban' => (int) $old->phien_ban + 1,
            ]);
            $this->shared->audit($actor, 'CMS_MATRIX_STATUS', $id, [
                'from' => $old->trang_thai,
                'to' => $d['status'],
            ]);
            return $this->read($id);
        });
    }

    public function generate(string $actor, string $id, array $body): array
    {
        $input = QuestionBankService::validate($body, [
            'title' => 'required|string|max:250',
            'requestId' => 'required|uuid',
            'tier' => 'sometimes|in:public,free,vip',
        ]);
        $examTier = (string) ($input['tier'] ?? 'free');
        $allowedTiers = match ($examTier) {
            'public' => ['public'],
            'vip' => ['public', 'free', 'vip'],
            default => ['public', 'free'],
        };

        $db = $this->shared->db();
        return $db->transaction(function () use ($db, $actor, $id, $body, $input, $examTier, $allowedTiers) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261220, UnitOfWork::hashStringToInt(strtolower($input['requestId'])));
            UnitOfWork::acquireAdvisoryLock($db->getPdo(), 20261219, UnitOfWork::hashStringToInt($id));
            $exam = 'STRICT-' . strtolower($input['requestId']);
            $requestHash = hash('sha256', QuestionBankService::json([
                $id,
                $body['expectedVersion'] ?? null,
                $input['title'],
                $actor,
                $examTier,
            ]));
            $prior = $db->table('de_thi')->where('ma_de', $exam)->first();
            if ($prior) {
                $rules = json_decode((string) $prior->quy_tac_cham_diem, true);
                if (($rules['matrixSnapshot']['request'] ?? null) !== $requestHash) {
                    throw new AppError('Mã yêu cầu sinh đề (requestId) đã được sử dụng cho tham số khác.', 409, 'IDEMPOTENCY_CONFLICT');
                }
                return [
                    'examId' => $exam,
                    'questionCount' => count($rules['matrixSnapshot']['assignments'] ?? []),
                    'replayed' => true,
                ];
            }

            $m = $db->table('khuon_mau_de')->where('ma_khuon', $id)->sharedLock()->first()
                ?? throw new NotFoundException('Không tìm thấy ma trận');
            QuestionBankService::version($m, $body);
            if ($m->trang_thai !== 'active' || !$m->ma_mon || !$m->loai_de || !$m->thoi_luong_phut || !$m->khong_lap_cau) {
                throw new BadRequestException('Ma trận đang lưu trữ hoặc thiếu cấu hình cơ bản; không thể sinh đề.');
            }

            $db->table('ngan_hang_cau_hoi')->where('ma_mon', $m->ma_mon)->orderBy('ma_ngan_hang')->sharedLock()->get(['ma_ngan_hang']);
            // Chọn câu theo tiêu chí cụ thể chủ đề trước để tránh tiêu chí toàn môn lấy mất câu thuộc chủ đề hẹp
            $criteria = $db->table('tieu_chi_ma_tran')
                ->where('ma_khuon', $id)
                ->orderByRaw('ma_chu_de IS NULL')
                ->orderByRaw("CASE phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END")
                ->orderBy('id')
                ->get();

            $picked = [];
            $short = [];
            $used = [];
            $total = 0;
            $count = 0;

            foreach ($criteria as $c) {
                $unitCents = self::toCents($c->diem_moi_cau);
                if (
                    $c->ma_mon !== $m->ma_mon
                    || (self::PART[$c->dinh_dang_cau] ?? null) !== $c->phan_thi
                    || (int) $c->so_cau < 1
                    || (int) $c->so_cau > 100
                    || $unitCents <= 0
                ) {
                    throw new BadRequestException('Tiêu chí ma trận cũ không hợp lệ; vui lòng mở và lưu lại ma trận trước khi sinh đề.');
                }
                $count += (int) $c->so_cau;
                $total += $unitCents * (int) $c->so_cau;

                $q = $db->table('cau_hoi as q')
                    ->join('chu_de as t', 't.ma_chu_de', '=', 'q.ma_chu_de')
                    ->leftJoin('ngan_hang_cau_hoi as b', 'b.ma_ngan_hang', '=', 'q.ma_ngan_hang')
                    ->where('q.trang_thai', 'published')
                    ->where('q.da_duyet', true)
                    ->where('t.ma_mon', $m->ma_mon)
                    ->where('t.trang_thai', 'published')
                    ->whereIn('q.muc_truy_cap', $allowedTiers)
                    ->where(static fn ($p) => $p->whereNull('b.ma_ngan_hang')->orWhere(
                        static fn ($x) => $x->where('b.trang_thai', 'active')->whereIn('b.muc_truy_cap', $allowedTiers)
                    ))
                    ->where('q.dinh_dang_cau', $c->dinh_dang_cau)
                    ->where('q.muc_do', $c->muc_do)
                    ->whereNotIn('q.ma_cau_hoi', $used);

                if ($c->ma_chu_de !== null) {
                    $q->where('q.ma_chu_de', $c->ma_chu_de);
                }

                $items = $q->orderByRaw('RANDOM()')
                    ->limit((int) $c->so_cau)
                    ->lock('FOR SHARE OF q,t')
                    ->get(['q.ma_cau_hoi', 'q.phien_ban']);

                if ($items->count() < (int) $c->so_cau) {
                    $short[] = [
                        'criterionId' => $c->id,
                        'topicId' => $c->ma_chu_de,
                        'format' => $c->dinh_dang_cau,
                        'level' => $c->muc_do,
                        'required' => (int) $c->so_cau,
                        'available' => $items->count(),
                    ];
                }
                foreach ($items as $row) {
                    $used[] = $row->ma_cau_hoi;
                    $picked[] = [
                        'ma_cau_hoi' => $row->ma_cau_hoi,
                        'phien_ban_cau_hoi' => $row->phien_ban,
                        'phan_thi' => $c->phan_thi,
                        'diem_toi_da' => self::money($unitCents),
                        'criterionId' => $c->id,
                        '_pickIdx' => count($picked),
                    ];
                }
            }

            if ($short !== []) {
                throw new AppError(
                    'Kho câu hỏi chưa đủ số lượng theo các tiêu chí ma trận; chưa tạo đề.',
                    409,
                    'MATRIX_SHORTAGE',
                    ['criteria' => $short]
                );
            }

            $matrixScaleCents = self::toCents($m->thang_diem);
            if ($m->loai_de === 'thi_thu' && $total !== 1000) {
                throw new BadRequestException(
                    'Ma trận đề Thi thử phải có tổng điểm đúng bằng 10.00 điểm (hiện tại: ' . self::money($total) . ' điểm).'
                );
            }
            if ($count < 1 || $count > 200 || $total !== $matrixScaleCents) {
                throw new BadRequestException('Thang điểm của ma trận không khớp tổng điểm các tiêu chí.');
            }

            // Sắp xếp thứ tự câu trong đề theo đúng chuẩn Phần I -> Phần II -> Phần III
            usort($picked, static function (array $a, array $b): int {
                $pa = self::PART_ORDER[$a['phan_thi']] ?? 9;
                $pb = self::PART_ORDER[$b['phan_thi']] ?? 9;
                if ($pa !== $pb) {
                    return $pa <=> $pb;
                }
                return $a['_pickIdx'] <=> $b['_pickIdx'];
            });

            $assignments = array_map(static function (array $p): array {
                unset($p['_pickIdx']);
                return $p;
            }, $picked);

            $snapshot = [
                'matrixId' => $id,
                'version' => (int) $m->phien_ban,
                'tier' => $examTier,
                'criteria' => $criteria->all(),
                'assignments' => $assignments,
                'request' => $requestHash,
            ];

            $db->table('de_thi')->insert([
                'ma_de' => $exam,
                'ma_mon' => $m->ma_mon,
                'tieu_de' => trim($input['title']),
                'ten_de' => trim($input['title']),
                'loai_de' => $m->loai_de,
                'thoi_gian_phut' => (int) $m->thoi_luong_phut,
                'trang_thai' => 'draft',
                'muc_truy_cap' => $examTier,
                'ma_khuon' => $id,
                'thang_diem' => self::money($total),
                'nguong_dat' => self::money(self::toCents($m->nguong_dat)),
                'quy_tac_cham_diem' => QuestionBankService::json(['matrixSnapshot' => $snapshot]),
                'created_by' => $actor,
            ]);

            foreach ($assignments as $i => $p) {
                unset($p['criterionId']);
                $db->table('cau_hoi_trong_de')->insert($p + ['ma_de' => $exam, 'thu_tu' => $i + 1]);
            }

            $this->shared->audit($actor, 'CMS_STRICT_MATRIX_GENERATE', $exam, [
                'matrixId' => $id,
                'version' => $m->phien_ban,
                'tier' => $examTier,
            ]);

            return [
                'examId' => $exam,
                'questionCount' => $count,
                'replayed' => false,
            ];
        });
    }
}
