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
 * IndexRagDocumentJob — Hàng đợi bất đồng bộ lập chỉ mục tài liệu RAG (PDF/DOCX/PPTX/TXT/CSV & Bài giảng đồng bộ).
 *
 * - Tương thích cả `QUEUE_CONNECTION=database` (async worker) lẫn `QUEUE_CONNECTION=sync`.
 * - Retry tối đa 3 lần với backoff [15s, 60s, 180s] và timeout 180s (tránh timeout HTTP với PDF/OCR lớn).
 * - Bảo vệ phiên bản nghiêm ngặt: nếu tài liệu đã tăng `rag_version > expectedVersion` hoặc đã chuyển sang
 *   `revoked`/`archived` lúc worker lấy job ra chạy, job kết thúc êm ái (no-op) — TUYỆT ĐỐI KHÔNG ghi đè
 *   hoặc chuyển `rag_job_state` thành `failed`.
 */
final class IndexRagDocumentJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;
    public int $timeout = 180;

    public function __construct(
        public readonly string $docId,
        public readonly int $expectedVersion
    ) {
    }

    /**
     * @return list<int>
     */
    public function backoff(): array
    {
        return [15, 60, 180];
    }

    public function handle(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $doc = $repo->findRagDocument($this->docId);

        if ($doc === null) {
            return;
        }

        $currentVersion = (int) ($doc['rag_version'] ?? 0);
        $status = (string) ($doc['trang_thai'] ?? '');

        // Bảo vệ phiên bản & trạng thái: tài liệu đã có phiên bản mới hơn hoặc đã thu hồi/lưu trữ -> no-op êm ái
        if ($currentVersion !== $this->expectedVersion || in_array($status, ['revoked', 'archived'], true)) {
            return;
        }

        try {
            (new AIService())->runRagIndexingNow($this->docId, $this->expectedVersion);
        } catch (AppError $e) {
            // Nếu tài liệu bị đổi phiên bản ngay trong lúc đang lập chỉ mục (409) -> kết thúc êm ái, không retry hay đánh dấu failed
            if ($e->errorCode === 'RAG_VERSION_CONFLICT' || $e->statusCode === 409) {
                return;
            }
            throw $e;
        }
    }

    public function failed(Throwable $exception): void
    {
        try {
            $pdo = DatabaseConnection::getInstance();
            $repo = new AIRepository($pdo);
            // Chỉ đánh dấu `failed` khi ĐÚNG phiên bản hiện tại và tài liệu chưa bị thu hồi/lưu trữ
            $repo->markRagJobState($this->docId, 'failed', $this->expectedVersion);
        } catch (Throwable $e) {
            Log::warning('Failed to update rag_job_state=failed after job failure.', [
                'docId' => $this->docId,
                'expectedVersion' => $this->expectedVersion,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
