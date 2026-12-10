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
     * @param array<string, mixed>|null $traceMetadata Optional standardized metadata (used by System module).
     */
    public function record(
        ?string $actorId,
        string $action,
        ?string $targetId = null,
        array|object $details = [],
        ?array $traceMetadata = null
    ): void {
        $payload = is_array($details) ? $details : get_object_vars($details);
        if ($traceMetadata !== null) {
            foreach (['result', 'reason', 'request_id'] as $metaKey) {
                if (array_key_exists($metaKey, $traceMetadata) && $traceMetadata[$metaKey] !== null && $traceMetadata[$metaKey] !== '') {
                    $payload[$metaKey] = $traceMetadata[$metaKey];
                }
            }
        }

        $sanitized = self::sanitizeDetails($payload);
        $json = empty($sanitized) ? '{}' : (json_encode($sanitized, JSON_UNESCAPED_UNICODE) ?: '{}');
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

    /**
     * Strip sensitive credential keys (password, token, secret) recursively before persisting audit details.
     *
     * @param array<mixed> $data
     * @return array<mixed>
     */
    private static function sanitizeDetails(array $data): array
    {
        $clean = [];
        foreach ($data as $key => $value) {
            if (is_string($key) && preg_match('/password|token|secret/i', $key) === 1) {
                continue;
            }
            if (is_array($value)) {
                $clean[$key] = self::sanitizeDetails($value);
            } elseif (is_object($value)) {
                $clean[$key] = self::sanitizeDetails(get_object_vars($value));
            } else {
                $clean[$key] = $value;
            }
        }
        return $clean;
    }
}
