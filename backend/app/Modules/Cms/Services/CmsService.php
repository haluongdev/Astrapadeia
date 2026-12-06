<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Cms\Repositories\CmsRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Validation\Guards;
use Scholyx\Shared\Validation\MathContent;

/**
 * CmsService — Business logic for QTND Content Management System (`lessons`, `questions`, `exams`, `rag`).
 */
final class CmsService
{
    public const CMS_KIND_PERMISSIONS = [
        'lessons' => 'cms.lessons',
        'questions' => 'cms.questions',
        'exams' => 'cms.questions',
        'rag' => 'cms.rag',
    ];

    public const MAX_DOCUMENT_BYTES = 200_000;

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function list(string $kind): array
    {
        $items = (new CmsRepository(DatabaseConnection::getInstance()))->listByKind($kind);
        return ['items' => $items];
    }

    /**
     * @param array<string, mixed> $document
     * @return array{ok: bool, id: string}
     */
    public function upsert(string $actorId, string $kind, string $id, array $document): array
    {
        $payloadJson = json_encode($document, JSON_UNESCAPED_UNICODE);
        if (
            !ScholyxFormat::matches($id, ScholyxFormat::CMS_ID)
            || !Guards::isPlainObject($document)
            || ($document['id'] ?? null) !== $id
            || trim((string)($document['title'] ?? $document['content'] ?? '')) === ''
            || $payloadJson === false
            || strlen($payloadJson) > self::MAX_DOCUMENT_BYTES
        ) {
            throw new BadRequestException('CMS document invalid or too large');
        }

        $subject = $document['subjectId'] ?? $document['ma_mon'] ?? null;
        $math = MathContent::document($kind, $document, in_array($subject, ['TOAN', 'toan'], true));
        if ($math['issues']) {
            $field = array_key_first($math['issues']);
            throw new BadRequestException(
                'Kiểm tra lại trường ' . $field . ': ' . $math['issues'][$field][0],
                'MATH_CONTENT_REVIEW_REQUIRED',
                ['fields' => $math['issues']]
            );
        }
        $document = $math['after'];
        $payloadJson = json_encode($document, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        if (strlen($payloadJson) > self::MAX_DOCUMENT_BYTES) {
            throw new BadRequestException('CMS document too large after normalization');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $kind, $id, $document, $payloadJson, $math): void {
            $repo = new CmsRepository($pdo);
            $repo->upsertDocument($kind, $id, $payloadJson, $actorId);
            $repo->syncToDomainTables($kind, $id, $document, $actorId);
            (new AuditLogRepository($pdo))->record($actorId, 'CMS_UPSERT', "{$kind}:{$id}", [
                'kind' => $kind,
                'mathNormalizedPaths' => array_column($math['changes'], 'path'),
            ]);
        });

        return ['ok' => true, 'id' => $id];
    }

    /**
     * @return array{ok: bool, deleted: int}
     */
    public function remove(string $actorId, string $kind, string $id): array
    {
        if (!ScholyxFormat::matches($id, ScholyxFormat::CMS_ID)) {
            throw new BadRequestException('Invalid CMS id');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $kind, $id): array {
            $deleted = (new CmsRepository($pdo))->deleteDocument($kind, $id);
            (new AuditLogRepository($pdo))->record($actorId, 'CMS_DELETE', "{$kind}:{$id}", [
                'kind' => $kind,
                'deleted' => $deleted,
            ]);
            return ['ok' => true, 'deleted' => $deleted];
        });
    }
}
