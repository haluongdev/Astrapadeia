<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use App\Jobs\IndexRagDocumentJob;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Tests\TestCaseHelper;
use ZipArchive;

final class RagFileUploadAndQueueTest extends TestCaseHelper
{
    private array $qtnd;
    private array $student;
    /** @var string[] */
    private array $createdDocs = [];
    /** @var string[] */
    private array $tempFiles = [];
    /** @var string[] */
    private array $storedKeys = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->student = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $tmp) {
            if (is_file($tmp)) {
                @unlink($tmp);
            }
        }
        foreach ($this->storedKeys as $key) {
            try {
                CmsStorage::deleteSafely($key, CmsStorage::PRIVATE);
            } catch (\Throwable) {
            }
        }
        $db = DB::connection('pgsql');
        if ($this->createdDocs !== []) {
            $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
            $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
        }
        $db->table('jobs')->where('payload', 'like', '%RAG_UPQ_%')->delete();
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    private function uploadMultipart(string $docId, UploadedFile $file, array $cookies): array
    {
        $req = Request::create(
            "/api/ai/rag/documents/{$docId}/file",
            'POST',
            [],
            $cookies,
            ['file' => $file],
            [
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_ORIGIN' => 'http://localhost:3000',
            ]
        );
        $kernel = app(Kernel::class);
        $res = $kernel->handle($req);
        $kernel->terminate($req, $res);
        $raw = (string) $res->getContent();
        return [
            'status' => $res->getStatusCode(),
            'rawBody' => $raw,
            'body' => json_decode($raw, true),
        ];
    }

    private function makeTempFile(string $ext, string $content, string $clientName, string $mime): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'rag_up_');
        self::assertIsString($tmp);
        $target = $tmp . '.' . $ext;
        @unlink($tmp);
        file_put_contents($target, $content);
        $this->tempFiles[] = $target;
        return new UploadedFile($target, $clientName, $mime, null, true);
    }

    private function validMinimalPdf(): string
    {
        $body = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
        $xrefOffset = strlen($body);
        $body .= "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n";
        $body .= "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n{$xrefOffset}\n%%EOF\n";
        return $body;
    }

    private function makeValidDocxFile(string $clientName): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'rag_docx_') . '.docx';
        $zip = new ZipArchive();
        self::assertTrue($zip->open($tmp, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>');
        $zip->addFromString('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>SGK Toan 12</w:t></w:r></w:p></w:body></w:document>');
        $zip->close();
        $this->tempFiles[] = $tmp;
        return new UploadedFile(
            $tmp,
            $clientName,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            null,
            true
        );
    }

    public function testUploadValidDocumentsRejectsInvalidAndCleansUpReplacedFile(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $prevQueue = config('queue.default');
        config(['scholyx.legacy.AI_SERVICE_URL' => '', 'queue.default' => 'sync']);

        $docId = 'RAG_UPQ_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $lessonSyncId = 'RAG_UPQ_LS_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $this->createdDocs[] = $docId;
        $this->createdDocs[] = $lessonSyncId;

        try {
            // 1. Tạo tài liệu RAG kèm topicId (`ma_chu_de`) & accessTier hợp lệ
            $saveRes = $this->request(
                'POST',
                '/api/ai/rag/documents',
                body: [
                    'id' => $docId,
                    'title' => 'Tài liệu Upload Kiểm thử Bước 4',
                    'subjectId' => 'TOAN',
                    'topicId' => 'TOAN_KSHS',
                    'grade' => 12,
                    'accessTier' => 'free',
                    'status' => 'approved',
                    'content' => '',
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $saveRes['status'], $saveRes['rawBody']);
            self::assertSame('TOAN_KSHS', $saveRes['body']['document']['ma_chu_de'] ?? null);

            // Reject mismatched topicId & subjectId
            $badTopic = $this->request(
                'POST',
                '/api/ai/rag/documents',
                body: [
                    'id' => $docId,
                    'title' => 'Lệch chủ đề',
                    'subjectId' => 'VAT_LI',
                    'topicId' => 'TOAN_KSHS',
                    'status' => 'draft',
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(400, $badTopic['status'], $badTopic['rawBody']);

            // 2. Upload .txt hợp lệ -> lưu vào cms_private (`documents/<uuid>.txt`) và tự lập chỉ mục sync
            $txtFile = $this->makeTempFile('txt', "Định lý Rolle và giá trị trung bình trong giải tích 12.\n", 'giai_tich_12.txt', 'text/plain');
            $upTxt = $this->uploadMultipart($docId, $txtFile, $this->qtnd['cookies']);
            self::assertSame(200, $upTxt['status'], $upTxt['rawBody']);
            $firstKey = (string) ($upTxt['body']['file']['duong_dan_tep'] ?? '');
            $this->storedKeys[] = $firstKey;
            self::assertTrue(CmsStorage::validKey($firstKey));
            self::assertStringStartsWith('documents/', $firstKey);
            self::assertTrue(CmsStorage::disk(CmsStorage::PRIVATE)->exists($firstKey));
            self::assertSame('txt', $upTxt['body']['document']['loai_tep'] ?? null);
            self::assertSame('giai_tich_12.txt', $upTxt['body']['document']['ten_tep_goc'] ?? null);
            self::assertGreaterThanOrEqual(1, (int) ($upTxt['body']['document']['so_doan'] ?? 0));

            // 3. Upload .csv thay thế -> xóa tệp .txt cũ khỏi CmsStorage, lưu .csv mới và vẫn lập chỉ mục được
            $csvFile = $this->makeTempFile('csv', "chu_de,cong_thuc\nDao ham,y' = 3x^2\nTich phan,int x dx = x^2/2\n", 'bang_cong_thuc.csv', 'text/csv');
            $upCsv = $this->uploadMultipart($docId, $csvFile, $this->qtnd['cookies']);
            self::assertSame(200, $upCsv['status'], $upCsv['rawBody']);
            $secondKey = (string) ($upCsv['body']['file']['duong_dan_tep'] ?? '');
            $this->storedKeys[] = $secondKey;
            self::assertSame('csv', $upCsv['body']['document']['loai_tep'] ?? null);
            self::assertFalse(CmsStorage::disk(CmsStorage::PRIVATE)->exists($firstKey), 'Tệp cũ phải được dọn sạch khi thay tệp mới');
            self::assertTrue(CmsStorage::disk(CmsStorage::PRIVATE)->exists($secondKey));

            // 4. Upload .pdf hợp lệ -> lưu thành công (kể cả khi Python offline, non-fatal warning)
            $pdfFile = $this->makeTempFile('pdf', $this->validMinimalPdf(), 'sgk_toan_12.pdf', 'application/pdf');
            $upPdf = $this->uploadMultipart($docId, $pdfFile, $this->qtnd['cookies']);
            self::assertSame(200, $upPdf['status'], $upPdf['rawBody']);
            $thirdKey = (string) ($upPdf['body']['file']['duong_dan_tep'] ?? '');
            $this->storedKeys[] = $thirdKey;
            self::assertSame('pdf', $upPdf['body']['document']['loai_tep'] ?? null);
            self::assertTrue(CmsStorage::disk(CmsStorage::PRIVATE)->exists($thirdKey));

            // 5. Upload .docx hợp lệ -> lưu thành công
            $docxFile = $this->makeValidDocxFile('de_cuong_on_tap.docx');
            $upDocx = $this->uploadMultipart($docId, $docxFile, $this->qtnd['cookies']);
            self::assertSame(200, $upDocx['status'], $upDocx['rawBody']);
            $fourthKey = (string) ($upDocx['body']['file']['duong_dan_tep'] ?? '');
            $this->storedKeys[] = $fourthKey;
            self::assertSame('docx', $upDocx['body']['document']['loai_tep'] ?? null);
            self::assertTrue(CmsStorage::disk(CmsStorage::PRIVATE)->exists($fourthKey));

            // 6. Security guards: chặn file .php, giả mạo PDF, giả mạo .txt chứa <?php, RBAC student, và bản ghi lesson_sync
            $phpFile = $this->makeTempFile('php', '<?php echo "pwn";', 'shell.php', 'text/plain');
            self::assertSame(400, $this->uploadMultipart($docId, $phpFile, $this->qtnd['cookies'])['status']);

            $spoofPdf = $this->makeTempFile('pdf', 'not really a pdf file', 'fake.pdf', 'application/pdf');
            self::assertSame(400, $this->uploadMultipart($docId, $spoofPdf, $this->qtnd['cookies'])['status']);

            $phpInTxt = $this->makeTempFile('txt', '<?php system($_GET["c"]); ?>', 'evil.txt', 'text/plain');
            self::assertSame(400, $this->uploadMultipart($docId, $phpInTxt, $this->qtnd['cookies'])['status']);

            $goodTxtAgain = $this->makeTempFile('txt', 'Nội dung hợp lệ cho kiểm tra quyền.', 'ok.txt', 'text/plain');
            self::assertSame(403, $this->uploadMultipart($docId, $goodTxtAgain, $this->student['cookies'])['status']);

            // Bản ghi lesson_sync phải bị chặn upload (409 RAG_LESSON_SYNC_READONLY)
            DB::connection('pgsql')->table('tai_lieu_tri_thuc')->insert([
                'ma_tai_lieu' => $lessonSyncId,
                'ten_tai_lieu' => 'Bài giảng đồng bộ',
                'noi_dung' => 'Nội dung bài giảng',
                'trang_thai' => 'approved',
                'da_duyet' => true,
                'nguon_loai' => 'lesson_sync',
            ]);
            $syncUpload = $this->uploadMultipart($lessonSyncId, $goodTxtAgain, $this->qtnd['cookies']);
            self::assertSame(409, $syncUpload['status'], $syncUpload['rawBody']);
            self::assertSame('RAG_LESSON_SYNC_READONLY', $syncUpload['body']['code'] ?? null);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl, 'queue.default' => $prevQueue]);
        }
    }

    public function testAsyncQueueDispatchDatabaseTableAndJobVersionProtection(): void
    {
        $db = DB::connection('pgsql');
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $prevQueue = config('queue.default');
        $realQueue = Queue::getFacadeRoot();
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        $docId = 'RAG_UPQ_JOB_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $this->createdDocs[] = $docId;

        try {
            // 1. Xác nhận 3 bảng Queue đã tồn tại trong PostgreSQL
            self::assertTrue($db->getSchemaBuilder()->hasTable('jobs'));
            self::assertTrue($db->getSchemaBuilder()->hasTable('job_batches'));
            self::assertTrue($db->getSchemaBuilder()->hasTable('failed_jobs'));

            $db->table('tai_lieu_tri_thuc')->insert([
                'ma_tai_lieu' => $docId,
                'ten_tai_lieu' => 'Tài liệu Kiểm thử Async Queue',
                'noi_dung' => 'Công thức tính thể tích khối chóp V = (1/3) * S * h và khối lăng trụ V = S * h.',
                'ma_mon' => 'TOAN',
                'trang_thai' => 'approved',
                'da_duyet' => true,
                'rag_version' => 1,
                'rag_job_state' => 'stale',
            ]);

            // 2. Queue::fake() + database queue -> POST /api/ai/rag/index/{docId} trả 202 & dispatch IndexRagDocumentJob
            config(['queue.default' => 'database']);
            Queue::fake();

            $idxRes = $this->request('POST', "/api/ai/rag/index/{$docId}", body: [], cookies: $this->qtnd['cookies']);
            self::assertSame(202, $idxRes['status'], $idxRes['rawBody']);
            self::assertTrue((bool) ($idxRes['body']['queued'] ?? false));
            self::assertSame('running', $idxRes['body']['rag_job_state'] ?? null);

            Queue::assertPushed(IndexRagDocumentJob::class, static function (IndexRagDocumentJob $job) use ($docId): bool {
                return $job->docId === $docId && $job->expectedVersion === 1;
            });

            // 3. Dispatch thật vào bảng `jobs` (QUEUE_CONNECTION=database) và chạy handle() thành công -> rag_job_state='ready'
            Queue::swap($realQueue);
            $jobsBefore = $db->table('jobs')->where('payload', 'like', "%{$docId}%")->count();
            $realQueueRes = $this->request('POST', "/api/ai/rag/index/{$docId}", body: [], cookies: $this->qtnd['cookies']);
            self::assertSame(202, $realQueueRes['status'], $realQueueRes['rawBody']);
            $jobsAfter = $db->table('jobs')->where('payload', 'like', "%{$docId}%")->count();
            self::assertSame($jobsBefore + 1, $jobsAfter, 'Job phải được ghi thật vào bảng PostgreSQL `jobs`');

            (new IndexRagDocumentJob($docId, 1))->handle();
            $afterHandle = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->first();
            self::assertSame('ready', $afterHandle->rag_job_state);
            self::assertGreaterThanOrEqual(1, (int) $afterHandle->so_doan);

            // 4. Bảo vệ phiên bản trong IndexRagDocumentJob:
            // Khi tài liệu tăng lên rag_version=2 (rag_job_state='stale'), job cũ (expectedVersion=1) phải NO-OP
            // và kể cả khi gọi failed() cũng KHÔNG ĐƯỢC chuyển rag_job_state thành 'failed'!
            $db->table('tai_lieu_tri_thuc')
                ->where('ma_tai_lieu', $docId)
                ->update(['noi_dung' => 'Nội dung phiên bản 2 mới hơn để kiểm tra version guard.']);
            $v2Row = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->first();
            self::assertSame(2, (int) $v2Row->rag_version);
            self::assertSame('stale', $v2Row->rag_job_state);

            $staleJob = new IndexRagDocumentJob($docId, 1);
            $staleJob->handle();
            $staleJob->failed(new \RuntimeException('simulated old failure'));
            $afterStale = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->first();
            self::assertSame('stale', $afterStale->rag_job_state, 'Job cũ lệch version tuyệt đối không được ghi đè thành failed');
            self::assertSame(2, (int) $afterStale->rag_version);

            // 5. Khi tài liệu đã chuyển sang `revoked`, job đúng version vẫn phải NO-OP và không chuyển thành `failed`
            $db->table('tai_lieu_tri_thuc')
                ->where('ma_tai_lieu', $docId)
                ->update(['trang_thai' => 'revoked', 'da_duyet' => false]);
            $revokedRow = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->first();
            $revokedVer = (int) $revokedRow->rag_version;
            $revokedState = (string) $revokedRow->rag_job_state;

            $revokedJob = new IndexRagDocumentJob($docId, $revokedVer);
            $revokedJob->handle();
            $revokedJob->failed(new \RuntimeException('simulated failure on revoked'));
            $afterRevoked = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->first();
            self::assertSame($revokedState, $afterRevoked->rag_job_state, 'Tài liệu đã thu hồi không được ghi đè thành failed');
            self::assertSame(0, $db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu', $docId)->count());

            // 6. Khi đúng phiên bản hiện tại & còn active, failed() đánh dấu rag_job_state = 'failed'
            $db->table('tai_lieu_tri_thuc')
                ->where('ma_tai_lieu', $docId)
                ->update(['trang_thai' => 'approved', 'da_duyet' => true, 'rag_job_state' => 'running']);
            $activeVer = (int) $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->value('rag_version');
            (new IndexRagDocumentJob($docId, $activeVer))->failed(new \RuntimeException('transient python error'));
            self::assertSame('failed', $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->value('rag_job_state'));
        } finally {
            Queue::swap($realQueue);
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl, 'queue.default' => $prevQueue]);
        }
    }
}
