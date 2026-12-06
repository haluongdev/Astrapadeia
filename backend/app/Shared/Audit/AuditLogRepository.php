<?php

declare(strict_types=1);

namespace Scholyx\Shared\Audit;

use PDO;

/**
 * Append-only audit trail writing to `audit_logs`.
 */
final class AuditLogRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed>|object $details
     */
    public function record(?string $actorId, string $action, ?string $targetId = null, array|object $details = []): void
    {
        $json = empty($details) ? '{}' : (json_encode($details, JSON_UNESCAPED_UNICODE) ?: '{}');
        $stmt = $this->pdo->prepare(
            'INSERT INTO audit_logs(actor_id, action, target_id, details) VALUES (:actor_id, :action, :target_id, CAST(:details AS jsonb))'
        );
        $stmt->execute([
            ':actor_id' => $actorId,
            ':action' => $action,
            ':target_id' => $targetId,
            ':details' => $json,
        ]);
    }
}
