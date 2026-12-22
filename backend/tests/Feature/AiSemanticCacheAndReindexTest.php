<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use App\Jobs\ReindexRagBatchJob;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Tests\TestCaseHelper;

final class AiSemanticCacheAndReindexTest extends TestCaseHelper
{
    private array $student;
    private array $qtnd;
    private array $qtv;
    /** @var string[] */
    private array $createdDocIds = [];
    /** @var string[] */
    private array $createdCacheHashes = [];
    /** @var string[] */
    private array $createdRunUuids = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->qtv = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        app()->forgetInstance(AIService::class);
        $db = DB::connection('pgsql');
        if ($this->createdRunUuids !== []) {
            $db->table('rag_reindex_runs')->whereIn('run_uuid', $this->createdRunUuids)->delete();
        }
        if ($this->createdCacheHashes !== []) {
            $db->table('rag_semantic_cache')->whereIn('query_hash', $this->createdCacheHashes)->delete();
        }
        if ($this->createdDocIds !== []) {
            $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', $this->createdDocIds)->delete();
            $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', $this->createdDocIds)->delete();
        }
        $db->table('audit_logs')
            ->whereIn('actor_id', [$this->qtv['accountId'], $this->qtnd['accountId']])
            ->whereIn('action', ['AI_SEMANTIC_CACHE_CLEAR', 'AI_RAG_REINDEX_TRIGGERED'])
            ->delete();

        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testRagHealthDetectsModelDriftCacheStatsAndEnforcesRbac(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        $db = DB::connection('pgsql');
        $suffix = strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $syncedDocId = "TL_P34_SYNC_{$suffix}";
        $driftDocId = "TL_P34_DRIFT_{$suffix}";
        $this->createdDocIds = [$syncedDocId, $driftDocId];

        $db->table('tai_lieu_tri_thuc')->insert([
            [
                'ma_tai_lieu' => $syncedDocId,
                'ten_tai_lieu' => 'Tài liệu đã đồng bộ (Test 3.4)',
                'noi_dung' => 'Định luật bảo toàn động lượng trong hệ kín theo SGK Vật Lí 10 GDPT 2018.',
                'ma_mon' => 'VAT_LI',
                'khoi_lop' => 10,
                'trang_thai' => 'approved',
                'da_duyet' => true,
                'muc_truy_cap' => 'free',
                'so_doan' => 1,
                'rag_version' => 1,
                'rag_job_state' => 'ready',
            ],
            [
                'ma_tai_lieu' => $driftDocId,
                'ten_tai_lieu' => 'Tài liệu lệch Embedding Model (Test 3.4)',
                'noi_dung' => 'Công thức tính công của lực điện trường đều A = qEd theo SGK Vật Lí 11.',
                'ma_mon' => 'VAT_LI',
                'khoi_lop' => 11,
                'trang_thai' => 'approved',
                'da_duyet' => true,
                'muc_truy_cap' => 'free',
                'so_doan' => 1,
                'rag_version' => 1,
                'rag_job_state' => 'ready',
            ],
        ]);

        // Khi AI_SERVICE_URL='' -> configuredModel fallback là `pg-tsvector-fallback`
        $db->table('tai_lieu_tri_thuc_doan')->insert([
            [
                'ma_tai_lieu' => $syncedDocId,
                'thu_tu_doan' => 0,
                'noi_dung_doan' => 'Định luật bảo toàn động lượng trong hệ kín.',
                'so_ky_tu' => 42,
                'embedding_model' => 'pg-tsvector-fallback',
                'rag_version' => 1,
            ],
            [
                'ma_tai_lieu' => $driftDocId,
                'thu_tu_doan' => 0,
                'noi_dung_doan' => 'Công thức tính công của lực điện trường đều A = qEd.',
                'so_ky_tu' => 52,
                'embedding_model' => 'legacy-embed-v1-outdated',
                'rag_version' => 1,
            ],
        ]);

        $activeHash = hash('sha256', "p34_active_{$suffix}");
        $mismatchedHash = hash('sha256', "p34_mismatch_{$suffix}");
        $this->createdCacheHashes = [$activeHash, $mismatchedHash];

        $db->table('rag_semantic_cache')->insert([
            [
                'query_hash' => $activeHash,
                'normalized_query' => 'định luật bảo toàn động lượng là gì',
                'numeric_fingerprint' => '',
                'ma_mon' => 'VAT_LI',
                'ma_chu_de' => '',
                'khoi_lop' => 0,
                'access_tier' => 'free',
                'is_exam_mode' => false,
                'allow_external' => false,
                'top_k' => 3,
                'embedding_model' => 'pg-tsvector-fallback',
                'embedding_dim' => 768,
                'answer' => 'Động lượng toàn phần của hệ kín được bảo toàn [1].',
                'citations_json' => json_encode([['ma_tai_lieu' => $syncedDocId]]),
                'provenance_json' => json_encode([['chunk_id' => 1, 'ma_tai_lieu' => $syncedDocId, 'rag_version' => 1]]),
                'source_tier' => 'internal_rag',
                'grounded' => true,
                'is_idk' => false,
                'hit_count' => 4,
                'expires_at' => now()->addHours(12),
            ],
            [
                'query_hash' => $mismatchedHash,
                'normalized_query' => 'công lực điện là gì',
                'numeric_fingerprint' => '',
                'ma_mon' => 'VAT_LI',
                'ma_chu_de' => '',
                'khoi_lop' => 0,
                'access_tier' => 'free',
                'is_exam_mode' => false,
                'allow_external' => false,
                'top_k' => 3,
                'embedding_model' => 'legacy-embed-v1-outdated',
                'embedding_dim' => 768,
                'answer' => 'Công lực điện A = qEd [1].',
                'citations_json' => json_encode([['ma_tai_lieu' => $driftDocId]]),
                'provenance_json' => json_encode([['chunk_id' => 2, 'ma_tai_lieu' => $driftDocId, 'rag_version' => 1]]),
                'source_tier' => 'internal_rag',
                'grounded' => true,
                'is_idk' => false,
                'hit_count' => 2,
                'expires_at' => now()->addHours(12),
            ],
        ]);

        try {
            // 1. Student bị chặn 403 toàn bộ
            $stHealth = $this->request('GET', '/api/ai/observability/rag-health', [], [], [], $this->student['cookies']);
            $this->assertSame(403, $stHealth['status']);

            // 2. QTND (`cms.rag`) ĐƯỢC xem rag-health (chỉ đọc) nhưng BỊ CHẶN 403 ở xóa cache & kích hoạt reindex
            $qtndHealth = $this->request('GET', '/api/ai/observability/rag-health', [], [], [], $this->qtnd['cookies']);
            $this->assertSame(200, $qtndHealth['status']);
            $this->assertFalse((bool)($qtndHealth['body']['permissions']['canManageCache'] ?? true));
            $this->assertFalse((bool)($qtndHealth['body']['permissions']['canTriggerReindex'] ?? true));
            $this->assertTrue((bool)($qtndHealth['body']['embedding']['hasModelDrift'] ?? false));
            $this->assertGreaterThanOrEqual(1, (int)($qtndHealth['body']['embedding']['mismatchedDocsCount'] ?? 0));

            $qtndClear = $this->request('POST', '/api/ai/observability/cache/clear', [], ['scope' => 'all'], [], $this->qtnd['cookies']);
            $this->assertSame(403, $qtndClear['status']);

            $qtndReindex = $this->request('POST', '/api/ai/observability/reindex', [], ['mode' => 'mismatched_only'], [], $this->qtnd['cookies']);
            $this->assertSame(403, $qtndReindex['status']);

            // 3. QTV (`system.config` + `system.stats`) xem đầy đủ và có quyền quản trị
            $qtvHealth = $this->request('GET', '/api/ai/observability/rag-health', [], [], [], $this->qtv['cookies']);
            $this->assertSame(200, $qtvHealth['status']);
            $this->assertTrue((bool)($qtvHealth['body']['permissions']['canManageCache'] ?? false));
            $this->assertTrue((bool)($qtvHealth['body']['permissions']['canTriggerReindex'] ?? false));
            $this->assertGreaterThanOrEqual(2, (int)($qtvHealth['body']['semanticCache']['activeEntries'] ?? 0));
            $this->assertGreaterThanOrEqual(1, (int)($qtvHealth['body']['semanticCache']['mismatchedModelEntries'] ?? 0));

            $models = array_column($qtvHealth['body']['embedding']['modelDistribution'] ?? [], 'embeddingModel');
            $this->assertContains('legacy-embed-v1-outdated', $models);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testRollingReindexConcurrencyLockProgressTrackingCacheClearAndAuditLogs(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        $db = DB::connection('pgsql');
        $suffix = strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $driftDocId = "TL_P34_JOB_{$suffix}";
        $this->createdDocIds = [$driftDocId];

        $db->table('tai_lieu_tri_thuc')->insert([
            'ma_tai_lieu' => $driftDocId,
            'ten_tai_lieu' => 'Chuyên đề Sóng ánh sáng (Test Reindex 3.4)',
            'noi_dung' => 'Giao thoa ánh sáng Young có khoảng vân i = lambda * D / a theo SGK Vật Lí 11 GDPT 2018.',
            'ma_mon' => 'VAT_LI',
            'khoi_lop' => 11,
            'trang_thai' => 'approved',
            'da_duyet' => true,
            'muc_truy_cap' => 'free',
            'so_doan' => 1,
            'rag_version' => 1,
            'rag_job_state' => 'ready',
        ]);
        $db->table('tai_lieu_tri_thuc_doan')->insert([
            'ma_tai_lieu' => $driftDocId,
            'thu_tu_doan' => 0,
            'noi_dung_doan' => 'Giao thoa ánh sáng Young (embedding cũ).',
            'so_ky_tu' => 38,
            'embedding_model' => 'legacy-embed-old-model',
            'rag_version' => 1,
        ]);

        $staleHash = hash('sha256', "p34_stale_cache_{$suffix}");
        $this->createdCacheHashes = [$staleHash];
        $db->table('rag_semantic_cache')->insert([
            'query_hash' => $staleHash,
            'normalized_query' => 'khoảng vân giao thoa là gì',
            'numeric_fingerprint' => '',
            'ma_mon' => 'VAT_LI',
            'ma_chu_de' => '',
            'khoi_lop' => 0,
            'access_tier' => 'free',
            'is_exam_mode' => false,
            'allow_external' => false,
            'top_k' => 3,
            'embedding_model' => 'legacy-embed-old-model',
            'embedding_dim' => 768,
            'answer' => 'Khoảng vân i = lambda D / a [1].',
            'citations_json' => json_encode([['ma_tai_lieu' => $driftDocId]]),
            'provenance_json' => json_encode([['chunk_id' => 999, 'ma_tai_lieu' => $driftDocId, 'rag_version' => 1]]),
            'source_tier' => 'internal_rag',
            'grounded' => true,
            'is_idk' => false,
            'hit_count' => 1,
            'expires_at' => now()->addHours(12),
        ]);

        // 1. Giả lập queue bất đồng bộ để kiểm chứng Concurrency Lock (`409 RAG_REINDEX_ALREADY_RUNNING`)
        $prevQueue = Queue::getFacadeRoot();
        Queue::fake();
        try {
            $first = $this->request(
                'POST',
                '/api/ai/observability/reindex',
                [],
                ['mode' => 'mismatched_only'],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(202, $first['status'], json_encode($first['body']));
            $this->assertTrue((bool)($first['body']['queued'] ?? false));
            $runUuid = (string)($first['body']['run']['runUuid'] ?? '');
            $this->assertNotSame('', $runUuid);
            $this->createdRunUuids[] = $runUuid;

            Queue::assertPushed(ReindexRagBatchJob::class, static fn(ReindexRagBatchJob $job): bool => $job->runUuid === $runUuid);

            // Gửi yêu cầu kích hoạt thứ 2 khi lượt 1 đang `queued` -> PostgreSQL unique partial index chặn 409!
            $second = $this->request(
                'POST',
                '/api/ai/observability/reindex',
                [],
                ['mode' => 'all'],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(409, $second['status']);
            $this->assertSame('RAG_REINDEX_ALREADY_RUNNING', $second['body']['code'] ?? null);

            // Kiểm tra Audit Log đã ghi `AI_RAG_REINDEX_TRIGGERED`
            $auditExists = $db->table('audit_logs')
                ->where('actor_id', $this->qtv['accountId'])
                ->where('action', 'AI_RAG_REINDEX_TRIGGERED')
                ->exists();
            $this->assertTrue($auditExists);

            // 2. Chạy thực thi `ReindexRagBatchJob::handle()` cuốn chiếu thật trên PostgreSQL 17
            (new ReindexRagBatchJob($runUuid))->handle();

            // Kiểm tra tiến độ qua `GET /api/ai/observability/reindex/{runUuid}`
            $statusRes = $this->request(
                'GET',
                "/api/ai/observability/reindex/{$runUuid}",
                [],
                [],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(200, $statusRes['status']);
            $run = $statusRes['body']['run'];
            $this->assertSame('completed', $run['status']);
            $this->assertSame(100, $run['progressPercent']);
            $this->assertGreaterThanOrEqual(1, (int)$run['succeededDocs']);
            $this->assertTrue((bool)$run['cacheCleared']);

            // Kiểm tra tài liệu lệch model đã được cập nhật sang model hiện hành & semantic cache cũ đã tự động xóa
            $newModels = $db->table('tai_lieu_tri_thuc_doan')
                ->where('ma_tai_lieu', $driftDocId)
                ->pluck('embedding_model')
                ->all();
            $this->assertNotEmpty($newModels);
            $this->assertNotContains('legacy-embed-old-model', $newModels);
            $this->assertSame(
                0,
                $db->table('rag_semantic_cache')->where('query_hash', $staleHash)->count(),
                'Stale semantic cache entry must be invalidated automatically after reindex completion'
            );

            // 3. Kiểm tra nút Xóa Cache thủ công + Audit Log `AI_SEMANTIC_CACHE_CLEAR`
            $clearRes = $this->request(
                'POST',
                '/api/ai/observability/cache/clear',
                [],
                ['scope' => 'mismatched_model'],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(200, $clearRes['status']);
            $this->assertTrue((bool)($clearRes['body']['ok'] ?? false));
            $clearAudit = $db->table('audit_logs')
                ->where('actor_id', $this->qtv['accountId'])
                ->where('action', 'AI_SEMANTIC_CACHE_CLEAR')
                ->exists();
            $this->assertTrue($clearAudit);
        } finally {
            Queue::swap($prevQueue);
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }
}
