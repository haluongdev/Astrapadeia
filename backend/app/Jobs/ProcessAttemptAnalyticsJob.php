<?php

declare(strict_types=1);

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Scholyx\Modules\Progress\Services\ProgressService;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * Asynchronous / Queueable Job for post-attempt mastery analytics and audit recording.
 * Compatible with `sync`, `database`, and `redis` (Horizon) queue drivers.
 */
final class ProcessAttemptAnalyticsJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;
    public int $backoff = 5;

    public function __construct(
        public readonly string $accountId,
        public readonly string $attemptId,
        public readonly string $activityType = 'thi_thu',
        public readonly int $durationSeconds = 0
    ) {
    }

    public function handle(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $progress = new ProgressService();
        $progress->recordActivity($this->accountId, $this->activityType, max(0, $this->durationSeconds));

        (new AuditLogRepository($pdo))->record($this->accountId, 'QUEUE_ATTEMPT_ANALYTICS_PROCESSED', $this->attemptId, [
            'activityType' => $this->activityType,
            'durationSeconds' => $this->durationSeconds,
        ]);
    }
}
