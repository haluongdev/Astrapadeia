<?php

declare(strict_types=1);

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\AppError;
use Throwable;

/**
 * ReindexRagBatchJob — Lập chỉ mục lại cuốn chiếu từng tài liệu (Rolling Auto-Reindex) khi đổi Embedding Model.
 *
 * - KHÔNG xóa sạch kho `tai_lieu_tri_thuc_doan` trước khi chạy -> học sinh vẫn tra cứu bình thường suốt quá trình reindex.
 * - Cập nhật tiến độ (`processed_docs`, `succeeded_docs`, `failed_docs`, `skipped_docs`, `heartbeat_at`) sau từng tài liệu.
 * - Lỗi ở 1 tài liệu được ghi nhận vào `errors_json` nhưng KHÔNG làm gián đoạn các tài liệu còn lại.
 * - Tự động xóa Semantic Cache cũ (`rag_semantic_cache` + Python cache) khi hoàn tất lô.
 */
final class ReindexRagBatchJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 1;
    public int $timeout = 1800;

    public function __construct(
        public readonly string $runUuid
    ) {
    }

    public function handle(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $run = $repo->findReindexRunByUuid($this->runUuid);

        if ($run === null) {
            return;
        }
        if (!in_array((string) ($run['status'] ?? ''), ['queued', 'running'], true)) {
            return;
        }

        $repo->markReindexRunRunning($this->runUuid);

        $docIds = is_array($run['docIds'] ?? null) ? $run['docIds'] : [];
        $mode = (string) ($run['mode'] ?? 'mismatched_only');
        $targetModel = (string) ($run['targetEmbeddingModel'] ?? '');

        $processed = 0;
        $succeeded = 0;
        $failed = 0;
        $skipped = 0;
        $errors = [];
        $reindexedDocIds = [];

        $service = app(AIService::class);

        foreach ($docIds as $rawDocId) {
            $docId = trim((string) $rawDocId);
            if ($docId === '') {
                continue;
            }

            $doc = $repo->findRagDocument($docId);
            if (
                $doc === null
                || !(bool) ($doc['da_duyet'] ?? false)
                || (string) ($doc['trang_thai'] ?? '') !== 'approved'
            ) {
                $processed++;
                $skipped++;
                $repo->updateReindexRunProgress($this->runUuid, $processed, $succeeded, $failed, $skipped, $errors);
                continue;
            }

            $docVersion = (int) ($doc['rag_version'] ?? 1);
            try {
                $service->runRagIndexingNow($docId, $docVersion);
                $succeeded++;
                $reindexedDocIds[] = $docId;
            } catch (AppError $e) {
                if ($e->errorCode === 'RAG_VERSION_CONFLICT' || $e->statusCode === 409) {
                    $skipped++;
                } else {
                    $failed++;
                    if (count($errors) < 50) {
                        $errors[] = [
                            'docId' => $docId,
                            'title' => (string) ($doc['ten_tai_lieu'] ?? $docId),
                            'error' => mb_substr($e->getMessage(), 0, 300, 'UTF-8'),
                        ];
                    }
                }
            } catch (Throwable $e) {
                $failed++;
                if (count($errors) < 50) {
                    $errors[] = [
                        'docId' => $docId,
                        'title' => (string) ($doc['ten_tai_lieu'] ?? $docId),
                        'error' => mb_substr($e->getMessage(), 0, 300, 'UTF-8'),
                    ];
                }
            }

            $processed++;
            $repo->updateReindexRunProgress($this->runUuid, $processed, $succeeded, $failed, $skipped, $errors);
        }

        // Tự động vô hiệu hóa Semantic Cache cũ sau khi hoàn tất lô reindex
        $cacheCleared = false;
        try {
            $cacheScope = $mode === 'all' ? 'all' : 'mismatched_model';
            $repo->clearSemanticCache(
                $cacheScope,
                $targetModel !== '' ? $targetModel : null,
                $cacheScope === 'all' ? null : $reindexedDocIds
            );
            if (AIService::isPythonAiConfigured()) {
                AIService::callPythonAiService('/index/cache/clear', [
                    'scope' => $cacheScope,
                    'doc_ids' => $cacheScope === 'all' ? null : $reindexedDocIds,
                ], 5);
            }
            $cacheCleared = true;
        } catch (Throwable $e) {
            Log::warning('Fail-safe semantic cache clear after reindex run failed.', [
                'runUuid' => $this->runUuid,
                'error' => $e->getMessage(),
            ]);
        }

        $finalStatus = ($succeeded === 0 && $failed > 0 && $processed > 0) ? 'failed' : 'completed';
        $repo->finishReindexRun(
            $this->runUuid,
            $finalStatus,
            $processed,
            $succeeded,
            $failed,
            $skipped,
            $errors,
            $cacheCleared
        );
    }

    public function failed(Throwable $exception): void
    {
        try {
            $repo = new AIRepository(DatabaseConnection::getInstance());
            $run = $repo->findReindexRunByUuid($this->runUuid);
            if ($run !== null && in_array((string) ($run['status'] ?? ''), ['queued', 'running'], true)) {
                $errors = is_array($run['errors'] ?? null) ? $run['errors'] : [];
                $errors[] = [
                    'docId' => '_batch_',
                    'title' => 'Lỗi hệ thống hàng đợi',
                    'error' => mb_substr($exception->getMessage(), 0, 300, 'UTF-8'),
                ];
                $repo->finishReindexRun(
                    $this->runUuid,
                    'failed',
                    (int) ($run['processedDocs'] ?? 0),
                    (int) ($run['succeededDocs'] ?? 0),
                    (int) ($run['failedDocs'] ?? 0) + 1,
                    (int) ($run['skippedDocs'] ?? 0),
                    array_slice($errors, 0, 50),
                    false
                );
            }
        } catch (Throwable $e) {
            Log::warning('Failed to mark rag_reindex_runs as failed.', [
                'runUuid' => $this->runUuid,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
