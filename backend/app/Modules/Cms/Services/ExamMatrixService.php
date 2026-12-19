<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Str;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\{AppError, BadRequestException, NotFoundException};

final class ExamMatrixService
{
    private const PART=['nhieu_lua_chon'=>'phan_I','dung_sai'=>'phan_II','tra_loi_ngan'=>'phan_III'];
    public function __construct(private readonly QuestionBankService $shared) {}
    public function read(?string $id): array
    {
        $db=$this->shared->db(); $q=$db->table('khuon_mau_de');
        if ($id===null) return ['items'=>$q->orderBy('ma_khuon')->limit(100)->get()];
        $item=$q->where('ma_khuon',$id)->first() ?? throw new NotFoundException('Không tìm thấy ma trận');
        return ['item'=>$item,'criteria'=>$db->table('tieu_chi_ma_tran')->where('ma_khuon',$id)->orderBy('id')->get()];
    }
    private static function money(int $cents): string { return sprintf('%d.%02d',intdiv($cents,100),$cents%100); }
    public function save(string $actor, ?string $id, array $body): array
    {
        $d=QuestionBankService::validate($body,['title'=>'required|string|max:250','subjectId'=>'required|string|max:120',
            'duration'=>'required|integer|min:1|max:600','examType'=>'required|in:luyen_de,thi_thu,chuyen_de,kiem_tra_dau_vao',
            'passCents'=>'required|integer|min:0|max:9999','status'=>'required|in:active,archived',
            'criteria'=>'required|array|list|min:1|max:40','criteria.*'=>'array:topicId,format,level,count,pointCents',
            'criteria.*.topicId'=>'nullable|string|max:120','criteria.*.format'=>'required|in:'.QuestionBankService::FORMATS,
            'criteria.*.level'=>'required|in:'.QuestionBankService::LEVELS,'criteria.*.count'=>'required|integer|min:1|max:100',
            'criteria.*.pointCents'=>'required|integer|min:1|max:9999']);
        $total=0; $count=0; $keys=[];
        foreach ($d['criteria'] as $c) {
            $k=QuestionBankService::json([$c['topicId'] ?? null,$c['format'],$c['level']]);
            if (isset($keys[$k])) throw new BadRequestException('Tiêu chí trùng nhau');
            $keys[$k]=true; $total+=$c['count']*$c['pointCents']; $count+=$c['count'];
        }
        if ($total>9999 || $count>200 || $d['passCents']>$total) throw new BadRequestException('Sai tổng điểm, ngưỡng đạt hoặc tổng số câu');
        $db=$this->shared->db();
        return $db->transaction(function () use ($db,$actor,$id,$body,$d,$total) {
            $q=$db->table('khuon_mau_de');
            UnitOfWork::acquireAdvisoryLock($db->getPdo(),20261216,1);
            $old=$id===null ? null : ((clone $q)->where('ma_khuon',$id)->lockForUpdate()->first() ?? throw new NotFoundException('Không tìm thấy ma trận'));
            if ($old) QuestionBankService::version($old,$body);
            if (!$db->table('mon_hoc')->where('ma_mon',$d['subjectId'])->sharedLock()->first()) throw new BadRequestException('Môn không tồn tại');
            foreach ($d['criteria'] as $c) {
                if (!empty($c['topicId']) && !$db->table('chu_de')->where('ma_chu_de',$c['topicId'])->where('ma_mon',$d['subjectId'])->sharedLock()->first()) throw new BadRequestException('Chủ đề không thuộc môn');
            }
            $id ??= 'MATRIX-' . Str::uuid();
            $values=['ten_khuon'=>trim($d['title']),'ma_mon'=>$d['subjectId'],'loai_de'=>$d['examType'],'thoi_luong_phut'=>$d['duration'],
                'thang_diem'=>self::money($total),'nguong_dat'=>self::money((int)$d['passCents']),'khong_lap_cau'=>true,'trang_thai'=>$d['status'],'phien_ban'=>$old ? $old->phien_ban+1 : 1];
            $old ? (clone $q)->where('ma_khuon',$id)->update($values) : $q->insert(['ma_khuon'=>$id]+$values);
            $criteria=$db->table('tieu_chi_ma_tran');
            $criteria->where('ma_khuon',$id)->delete();
            foreach ($d['criteria'] as $c) $db->table('tieu_chi_ma_tran')->insert(['ma_khuon'=>$id,'ma_mon'=>$d['subjectId'],'ma_chu_de'=>$c['topicId'] ?? null,
                'dinh_dang_cau'=>$c['format'],'muc_do'=>$c['level'],'so_cau'=>$c['count'],'diem_moi_cau'=>self::money((int)$c['pointCents']),'phan_thi'=>self::PART[$c['format']]]);
            $this->shared->audit($actor,'CMS_MATRIX_SAVE',$id);
            return $this->read($id);
        });
    }
    public function generate(string $actor,string $id,array $body): array
    {
        $input=QuestionBankService::validate($body,['title'=>'required|string|max:250','requestId'=>'required|uuid','tier'=>'sometimes|in:public,free,vip']);
        $examTier=(string)($input['tier'] ?? 'free');
        $allowedTiers=match($examTier) {
            'public' => ['public'],
            'vip' => ['public','free','vip'],
            default => ['public','free'],
        };
        $db=$this->shared->db();
        return $db->transaction(function () use ($db,$actor,$id,$body,$input,$examTier,$allowedTiers) {
            UnitOfWork::acquireAdvisoryLock($db->getPdo(),20261216,1);
            $exam='STRICT-' . strtolower($input['requestId']);
            $requestHash=hash('sha256',QuestionBankService::json([$id,$body['expectedVersion'] ?? null,$input['title'],$actor,$examTier]));
            $prior=$db->table('de_thi')->where('ma_de',$exam)->first();
            if ($prior) {
                $rules=json_decode($prior->quy_tac_cham_diem,true);
                if (($rules['matrixSnapshot']['request'] ?? null)!==$requestHash) throw new AppError('requestId đã dùng',409,'IDEMPOTENCY_CONFLICT');
                return ['examId'=>$exam,'questionCount'=>count($rules['matrixSnapshot']['assignments']),'replayed'=>true];
            }
            $m=$db->table('khuon_mau_de')->where('ma_khuon',$id)->sharedLock()->first() ?? throw new NotFoundException('Không tìm thấy ma trận');
            QuestionBankService::version($m,$body);
            if ($m->trang_thai!=='active' || !$m->ma_mon || !$m->loai_de || !$m->thoi_luong_phut || !$m->khong_lap_cau) throw new BadRequestException('Ma trận không khả dụng');
            $db->table('ngan_hang_cau_hoi')->where('ma_mon',$m->ma_mon)->orderBy('ma_ngan_hang')->sharedLock()->get(['ma_ngan_hang']);
            $criteria=$db->table('tieu_chi_ma_tran')->where('ma_khuon',$id)->orderByRaw('ma_chu_de IS NULL')->orderBy('id')->get();
            $picked=[]; $short=[]; $used=[]; $total=0; $count=0;
            foreach ($criteria as $c) {
                if ($c->ma_mon!==$m->ma_mon || (self::PART[$c->dinh_dang_cau] ?? null)!==$c->phan_thi || $c->so_cau<1 || $c->so_cau>100 || $c->diem_moi_cau<=0) throw new BadRequestException('Tiêu chí legacy cần lưu lại theo contract strict');
                $count+=(int)$c->so_cau; $total+=(int)str_replace('.','',(string)$c->diem_moi_cau)*(int)$c->so_cau;
                $q=$db->table('cau_hoi as q')->join('chu_de as t','t.ma_chu_de','=','q.ma_chu_de')
                    ->leftJoin('ngan_hang_cau_hoi as b','b.ma_ngan_hang','=','q.ma_ngan_hang')
                    ->where('q.trang_thai','published')->where('q.da_duyet',true)->where('t.ma_mon',$m->ma_mon)
                    ->where('t.trang_thai','published')->whereIn('q.muc_truy_cap',$allowedTiers)
                    ->where(fn($p)=>$p->whereNull('b.ma_ngan_hang')->orWhere(fn($x)=>$x->where('b.trang_thai','active')->whereIn('b.muc_truy_cap',$allowedTiers)))
                    ->where('q.dinh_dang_cau',$c->dinh_dang_cau)->where('q.muc_do',$c->muc_do)->whereNotIn('q.ma_cau_hoi',$used);
                if ($c->ma_chu_de!==null) $q->where('q.ma_chu_de',$c->ma_chu_de);
                $items=$q->orderBy('q.ma_cau_hoi')->limit($c->so_cau)->lock('FOR SHARE OF q,t')->get(['q.ma_cau_hoi','q.phien_ban']);
                if ($items->count()<(int)$c->so_cau) $short[]=['criterionId'=>$c->id,'topicId'=>$c->ma_chu_de,'format'=>$c->dinh_dang_cau,'level'=>$c->muc_do,'required'=>$c->so_cau,'available'=>$items->count()];
                foreach ($items as $row) { $used[]=$row->ma_cau_hoi; $picked[]=['ma_cau_hoi'=>$row->ma_cau_hoi,'phien_ban_cau_hoi'=>$row->phien_ban,'phan_thi'=>$c->phan_thi,'diem_toi_da'=>$c->diem_moi_cau,'criterionId'=>$c->id]; }
            }
            if ($short) throw new AppError('Không đủ câu đúng tiêu chí; chưa tạo đề.',409,'MATRIX_SHORTAGE',['criteria'=>$short]);
            if ($count<1 || $count>200 || self::money($total)!==(string)$m->thang_diem) throw new BadRequestException('Thang điểm không khớp tiêu chí');
            $snapshot=['matrixId'=>$id,'version'=>(int)$m->phien_ban,'tier'=>$examTier,'criteria'=>$criteria->all(),'assignments'=>$picked,
                'request'=>$requestHash];
            $db->table('de_thi')->insert(['ma_de'=>$exam,'ma_mon'=>$m->ma_mon,'tieu_de'=>trim($input['title']),'ten_de'=>trim($input['title']),
                'loai_de'=>$m->loai_de,'thoi_gian_phut'=>$m->thoi_luong_phut,'trang_thai'=>'draft','muc_truy_cap'=>$examTier,'ma_khuon'=>$id,
                'thang_diem'=>$m->thang_diem,'nguong_dat'=>$m->nguong_dat,'quy_tac_cham_diem'=>QuestionBankService::json(['matrixSnapshot'=>$snapshot]),'created_by'=>$actor]);
            foreach ($picked as $i=>$p) { unset($p['criterionId']); $db->table('cau_hoi_trong_de')->insert($p+['ma_de'=>$exam,'thu_tu'=>$i+1]); }
            $this->shared->audit($actor,'CMS_STRICT_MATRIX_GENERATE',$exam,['matrixId'=>$id,'version'=>$m->phien_ban,'tier'=>$examTier]);
            return ['examId'=>$exam,'questionCount'=>$count,'replayed'=>false];
        });
    }
}
