<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class LessonRagSyncTest extends TestCaseHelper
{
    private array $qtnd;
    private array $student;
    private string $lessonId;
    private string $manualDocId;
    private string $vipSubId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->student = $this->createAuthenticatedUser(['student']);
        $suffix = strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->lessonId = 'BG_SYNC_TEST_' . $suffix;
        $this->manualDocId = 'TL_MANUAL_TEST_' . $suffix;
        $this->vipSubId = 'PRE_SYNC_' . $suffix;
    }

    protected function tearDown(): void
    {
        $db = DB::connection('pgsql');
        $ragId = LessonRagSyncService::ragDocumentIdForLesson($this->lessonId);
        $db->table('dang_ky_pre')->where('ma_dang_ky', $this->vipSubId)->delete();
        $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', [$ragId, $this->manualDocId])->delete();
        $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', [$ragId, $this->manualDocId])->delete();
        $db->table('cms_lesson_revisions')->where('lesson_id', $this->lessonId)->delete();
        $db->table('cms_documents')->where('content_id', $this->lessonId)->where('kind', 'lessons')->delete();
        $db->table('bai_giang')->where('ma_bai_giang', $this->lessonId)->delete();
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    public function testOneWayLessonSyncPublishNoDoubleSyncManualIsolationAndRevokeCleanup(): void
    {
        $db = DB::connection('pgsql');
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        // Chạy PHP fallback indexing để kiểm chứng đầy đủ không phụ thuộc Python chạy nền
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        $ragId = LessonRagSyncService::ragDocumentIdForLesson($this->lessonId);

        try {
            // 0. Tạo 1 tài liệu QTND nạp tay (`manual`) để xác nhận sync bài giảng không bao giờ đụng chạm
            $manualSave = $this->request(
                'POST',
                '/api/ai/rag/documents',
                body: [
                    'id' => $this->manualDocId,
                    'title' => 'Tài liệu QTND nạp tay độc lập',
                    'subjectId' => 'TOAN',
                    'status' => 'approved',
                    'content' => 'Nội dung nạp tay bởi QTND luôn được bảo toàn.',
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $manualSave['status'], $manualSave['rawBody']);

            // 1. Tạo bài giảng ở trạng thái DRAFT qua CMS -> KHÔNG được tạo bản ghi trong kho RAG
            $createDraft = $this->request(
                'PUT',
                '/api/cms/lessons/' . $this->lessonId,
                body: [
                    'id' => $this->lessonId,
                    'title' => 'Bài giảng Nháp Cực trị Hàm số',
                    'subjectId' => 'TOAN',
                    'chapterId' => 'TOAN_KSHS',
                    'content' => 'Nội dung nháp chưa được phép đưa vào kho RAG.',
                    'status' => 'draft',
                    'accessTier' => 'free',
                    'displayOrder' => 1,
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $createDraft['status'], $createDraft['rawBody']);
            self::assertNull(
                $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $ragId)->first(),
                'Bài giảng draft không được đồng bộ vào tai_lieu_tri_thuc'
            );

            // 2. Xuất bản qua LessonRevisionService (gồm HTML + công thức LaTeX chứa <, > + keyPoints + accessTier = vip)
            $openRev = $this->request(
                'POST',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/draft',
                body: ['expectedVersion' => 1],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $openRev['status'], $openRev['rawBody']);
            $draft = $openRev['body']['draft'];

            $docPayload = $draft['document'];
            $docPayload['title'] = 'Cực trị Hàm bậc ba chuyên sâu VIP';
            $docPayload['description'] = 'Phân tích cực đại và cực tiểu cho học sinh mục tiêu 9+.';
            $docPayload['content'] = '<p>Cho hàm số $f(x)$ thỏa $x < 5$ và $f\'(x) > 0$ trên khoảng $(a; b)$ với từ khóa đặc biệt syncvip7744.</p>';
            $docPayload['accessTier'] = 'vip';

            $saveRev = $this->request(
                'PUT',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/draft',
                body: [
                    'draftId' => $draft['id'],
                    'expectedVersion' => $draft['version'],
                    'document' => $docPayload,
                    'assetLinks' => [],
                    'keyPoints' => [
                        [
                            'id' => 'kp-sync-1',
                            'title' => 'Điều kiện cần và đủ có cực trị',
                            'content' => 'Đạo hàm đổi dấu khi đi qua nghiệm đơn $x_0$ của phương trình $f\'(x)=0$.',
                            'category' => 'cong_thuc',
                            'order' => 1,
                            'formulas' => ["f'(x_0) = 0", "f''(x_0) < 0"],
                        ],
                    ],
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $saveRev['status'], $saveRev['rawBody']);
            $savedDraft = $saveRev['body']['draft'];

            $pubRes = $this->request(
                'POST',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/publish',
                body: [
                    'draftId' => $savedDraft['id'],
                    'expectedVersion' => $savedDraft['version'],
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $pubRes['status'], $pubRes['rawBody']);
            self::assertSame(2, (int) ($pubRes['body']['publishedVersion'] ?? 0));

            // Kiểm tra bản ghi đồng bộ 1 chiều trong tai_lieu_tri_thuc
            $ragRow = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $ragId)->first();
            self::assertNotNull($ragRow, 'Bài giảng published phải được đồng bộ sang tai_lieu_tri_thuc');
            self::assertSame('lesson_sync', $ragRow->nguon_loai);
            self::assertSame($this->lessonId, $ragRow->ma_bai_giang_nguon);
            self::assertSame('approved', $ragRow->trang_thai);
            self::assertTrue((bool) $ragRow->da_duyet);
            self::assertSame('TOAN', $ragRow->ma_mon);
            self::assertSame('TOAN_KSHS', $ragRow->ma_chu_de);
            self::assertSame('vip', $ragRow->muc_truy_cap);
            self::assertSame(12, (int) $ragRow->khoi_lop);
            // Không bị double-sync: rag_version vẫn là 1 (chỉ đồng bộ 1 lần duy nhất sau khi lưu cms_published_key_points)
            self::assertSame(1, (int) $ragRow->rag_version, 'LessonRevisionService::publish không được gây double-sync');
            // Nội dung đồng bộ giữ nguyên công thức toán (<, >) và chứa cả keyPoints
            self::assertStringContainsString('$x < 5$', (string) $ragRow->noi_dung);
            self::assertStringContainsString("f'(x) > 0", (string) $ragRow->noi_dung);
            self::assertStringContainsString('Kiến thức trọng tâm', (string) $ragRow->noi_dung);
            self::assertStringContainsString("f''(x_0) < 0", (string) $ragRow->noi_dung);

            $chunkCount = $db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu', $ragId)->count();
            self::assertGreaterThanOrEqual(1, $chunkCount);

            // Kiểm tra phân quyền gói trên bài giảng vừa đồng bộ: Free bị chặn, VIP đọc được
            $freeHits = $repo->retrieveApprovedKnowledgeDocs('syncvip7744 cuc tri', 'TOAN', 5, ['public', 'free']);
            self::assertNotContains($ragId, array_column($freeHits, 'ma_tai_lieu'));
            $vipHits = $repo->retrieveApprovedKnowledgeDocs('syncvip7744 cuc tri', 'TOAN', 5, ['public', 'free', 'vip']);
            self::assertContains($ragId, array_column($vipHits, 'ma_tai_lieu'));

            // 3. Từ chối ghi đè / đổi trạng thái bản ghi `lesson_sync` từ API QTND thủ công (409 Conflict)
            $overwriteApi = $this->request(
                'POST',
                '/api/ai/rag/documents',
                body: [
                    'id' => $ragId,
                    'title' => 'Cố tình ghi đè từ QTND',
                    'content' => 'Nội dung ghi đè trái phép',
                    'status' => 'approved',
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(409, $overwriteApi['status'], $overwriteApi['rawBody']);
            self::assertSame('RAG_LESSON_SYNC_READONLY', $overwriteApi['body']['code'] ?? null);

            $statusOverride = $this->request(
                'PATCH',
                '/api/ai/rag/documents/' . $ragId . '/status',
                body: ['status' => 'draft'],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(409, $statusOverride['status'], $statusOverride['rawBody']);
            self::assertSame('RAG_LESSON_SYNC_READONLY', $statusOverride['body']['code'] ?? null);

            $cmsRagOverwrite = $this->request(
                'PUT',
                '/api/cms/rag/' . $ragId,
                body: [
                    'id' => $ragId,
                    'title' => 'Ghi đè qua /api/cms/rag',
                    'content' => 'Không được phép',
                    'status' => 'approved',
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(409, $cmsRagOverwrite['status'], $cmsRagOverwrite['rawBody']);

            // Nhưng kích hoạt lập chỉ mục lại (POST /api/ai/rag/index/{id}) vẫn hoạt động bình thường
            $reindexRes = $this->request('POST', '/api/ai/rag/index/' . $ragId, body: [], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $reindexRes['status'], $reindexRes['rawBody']);

            // 4. Non-fatal khi Python AI service tắt/không kết nối được -> publish bài giảng vẫn thành công 200
            config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:59999']);
            $openRev2 = $this->request(
                'POST',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/draft',
                body: ['expectedVersion' => 2],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $openRev2['status'], $openRev2['rawBody']);
            $d2 = $openRev2['body']['draft'];
            $d2Doc = $d2['document'];
            $d2Doc['content'] = 'Nội dung cập nhật mới khi Python AI service ngoại tuyến syncoffline8822.';
            $saveRev2 = $this->request(
                'PUT',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/draft',
                body: [
                    'draftId' => $d2['id'],
                    'expectedVersion' => $d2['version'],
                    'document' => $d2Doc,
                    'assetLinks' => [],
                    'keyPoints' => [],
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $saveRev2['status'], $saveRev2['rawBody']);
            $pubRes2 = $this->request(
                'POST',
                '/api/cms/lessons/' . $this->lessonId . '/revisions/publish',
                body: [
                    'draftId' => $saveRev2['body']['draft']['id'],
                    'expectedVersion' => $saveRev2['body']['draft']['version'],
                ],
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $pubRes2['status'], 'Publish bài giảng phải thành công kể cả khi AI service lỗi: ' . $pubRes2['rawBody']);

            // 5. Hủy xuất bản / ẩn bài giảng (DELETE /api/cms/lessons/{id} -> archived) -> tự động thu hồi & dọn sạch chunk
            config(['scholyx.legacy.AI_SERVICE_URL' => '']);
            $delLesson = $this->request('DELETE', '/api/cms/lessons/' . $this->lessonId, cookies: $this->qtnd['cookies']);
            self::assertSame(200, $delLesson['status'], $delLesson['rawBody']);

            $ragAfterArchive = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $ragId)->first();
            self::assertNotNull($ragAfterArchive);
            self::assertSame('revoked', $ragAfterArchive->trang_thai);
            self::assertFalse((bool) $ragAfterArchive->da_duyet);
            self::assertSame(0, $db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu', $ragId)->count());

            // 6. Tài liệu nạp tay (`manual`) vẫn nguyên vẹn
            $manualAfter = $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $this->manualDocId)->first();
            self::assertNotNull($manualAfter);
            self::assertSame('manual', $manualAfter->nguon_loai);
            self::assertSame('approved', $manualAfter->trang_thai);

            // 7. Lệnh Artisan `rag:sync-lessons --limit=2` chạy sạch không lỗi
            $exitCode = Artisan::call('rag:sync-lessons', ['--limit' => 2]);
            self::assertSame(0, $exitCode);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }
}
