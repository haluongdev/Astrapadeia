<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Cms\Repositories\AssetRepository;
use Scholyx\Modules\Cms\Repositories\CmsRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Validation\Guards;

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
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public function list(string $kind, array $filters = [], ?string $id = null): array
    {
        $repo = new CmsRepository(DatabaseConnection::getInstance());
        if ($kind === 'lessons') {
            return $repo->lessons($filters, $id);
        }
        return ['items' => $repo->listByKind($kind)];
    }

    /**
     * @param array<string, mixed> $document
     * @return array{ok: bool, id: string}
     */
    public function upsert(
        ?string $actorId,
        string $kind,
        string $id,
        array $document,
        bool $syncLessonRag = true,
        bool $fromRevisionPublish = false
    ): array {
        if ($kind === 'questions') {
            throw new BadRequestException(
                'API legacy /api/cms/questions không hỗ trợ ghi trực tiếp. Vui lòng sử dụng /api/cms/qtnd/questions.',
                'LEGACY_ENDPOINT_DEPRECATED'
            );
        }

        $expectedVersion = $kind === 'lessons' ? ($document['expectedVersion'] ?? null) : null;
        if ($kind === 'lessons') {
            unset($document['expectedVersion'], $document['version']);
        }
        if ($expectedVersion !== null && (!is_int($expectedVersion) || $expectedVersion < 0)) {
            throw new BadRequestException('Phiên bản bài giảng không hợp lệ');
        }

        $hasLinks = $kind === 'lessons' && array_key_exists('assetLinks', $document);
        $links = $hasLinks ? $document['assetLinks'] : null;
        if ($hasLinks) {
            unset($document['assetLinks']);
        }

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

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $kind, $id, $document, $payloadJson, $hasLinks, $links, $expectedVersion, $fromRevisionPublish): void {
            $repo = new CmsRepository($pdo);
            if ($kind === 'lessons') {
                $repo->syncToDomainTables($kind, $id, $document, $actorId, !$hasLinks, $expectedVersion, $fromRevisionPublish);
                $repo->mergeLessonDocument($id, $payloadJson, $actorId);
                if ($hasLinks) {
                    AssetRepository::saveLinks('bai_giang', $id, ['items' => $links], bumpLessonVersion: false);
                }
            } else {
                $repo->upsertDocument($kind, $id, $payloadJson, $actorId);
                $repo->syncToDomainTables($kind, $id, $document, $actorId);
            }
            (new AuditLogRepository($pdo))->record($actorId, 'CMS_UPSERT', "{$kind}:{$id}", ['kind' => $kind]);
        });

        // Preserve Astrapadeia's automatic RAG vector indexing for approved knowledge docs.
        if ($kind === 'rag' && (($document['status'] ?? null) === 'approved' || ($document['da_duyet'] ?? null) === true)) {
            try {
                (new AIService())->indexRagDocument($id);
            } catch (\Throwable) {
                // Non-fatal: document is saved; indexing can be retried via QTND CMS
            }
        }

        // Đồng bộ một chiều bài giảng vào kho RAG (ngoài DB transaction, non-fatal).
        // Khi gọi lồng từ LessonRevisionService::publish(), cờ $syncLessonRag=false tránh double-sync trước khi lưu keyPoints.
        if ($kind === 'lessons' && $syncLessonRag) {
            try {
                (new LessonRagSyncService())->syncLesson($id, $actorId, triggerIndexing: true);
            } catch (\Throwable) {
                // Non-fatal: xuất bản/cập nhật bài giảng không bao giờ bị lỗi do AI service
            }
        }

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

        $result = UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $kind, $id): array {
            $deleted = (new CmsRepository($pdo))->deleteDocument($kind, $id);
            (new AuditLogRepository($pdo))->record($actorId, 'CMS_DELETE', "{$kind}:{$id}", [
                'kind' => $kind,
                'deleted' => $deleted,
            ]);
            return ['ok' => true, 'deleted' => $deleted];
        });

        if ($kind === 'lessons') {
            try {
                (new LessonRagSyncService())->syncLesson($id, $actorId, triggerIndexing: false);
            } catch (\Throwable) {
                // Non-fatal
            }
        }

        return $result;
    }
}
