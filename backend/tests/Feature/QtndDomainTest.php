<?php

declare(strict_types=1);
namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Tests\TestCaseHelper;

final class QtndDomainTest extends TestCaseHelper
{
    private array $editor;
    private array $student;
    protected function setUp(): void
    {
        parent::setUp();
        $db=DB::connection('pgsql');
        if (getenv('QTND_G5_DISPOSABLE')!=='yes' || $db->getConfig('url') || !str_starts_with((string)$db->getConfig('host'),'/') || !str_ends_with($db->getDatabaseName(),'_test')) self::markTestSkipped('Disposable socket fixture only');
        self::assertNull($db->selectOne('SELECT inet_server_addr() AS addr')->addr);
        $this->editor=$this->createAuthenticatedUser(['qtnd'])['cookies'];
        $this->student=$this->createAuthenticatedUser()['cookies'];
    }
    private function api(string $method,string $path,?array $body=null,?array $user=null,int $status=200): array
    {
        $r=$this->request($method,$path,body:$body,cookies:$user ?? $this->editor);
        self::assertSame($status,$r['status'],$r['rawBody']);
        return $r['body'];
    }
    public function testQuestionImportAndStrictMatrix(): void
    {
        $base='/api/cms/qtnd';
        $this->api('GET',"$base/banks",user:[],status:401);
        $this->api('GET',"$base/banks",user:$this->student,status:403);
        $this->api('GET',"$base/matrices",user:$this->student,status:403);
        $bank=$this->api('POST',"$base/banks",['title'=>'Fixture bank','subjectId'=>'TOAN','tier'=>'free','status'=>'active'])['item'];
        $id=$bank['ma_ngan_hang'];
        $this->api('GET',"$base/banks/$id");
        $row=['bankId'=>$id,'topicId'=>'TOAN_KSHS','content'=>'Unique G5 fixture ' . Str::uuid(),'format'=>'nhieu_lua_chon','level'=>'biet',
            'options'=>['1','2','3','4'],'answer'=>0,'explanation'=>'Giải thích','tier'=>'free'];
        $bad=array_replace($row,['answer'=>8]);
        $preview=$this->api('POST',"$base/questions/import/preview",['rows'=>[$row,$row,$bad]]);
        self::assertSame(['ready','duplicate','invalid'],array_column($preview['items'],'state'));
        self::assertNotEmpty($preview['items'][2]['error'] ?? '');

        // Default Bulk Import is Atomic (All-or-Nothing): any invalid row rolls back entire batch
        $atomic=$this->api('POST',"$base/questions/import",['rows'=>[$row,$row,$bad]]);
        self::assertTrue($atomic['rolledBack']);
        self::assertSame(0,$atomic['importedCount']);
        self::assertSame(['ready','duplicate','invalid'],array_column($atomic['items'],'state'));

        // Explicit allowPartial=true commits valid rows and skips duplicate/invalid rows
        $applied=$this->api('POST',"$base/questions/import",['rows'=>[$row,$row,$bad],'allowPartial'=>true]);
        self::assertFalse($applied['rolledBack']);
        self::assertSame(['imported','duplicate','invalid'],array_column($applied['items'],'state'));
        $qid=$applied['items'][0]['id'];
        $again=$this->api('POST',"$base/questions/import",['rows'=>[$row]])['items'][0];
        self::assertSame(['row'=>1,'state'=>'duplicate','id'=>$qid],$again);
        $db=DB::connection('pgsql');
        self::assertSame('draft',$db->table('cau_hoi')->where('ma_cau_hoi',$qid)->value('trang_thai'));
        $this->api('GET',"$base/questions/$qid",user:$this->student,status:403);
        $this->api('PUT',"$base/questions/$qid",$row+['expectedVersion'=>9,'status'=>'published'],status:409);
        $this->api('PUT',"$base/questions/$qid",$row+['expectedVersion'=>1,'status'=>'published']);
        $other=$this->api('POST',"$base/questions",array_replace($row,['content'=>'Second question G5','topicId'=>'TOAN_NT','status'=>'published']))['item'];
        $criteria=[['topicId'=>null,'format'=>'nhieu_lua_chon','level'=>'biet','count'=>1,'pointCents'=>250],
            ['topicId'=>'TOAN_KSHS','format'=>'nhieu_lua_chon','level'=>'biet','count'=>1,'pointCents'=>750]];
        $m=['title'=>'Fixture matrix','subjectId'=>'TOAN','duration'=>30,'examType'=>'thi_thu','passCents'=>500,'status'=>'active','criteria'=>$criteria];
        $mid=$this->api('POST',"$base/matrices",$m)['item']['ma_khuon'];
        $path="$base/matrices/$mid/generate";
        $req=['title'=>'Strict fixture','requestId'=>(string)Str::uuid(),'expectedVersion'=>1];
        $out=$this->api('POST',$path,$req);
        self::assertSame(2,$out['questionCount']);
        $exam=$out['examId'];
        $items=$db->table('cau_hoi_trong_de')->where('ma_de',$exam)->orderBy('thu_tu')->get();
        self::assertSame([$qid,$other['ma_cau_hoi']],$items->pluck('ma_cau_hoi')->all());
        self::assertSame(['7.50','2.50'],$items->pluck('diem_toi_da')->all());
        self::assertTrue($this->api('POST',$path,$req)['replayed']);
        $this->api('PUT',"$base/questions/$qid",$row+['expectedVersion'=>2,'status'=>'published'],status:409);
        $before=$db->table('de_thi')->where('ma_de',$exam)->value('quy_tac_cham_diem');
        $m['criteria'][0]['pointCents']=200;
        $m['criteria'][1]['count']=2;
        $m['criteria'][1]['pointCents']=400;
        $this->api('PUT',"$base/matrices/$mid",$m+['expectedVersion'=>1]);
        $short=$this->api('POST',$path,array_replace($req,['requestId'=>(string)Str::uuid(),'expectedVersion'=>2]),status:409);
        self::assertSame('MATRIX_SHORTAGE',$short['code']);
        self::assertSame(1,$db->table('de_thi')->where('ma_khuon',$mid)->count());
        self::assertSame($before,$db->table('de_thi')->where('ma_de',$exam)->value('quy_tac_cham_diem'));
        self::assertSame('draft',$db->table('de_thi')->where('ma_de',$exam)->value('trang_thai'));
    }
    public function testRagFallbackVersionAndRevoke(): void
    {
        $base='/api/ai/rag';
        $this->api('GET',"$base/documents",user:$this->student,status:403);
        $created=$this->api('POST',"$base/documents",['title'=>'Fixture entropy','content'=>'Quasar fixture. Nội dung độc lập để kiểm tra chia đoạn và lập chỉ mục từ khóa.','status'=>'approved']);
        $id=$created['document']['ma_tai_lieu'];
        self::assertSame('php_tsvector_fallback',$created['index']['engine']);
        $db=DB::connection('pgsql');
        self::assertTrue($db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu',$id)->whereRaw("ts_vector @@ plainto_tsquery('simple','quasar')")->exists());
        $this->api('PATCH',"$base/documents/$id/status",['status'=>'revoked']);
        $doc=$db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu',$id)->first();
        self::assertSame('revoked',$doc->trang_thai);
        self::assertSame(2,$doc->rag_version);
        self::assertFalse($db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu',$id)->where('rag_version',2)->exists());
        // Trigger/cleanup Bước 3: toàn bộ chunk mồ côi của tài liệu đã thu hồi phải bị xóa sạch
        self::assertSame(0,$db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu',$id)->count());
        $this->api('POST',"$base/index/$id",[],status:400);
    }
}
