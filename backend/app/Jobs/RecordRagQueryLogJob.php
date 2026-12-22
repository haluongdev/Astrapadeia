<?php

declare(strict_types=1);

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Throwable;

/**
 * RecordRagQueryLogJob — Job ghi nhật ký `rag_query_logs` bất đồng bộ tùy chọn khi `RAG_LOG_ASYNC=true`.
 * Fail-safe hoàn toàn: mọi lỗi ghi log đều được nuốt và ghi warning, không ảnh hưởng trải nghiệm học sinh.
 */
final class RecordRagQueryLogJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 2;
    public int $timeout = 15;

    /**
     * @param array<string, mixed> $entry
     */
    public function __construct(public readonly array $entry)
    {
    }

    public function handle(): void
    {
        try {
            $repo = new AIRepository(DatabaseConnection::getInstance());
            $repo->insertRagQueryLog($this->entry);
        } catch (Throwable $e) {
            Log::warning('Async RecordRagQueryLogJob failed safely.', [
                'aiMessageId' => $this->entry['ma_tin_nhan_ai'] ?? null,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
