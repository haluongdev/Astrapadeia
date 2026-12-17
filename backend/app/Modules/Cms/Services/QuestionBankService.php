<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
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
    public function db() { return DB::connection('pgsql'); }
    public static function validate(array $body, array $rules): array
    {
        $v = Validator::make($body, $rules);
        if ($v->fails()) throw new BadRequestException('Dữ liệu không hợp lệ', 'VALIDATION_ERROR', $v->errors()->toArray());
        return $v->validated();
    }
    public static function version(object $row, array $input): void
    {
        if (!is_int($input['expectedVersion'] ?? null) || $input['expectedVersion'] !== (int) $row->phien_ban) {
            throw new AppError('Phiên bản đã đổi hoặc thiếu expectedVersion.', 409, 'VERSION_CONFLICT', ['currentVersion' => (int) $row->phien_ban]);
        }
    }
    public static function json(mixed $value): string { return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE); }
    public function audit(string $actor, string $action, string $id, array $details = []): void
    { (new AuditLogRepository($this->db()->getPdo()))->record($actor, $action, $id, $details); }
    public function bank(?string $id): array
    {
        $q = $this->db()->table('ngan_hang_cau_hoi as b')->leftJoin('chu_de as t', 't.ma_chu_de', '=', 'b.ma_chu_de')->select('b.*', 't.khoi_lop');
        if ($id === null) return ['items' => $q->orderBy('b.ma_ngan_hang')->limit(100)->get()];
        $row = $q->where('b.ma_ngan_hang', $id)->first() ?? throw new NotFoundException('Không tìm thấy ngân hàng');
        return ['item' => $row];
    }
    public function saveBank(string $actor, ?string $id, array $body): array
    {
        $d = self::validate($body, ['title'=>'required|string|max:250', 'subjectId'=>'required|string|max:120',
            'topicId'=>'nullable|string|max:120', 'status'=>'required|in:active,archived', 'tier'=>'required|in:public,free,vip']);
        return $this->db()->transaction(function () use ($actor, $id, $d, $body) {
            $banks = $this->db()->table('ngan_hang_cau_hoi');
            $old = $id === null ? null : (clone $banks)->where('ma_ngan_hang',$id)->lockForUpdate()->first();
            if ($id !== null && !$old) throw new NotFoundException('Không tìm thấy ngân hàng');
            if ($old) self::version($old,$body);
            if (!$this->db()->table('mon_hoc')->where('ma_mon',$d['subjectId'])->sharedLock()->first()
                || (!empty($d['topicId']) && !$this->db()->table('chu_de')->where('ma_mon',$d['subjectId'])->where('ma_chu_de',$d['topicId'])->sharedLock()->first())) {
                throw new BadRequestException('Môn hoặc chủ đề không hợp lệ');
            }
            if ($old && $this->db()->table('cau_hoi')->where('ma_ngan_hang',$id)->exists()
                && ($old->ma_mon !== $d['subjectId'] || $old->ma_chu_de !== ($d['topicId'] ?? null))) {
                throw new AppError('Ngân hàng có câu hỏi; không đổi phạm vi phân loại.',409,'BANK_IN_USE');
            }
            $id ??= 'BANK-' . Str::uuid();
            $values=['ten_ngan_hang'=>trim($d['title']),'ma_mon'=>$d['subjectId'],'ma_chu_de'=>$d['topicId'] ?? null,
                'trang_thai'=>$d['status'],'muc_truy_cap'=>$d['tier'],'phien_ban'=>$old ? $old->phien_ban + 1 : 1];
            $old ? $banks->where('ma_ngan_hang',$id)->update($values) : $banks->insert(['ma_ngan_hang'=>$id]+$values);
            $this->audit($actor,'CMS_QUESTION_BANK_SAVE',$id);
            return $this->bank($id);
        });
    }
    public function questions(?string $id, ?string $bank, int $page = 1): array
    {
        $q=$this->db()->table('cau_hoi');
        if ($id !== null) return ['item'=>QuestionRepository::normalizeRow((array)($q->where('ma_cau_hoi',$id)->first() ?? throw new NotFoundException('Không tìm thấy câu hỏi')))];
        if ($bank !== null) $q->where('ma_ngan_hang',$bank);
        $rows=$q->orderBy('ma_cau_hoi')->offset((max(1,min(10000,$page))-1)*50)->limit(51)->get();
        return ['items'=>$rows->take(50)->map(fn($r)=>QuestionRepository::normalizeRow((array)$r))->values(),'hasMore'=>$rows->count()>50];
    }
    public function questionData(array $body): array
    {
        $d=self::validate($body,['bankId'=>'required|string|max:120','topicId'=>'required|string|max:120','content'=>'required|string|max:20000',
            'format'=>'required|in:'.self::FORMATS,'level'=>'required|in:'.self::LEVELS,'explanation'=>'nullable|string|max:20000',
            'status'=>'required|in:draft,published,archived','tier'=>'required|in:public,free,vip','tags'=>'sometimes|array|list|max:30','tags.*'=>'required|string|max:60',
            'options'=>'sometimes|array|list|size:4','options.*'=>'required|string|max:3000','answer'=>'present',
            'imageUrl'=>'nullable|url:https|max:2048','tolerance'=>'nullable|numeric|min:0|max:9999.999999']);
        $content=trim($d['content']); $answer=$d['answer']; $options=array_map('trim',$d['options'] ?? []);
        $payload=[]; $key=[];
        if ($d['format']==='nhieu_lua_chon' && count(array_unique($options))===4 && !in_array('',$options,true) && is_int($answer) && $answer>=0 && $answer<=3) {
            $payload=['phuong_an'=>$options]; $key=['index'=>$answer];
        } elseif ($d['format']==='dung_sai' && count($options)===4 && !in_array('',$options,true) && is_array($answer) && array_is_list($answer) && count($answer)===4 && count(array_filter($answer,'is_bool'))===4) {
            $letters=['a','b','c','d']; $payload=['menh_de'=>array_map(fn($i,$text)=>['id'=>$i,'text'=>$text],$letters,$options)]; $key=['menh_de'=>array_combine($letters,$answer)];
        } elseif ($d['format']==='tra_loi_ngan' && (is_string($answer)||is_int($answer)||is_float($answer)) && trim((string)$answer)!=='' && mb_strlen((string)$answer)<=200) {
            $key=['gia_tri'=>trim((string)$answer)];
        }
        if ($content==='' || !$key || ($d['status']==='published' && trim($d['explanation'] ?? '')==='')) throw new BadRequestException('Nội dung/đáp án sai định dạng hoặc thiếu lời giải khi xuất bản');
        if (!empty($d['imageUrl'])) $payload['imageUrl']=$d['imageUrl'];
        return ['ma_ngan_hang'=>$d['bankId'],'ma_chu_de'=>$d['topicId'],'noi_dung'=>$content,'dinh_dang_cau'=>$d['format'],'muc_do'=>$d['level'],
            'du_lieu_cau_hoi'=>self::json((object)$payload),'dap_an_dung'=>self::json($key),'loi_giai'=>$d['explanation'] ?? null,
            'muc_truy_cap'=>$d['tier'],'trang_thai'=>$d['status'],'da_duyet'=>$d['status']==='published',
            'the'=>DatabaseConnection::toPgTextArray($d['tags'] ?? []),'sai_so_cho_phep'=>$d['format']==='tra_loi_ngan' ? ($d['tolerance'] ?? null) : null];
    }
    private function checkDomain(array $data, bool $lock): void
    {
        $b=$this->db()->table('ngan_hang_cau_hoi')->where('ma_ngan_hang',$data['ma_ngan_hang']);
        $t=$this->db()->table('chu_de')->where('ma_chu_de',$data['ma_chu_de']);
        $bank=($lock?$b->sharedLock():$b)->first(); $topic=($lock?$t->sharedLock():$t)->first();
        $tier=['public'=>0,'free'=>1,'vip'=>2];
        if (!$bank || !$topic || ($bank->ma_mon && $bank->ma_mon!==$topic->ma_mon) || ($bank->ma_chu_de && $bank->ma_chu_de!==$topic->ma_chu_de)
            || ($data['trang_thai']!=='archived' && $bank->trang_thai!=='active') || $tier[$data['muc_truy_cap']]<$tier[$bank->muc_truy_cap]) {
            throw new BadRequestException('Ngân hàng, chủ đề hoặc mức truy cập không tương thích');
        }
    }
    private function duplicate(array $d, ?string $except = null): ?object
    {
        $q=$this->db()->table('cau_hoi')->where('ma_chu_de',$d['ma_chu_de'])->where('dinh_dang_cau',$d['dinh_dang_cau'])
            ->whereRaw("lower(regexp_replace(btrim(noi_dung), '[[:space:]]+', ' ', 'g')) = lower(regexp_replace(btrim(?), '[[:space:]]+', ' ', 'g'))",[$d['noi_dung']]);
        if ($except!==null) $q->where('ma_cau_hoi','<>',$except);
        return $q->orderBy('ma_cau_hoi')->first(['ma_cau_hoi']);
    }
    public function saveQuestion(string $actor, ?string $id, array $body): array
    {
        $d=$this->questionData($body);
        return $this->db()->transaction(function () use ($actor,$id,$body,$d) {
            UnitOfWork::acquireAdvisoryLock($this->db()->getPdo(),20261216,1);
            $this->checkDomain($d,true);
            $q=$this->db()->table('cau_hoi');
            if ($id!==null) {
                $old=(clone $q)->where('ma_cau_hoi',$id)->lockForUpdate()->first() ?? throw new NotFoundException('Không tìm thấy câu hỏi');
                self::version($old,$body);
                if (($old->noi_dung!==$d['noi_dung'] || $old->ma_chu_de!==$d['ma_chu_de'] || $old->dinh_dang_cau!==$d['dinh_dang_cau']) && $this->duplicate($d,$id)) throw new AppError('Nội dung câu hỏi đã tồn tại.',409,'DUPLICATE_QUESTION');
                foreach (['cau_hoi_trong_de','cau_tra_loi','bai_luyen_tap_cau_hoi'] as $table) {
                    if ($this->db()->table($table)->where('ma_cau_hoi',$id)->exists()) throw new AppError('Câu hỏi có tham chiếu; tạo câu mới để không đổi đề/lượt thi cũ.',409,'QUESTION_IN_USE');
                }
                (clone $q)->where('ma_cau_hoi',$id)->update($d+['phien_ban'=>$old->phien_ban+1,'updated_at'=>now()]);
            } else {
                if ($this->duplicate($d)) throw new AppError('Nội dung câu hỏi đã tồn tại.',409,'DUPLICATE_QUESTION');
                $id='Q-' . Str::uuid(); $q->insert(['ma_cau_hoi'=>$id,'created_by'=>$actor]+$d);
            }
            $this->audit($actor,'CMS_QUESTION_SAVE',$id,['state'=>$d['trang_thai']]);
            return $this->questions($id,null);
        });
    }
    public function import(string $actor, array $body, bool $apply): array
    {
        $data=self::validate($body,['rows'=>'required|array|list|min:1|max:100','rows.*'=>'required|array']);
        return $this->db()->transaction(function () use ($actor,$data,$apply) {
            if ($apply) UnitOfWork::acquireAdvisoryLock($this->db()->getPdo(),20261216,1);
            $seen=[]; $items=[];
            foreach ($data['rows'] as $i=>$input) {
                $row=$i+1;
                try {
                    $input['status']='draft'; $d=$this->questionData($input); $this->checkDomain($d,$apply);
                    $key=self::json([$d['ma_chu_de'],$d['dinh_dang_cau'],mb_strtolower(preg_replace('/\\s+/u',' ',$d['noi_dung']))]);
                    $existing=$this->duplicate($d);
                    if ($existing || isset($seen[$key])) { $items[]=['row'=>$row,'state'=>'duplicate','id'=>$existing->ma_cau_hoi ?? $seen[$key]]; continue; }
                    $id=$apply ? 'Q-' . Str::uuid() : null;
                    $seen[$key]=$id ?? 'row:' . $row;
                    if ($apply) $this->db()->table('cau_hoi')->insert(['ma_cau_hoi'=>$id,'created_by'=>$actor]+$d);
                    $items[]=['row'=>$row,'state'=>$apply?'imported':'ready','id'=>$id];
                } catch (BadRequestException $e) { $items[]=['row'=>$row,'state'=>'invalid','error'=>$e->getMessage()]; }
            }
            if ($apply) $this->audit($actor,'CMS_QUESTION_IMPORT','cau_hoi',['rows'=>count($items),'imported'=>count(array_filter($items,fn($r)=>$r['state']==='imported'))]);
            return ['items'=>$items];
        });
    }
}
