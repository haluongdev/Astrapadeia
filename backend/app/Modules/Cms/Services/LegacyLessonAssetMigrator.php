<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * LegacyLessonAssetMigrator — Idempotent, non-destructive migrator that transfers
 * legacy lesson media/file attachments from `bai_giang.tep_dinh_kem` (JSONB)
 * into the canonical `cms_assets` + `bai_giang_tai_nguyen` tables without creating
 * duplicates or mutating existing published lesson content.
 */
final class LegacyLessonAssetMigrator
{
    private const UUID_NAMESPACE = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';

    public function __construct(private readonly ?Connection $db = null)
    {
    }

    /**
     * Read-only inventory comparing `bai_giang.tep_dinh_kem` with `cms_assets` and `bai_giang_tai_nguyen`.
     *
     * @return array<string, mixed>
     */
    public function audit(): array
    {
        $db = $this->connection();
        $hasCmsAssets = $this->tableExists($db, 'cms_assets') && $this->tableExists($db, 'bai_giang_tai_nguyen');
        $hasLegacyColumn = $this->columnExists($db, 'bai_giang', 'tep_dinh_kem');

        $totalLessons = (int) $db->table('bai_giang')->count();
        $cmsAssetsTotal = $hasCmsAssets ? (int) $db->table('cms_assets')->count() : 0;
        $lessonLinksTotal = $hasCmsAssets ? (int) $db->table('bai_giang_tai_nguyen')->count() : 0;
        $lessonsWithCmsAssets = $hasCmsAssets
            ? (int) $db->table('bai_giang_tai_nguyen')->distinct()->count('bai_giang_id')
            : 0;

        if (!$hasLegacyColumn) {
            return [
                'total_lessons' => $totalLessons,
                'lessons_with_legacy_json' => 0,
                'cms_assets_total' => $cmsAssetsTotal,
                'lesson_links_total' => $lessonLinksTotal,
                'lessons_with_cms_assets' => $lessonsWithCmsAssets,
                'legacy_media_entries' => 0,
                'legacy_media_linked' => 0,
                'legacy_media_missing' => 0,
                'legacy_formulas_entries' => 0,
                'unmigratable_entries' => 0,
            ];
        }

        $plan = $this->migrate(dryRun: true);

        return [
            'total_lessons' => $totalLessons,
            'lessons_with_legacy_json' => $plan['lessons_scanned'],
            'cms_assets_total' => $cmsAssetsTotal,
            'lesson_links_total' => $lessonLinksTotal,
            'lessons_with_cms_assets' => $lessonsWithCmsAssets,
            'legacy_media_entries' => $plan['links_created'] + $plan['links_existing'],
            'legacy_media_linked' => $plan['links_existing'],
            'legacy_media_missing' => $plan['links_created'],
            'assets_to_create' => $plan['assets_created'],
            'assets_to_reuse' => $plan['assets_reused'],
            'legacy_formulas_entries' => $plan['formulas_entries_skipped'],
            'unmigratable_entries' => $plan['unmigratable_entries'],
        ];
    }

    /**
     * Migrates legacy `bai_giang.tep_dinh_kem` media/file entries into `cms_assets` + `bai_giang_tai_nguyen`.
     * Safe to re-run: deduplicates by YouTube `video_id`, `cms_assets.id`, or `cms_assets.duong_dan`,
     * and never overwrites existing links or modifies `bai_giang.tep_dinh_kem`.
     *
     * @return array{
     *   dry_run: bool,
     *   lessons_scanned: int,
     *   assets_created: int,
     *   assets_reused: int,
     *   links_created: int,
     *   links_existing: int,
     *   formulas_entries_skipped: int,
     *   unmigratable_entries: int,
     *   unmigratable_samples: array<int, array<string, mixed>>
     * }
     */
    public function migrate(bool $dryRun = false): array
    {
        $db = $this->connection();
        if (
            !$this->tableExists($db, 'bai_giang')
            || !$this->tableExists($db, 'cms_assets')
            || !$this->tableExists($db, 'bai_giang_tai_nguyen')
            || !$this->columnExists($db, 'bai_giang', 'tep_dinh_kem')
        ) {
            return $this->emptyResult($dryRun);
        }

        $runner = function () use ($db, $dryRun): array {
            $result = $this->emptyResult($dryRun);

            // Preload existing CMS assets and lesson links for deterministic deduplication.
            /** @var array<string, string> $youtubeAssetsByVideoId */
            $youtubeAssetsByVideoId = [];
            /** @var array<string, string> $assetsByPath */
            $assetsByPath = [];
            /** @var array<string, array{id: string, loai_tai_nguyen: string}> $assetsById */
            $assetsById = [];

            $existingAssets = $db->table('cms_assets')
                ->orderByRaw("CASE WHEN trang_thai = 'active' THEN 0 ELSE 1 END")
                ->orderBy('created_at')
                ->orderBy('id')
                ->get(['id', 'loai_tai_nguyen', 'nguon_tai_nguyen', 'video_id', 'duong_dan']);

            foreach ($existingAssets as $asset) {
                $id = strtolower((string) $asset->id);
                $assetsById[$id] = [
                    'id' => $id,
                    'loai_tai_nguyen' => (string) $asset->loai_tai_nguyen,
                ];
                if ($asset->nguon_tai_nguyen === 'youtube' && is_string($asset->video_id) && $asset->video_id !== '') {
                    $youtubeAssetsByVideoId[$asset->video_id] ??= $id;
                }
                if (is_string($asset->duong_dan) && $asset->duong_dan !== '') {
                    $assetsByPath[$asset->duong_dan] ??= $id;
                }
            }

            /** @var array<string, array<string, true>> $existingLinks */
            $existingLinks = [];
            /** @var array<string, int> $nextOrderByLesson */
            $nextOrderByLesson = [];

            foreach ($db->table('bai_giang_tai_nguyen')->get(['bai_giang_id', 'tai_nguyen_id', 'thu_tu']) as $link) {
                $lessonId = (string) $link->bai_giang_id;
                $assetId = strtolower((string) $link->tai_nguyen_id);
                $existingLinks[$lessonId][$assetId] = true;
                $nextOrderByLesson[$lessonId] = max($nextOrderByLesson[$lessonId] ?? 0, ((int) $link->thu_tu) + 1);
            }

            $lessons = $db->table('bai_giang')
                ->whereNotNull('tep_dinh_kem')
                ->whereRaw("jsonb_typeof(tep_dinh_kem) = 'array'")
                ->whereRaw('jsonb_array_length(tep_dinh_kem) > 0')
                ->orderBy('ma_bai_giang')
                ->get(['ma_bai_giang', 'tieu_de', 'tep_dinh_kem', 'created_by', 'updated_by']);

            foreach ($lessons as $lesson) {
                $lessonId = (string) $lesson->ma_bai_giang;
                $lessonTitle = trim((string) ($lesson->tieu_de ?? $lessonId));
                $uploaderId = $this->resolveUploaderId($db, $lesson->updated_by ?? $lesson->created_by ?? null);
                $entries = DatabaseConnection::decodeJson($lesson->tep_dinh_kem, []);
                if (!is_array($entries) || $entries === []) {
                    continue;
                }

                $result['lessons_scanned']++;

                foreach ($entries as $idx => $entry) {
                    if (!is_array($entry)) {
                        $this->recordUnmigratable($result, $lessonId, $idx, 'non_object_entry');
                        continue;
                    }

                    $entryType = strtolower(trim((string) ($entry['type'] ?? '')));

                    // Formulas are lesson knowledge content (already synced in CurriculumService / key points), not media assets.
                    if ($entryType === 'formulas') {
                        $result['formulas_entries_skipped']++;
                        continue;
                    }

                    // 1. YouTube video entry
                    $youtubeId = $this->extractYoutubeId($entry);
                    if ($youtubeId !== null) {
                        $assetId = $youtubeAssetsByVideoId[$youtubeId] ?? null;
                        if ($assetId !== null) {
                            $result['assets_reused']++;
                        } else {
                            $assetId = $this->allocateAssetId('youtube:' . $youtubeId, $assetsById);
                            $title = $this->truncateText(
                                trim((string) ($entry['title'] ?? '')) ?: $lessonTitle ?: ('Video bài giảng ' . $youtubeId),
                                200
                            );
                            $description = $this->buildVideoDescription($entry);
                            $sourceUrl = $this->buildYoutubeSourceUrl($entry, $youtubeId);

                            if (!$dryRun) {
                                $db->table('cms_assets')->insert([
                                    'id' => $assetId,
                                    'ten_tai_nguyen' => $title,
                                    'mo_ta' => $description,
                                    'loai_tai_nguyen' => 'video',
                                    'nguon_tai_nguyen' => 'youtube',
                                    'storage_disk' => CmsStorage::PRIVATE,
                                    'trang_thai' => 'active',
                                    'url_nguon' => $sourceUrl,
                                    'video_id' => $youtubeId,
                                    'dinh_dang' => 'youtube',
                                    'nguoi_tai_len' => $uploaderId,
                                ]);
                            }

                            $youtubeAssetsByVideoId[$youtubeId] = $assetId;
                            $assetsById[$assetId] = [
                                'id' => $assetId,
                                'loai_tai_nguyen' => 'video',
                            ];
                            $result['assets_created']++;
                        }

                        $this->ensureLessonLink(
                            $db,
                            $lessonId,
                            $assetId,
                            'video',
                            null,
                            $existingLinks,
                            $nextOrderByLesson,
                            $result,
                            $dryRun
                        );
                        continue;
                    }

                    // 2. Existing CMS asset referenced by UUID or storage path
                    $matched = $this->matchOrRegisterFileEntry(
                        $db,
                        $entry,
                        $lessonTitle,
                        $uploaderId,
                        $assetsById,
                        $assetsByPath,
                        $result,
                        $dryRun
                    );

                    if ($matched !== null) {
                        $this->ensureLessonLink(
                            $db,
                            $lessonId,
                            $matched['id'],
                            $matched['role'],
                            $matched['note'],
                            $existingLinks,
                            $nextOrderByLesson,
                            $result,
                            $dryRun
                        );
                        continue;
                    }

                    $this->recordUnmigratable($result, $lessonId, $idx, $entryType !== '' ? $entryType : 'unknown');
                }
            }

            return $result;
        };

        if ($dryRun || $db->transactionLevel() > 0) {
            return $runner();
        }

        return $db->transaction($runner);
    }

    /**
     * @param array<string, mixed> $entry
     */
    private function extractYoutubeId(array $entry): ?string
    {
        foreach (['watchUrl', 'embedUrl', 'videoUrl', 'url'] as $field) {
            $raw = $entry[$field] ?? null;
            if (!is_string($raw) || trim($raw) === '') {
                continue;
            }
            try {
                return AssetUpload::youtubeId(trim($raw));
            } catch (\Throwable) {
                // Continue checking fallback URL fields.
            }
        }

        $rawId = $entry['videoId'] ?? $entry['video_id'] ?? null;
        if (is_string($rawId) && preg_match('/\A[A-Za-z0-9_-]{11}\z/', trim($rawId))) {
            return trim($rawId);
        }

        return null;
    }

    /**
     * @param array<string, mixed> $entry
     */
    private function buildYoutubeSourceUrl(array $entry, string $videoId): string
    {
        $watchUrl = is_string($entry['watchUrl'] ?? null) ? trim($entry['watchUrl']) : '';
        if ($watchUrl !== '' && preg_match('#^https?://#i', $watchUrl)) {
            try {
                if (AssetUpload::youtubeId($watchUrl) === $videoId) {
                    return $watchUrl;
                }
            } catch (\Throwable) {
                // Fall back to canonical watch URL.
            }
        }

        $playlistId = null;
        foreach (['playlistUrl', 'embedUrl', 'watchUrl'] as $field) {
            $raw = $entry[$field] ?? null;
            if (!is_string($raw)) {
                continue;
            }
            $query = parse_url($raw, PHP_URL_QUERY);
            if (is_string($query)) {
                parse_str($query, $params);
                if (is_string($params['list'] ?? null) && preg_match('/\A[A-Za-z0-9_-]{8,128}\z/', $params['list'])) {
                    $playlistId = $params['list'];
                    break;
                }
            }
        }

        return $playlistId !== null
            ? 'https://www.youtube.com/watch?v=' . $videoId . '&list=' . $playlistId
            : 'https://www.youtube.com/watch?v=' . $videoId;
    }

    /**
     * @param array<string, mixed> $entry
     */
    private function buildVideoDescription(array $entry): ?string
    {
        $parts = [];
        $channel = is_string($entry['channel'] ?? null) ? trim($entry['channel']) : '';
        if ($channel !== '') {
            $parts[] = 'Kênh: ' . $channel;
        }
        $sourceDoc = is_string($entry['sourceDoc'] ?? null) ? trim($entry['sourceDoc']) : '';
        if ($sourceDoc !== '') {
            $parts[] = 'Nguồn: ' . $sourceDoc;
        }
        if ($parts === []) {
            return null;
        }
        return $this->truncateText(implode(' | ', $parts), 4000);
    }

    /**
     * @param array<string, mixed> $entry
     * @param array<string, array{id: string, loai_tai_nguyen: string}> $assetsById
     * @param array<string, string> $assetsByPath
     * @param array<string, mixed> $result
     * @return array{id: string, role: string, note: ?string}|null
     */
    private function matchOrRegisterFileEntry(
        Connection $db,
        array $entry,
        string $lessonTitle,
        ?string $uploaderId,
        array &$assetsById,
        array &$assetsByPath,
        array &$result,
        bool $dryRun,
    ): ?array {
        $note = is_string($entry['note'] ?? null) ? $this->truncateText(trim($entry['note']), 1000) : null;
        $note = $note !== '' ? $note : null;

        // Match existing CMS asset UUID directly.
        foreach (['assetId', 'tai_nguyen_id', 'id'] as $idField) {
            $candidate = $entry[$idField] ?? null;
            if (is_string($candidate) && Str::isUuid($candidate)) {
                $lower = strtolower($candidate);
                if (isset($assetsById[$lower])) {
                    $result['assets_reused']++;
                    return [
                        'id' => $lower,
                        'role' => $this->resolveLinkRole($entry, $assetsById[$lower]['loai_tai_nguyen']),
                        'note' => $note,
                    ];
                }
            }
        }

        // Match existing CMS asset or local private storage file by storage key (`duong_dan` / `path`).
        $rawPath = null;
        foreach (['duong_dan', 'path', 'storageKey', 'objectKey'] as $pathField) {
            if (is_string($entry[$pathField] ?? null) && trim($entry[$pathField]) !== '') {
                $rawPath = trim($entry[$pathField]);
                break;
            }
        }

        if ($rawPath === null) {
            return null;
        }

        if (isset($assetsByPath[$rawPath])) {
            $assetId = $assetsByPath[$rawPath];
            $result['assets_reused']++;
            return [
                'id' => $assetId,
                'role' => $this->resolveLinkRole($entry, $assetsById[$assetId]['loai_tai_nguyen']),
                'note' => $note,
            ];
        }

        if (!CmsStorage::validKey($rawPath)) {
            return null;
        }

        try {
            $disk = CmsStorage::disk(CmsStorage::PRIVATE);
            if (!CmsStorage::isLocalAdapter($disk) || !$disk->exists($rawPath)) {
                return null;
            }
            $absPath = $disk->path($rawPath);
            if (!is_file($absPath)) {
                return null;
            }
            $size = (int) filesize($absPath);
            if ($size <= 0) {
                return null;
            }
            $ext = strtolower(pathinfo($rawPath, PATHINFO_EXTENSION));
            $type = AssetUpload::typeForExtension($ext);
            $mime = AssetUpload::MIMES[$ext][0];
            $checksum = hash_file('sha256', $absPath) ?: null;
            $storedName = basename($rawPath);
            $originalName = AssetUpload::sanitizeOriginalFilename(
                is_string($entry['originalName'] ?? null) && trim($entry['originalName']) !== ''
                    ? $entry['originalName']
                    : (is_string($entry['name'] ?? null) && trim($entry['name']) !== '' ? $entry['name'] : $storedName),
                $storedName
            );
            $title = $this->truncateText(
                trim((string) ($entry['title'] ?? $entry['name'] ?? '')) ?: pathinfo($originalName, PATHINFO_FILENAME) ?: $lessonTitle,
                200
            );
            $assetId = $this->allocateAssetId('upload:' . $rawPath, $assetsById);

            if (!$dryRun) {
                $db->table('cms_assets')->insert([
                    'id' => $assetId,
                    'ten_tai_nguyen' => $title,
                    'mo_ta' => is_string($entry['description'] ?? null) ? $this->truncateText(trim($entry['description']), 4000) : null,
                    'loai_tai_nguyen' => $type,
                    'nguon_tai_nguyen' => 'upload',
                    'ten_file_goc' => $originalName,
                    'ten_file_luu_tru' => $storedName,
                    'duong_dan' => $rawPath,
                    'storage_disk' => CmsStorage::PRIVATE,
                    'checksum_sha256' => $checksum,
                    'trang_thai' => 'active',
                    'dinh_dang' => $ext,
                    'mime_type' => $mime,
                    'dung_luong' => $size,
                    'nguoi_tai_len' => $uploaderId,
                ]);
            }

            $assetsByPath[$rawPath] = $assetId;
            $assetsById[$assetId] = [
                'id' => $assetId,
                'loai_tai_nguyen' => $type,
            ];
            $result['assets_created']++;

            return [
                'id' => $assetId,
                'role' => $this->resolveLinkRole($entry, $type),
                'note' => $note,
            ];
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * @param array<string, mixed> $entry
     */
    private function resolveLinkRole(array $entry, string $assetType): string
    {
        $requested = strtolower(trim((string) ($entry['vai_tro'] ?? $entry['role'] ?? '')));
        if ($requested === 'attachment') {
            return 'attachment';
        }
        if ($requested === 'cover' && $assetType === 'image') {
            return 'cover';
        }
        if ($requested === $assetType) {
            return $assetType;
        }
        return in_array($assetType, ['document', 'image', 'video'], true) ? $assetType : 'attachment';
    }

    /**
     * @param array<string, array<string, true>> $existingLinks
     * @param array<string, int> $nextOrderByLesson
     * @param array<string, mixed> $result
     */
    private function ensureLessonLink(
        Connection $db,
        string $lessonId,
        string $assetId,
        string $role,
        ?string $note,
        array &$existingLinks,
        array &$nextOrderByLesson,
        array &$result,
        bool $dryRun,
    ): void {
        if (isset($existingLinks[$lessonId][$assetId])) {
            $result['links_existing']++;
            return;
        }

        $order = $nextOrderByLesson[$lessonId] ?? 0;
        if (!$dryRun) {
            $db->table('bai_giang_tai_nguyen')->insert([
                'bai_giang_id' => $lessonId,
                'tai_nguyen_id' => $assetId,
                'vai_tro' => $role,
                'thu_tu' => $order,
                'ghi_chu' => $note,
            ]);
        }

        $existingLinks[$lessonId][$assetId] = true;
        $nextOrderByLesson[$lessonId] = $order + 1;
        $result['links_created']++;
    }

    /**
     * @param array<string, array{id: string, loai_tai_nguyen: string}> $assetsById
     */
    private function allocateAssetId(string $seed, array $assetsById): string
    {
        $candidate = self::deterministicUuidV5('scholyx:cms_asset:' . $seed);
        if (!isset($assetsById[$candidate])) {
            return $candidate;
        }
        return Str::lower((string) Str::uuid());
    }

    public static function deterministicUuidV5(string $name): string
    {
        $nsHex = str_replace('-', '', self::UUID_NAMESPACE);
        $nsBin = hex2bin($nsHex);
        if ($nsBin === false) {
            return Str::lower((string) Str::uuid());
        }
        $hash = sha1($nsBin . $name, true);
        $bytes = substr($hash, 0, 16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x50); // Version 5
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80); // RFC 4122 variant
        $hex = bin2hex($bytes);
        return sprintf(
            '%s-%s-%s-%s-%s',
            substr($hex, 0, 8),
            substr($hex, 8, 4),
            substr($hex, 12, 4),
            substr($hex, 16, 4),
            substr($hex, 20, 12)
        );
    }

    private function resolveUploaderId(Connection $db, mixed $candidate): ?string
    {
        if (!is_string($candidate) || !Str::isUuid($candidate)) {
            return null;
        }
        return $db->table('accounts')->where('id', $candidate)->exists() ? $candidate : null;
    }

    private function truncateText(string $value, int $maxLength): string
    {
        if (mb_strlen($value, 'UTF-8') <= $maxLength) {
            return $value;
        }
        return mb_substr($value, 0, $maxLength, 'UTF-8');
    }

    /**
     * @param array<string, mixed> $result
     */
    private function recordUnmigratable(array &$result, string $lessonId, int $index, string $reason): void
    {
        $result['unmigratable_entries']++;
        if (count($result['unmigratable_samples']) < 20) {
            $result['unmigratable_samples'][] = [
                'lesson_id' => $lessonId,
                'index' => $index,
                'reason' => $reason,
            ];
        }
    }

    /**
     * @return array{
     *   dry_run: bool,
     *   lessons_scanned: int,
     *   assets_created: int,
     *   assets_reused: int,
     *   links_created: int,
     *   links_existing: int,
     *   formulas_entries_skipped: int,
     *   unmigratable_entries: int,
     *   unmigratable_samples: array<int, array<string, mixed>>
     * }
     */
    private function emptyResult(bool $dryRun): array
    {
        return [
            'dry_run' => $dryRun,
            'lessons_scanned' => 0,
            'assets_created' => 0,
            'assets_reused' => 0,
            'links_created' => 0,
            'links_existing' => 0,
            'formulas_entries_skipped' => 0,
            'unmigratable_entries' => 0,
            'unmigratable_samples' => [],
        ];
    }

    private function connection(): Connection
    {
        return $this->db ?? DB::connection('pgsql');
    }

    private function tableExists(Connection $db, string $table): bool
    {
        return (bool) ($db->selectOne('SELECT to_regclass(?) IS NOT NULL AS ok', ['public.' . $table], false)->ok ?? false);
    }

    private function columnExists(Connection $db, string $table, string $column): bool
    {
        return (bool) ($db->selectOne(
            "SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = ? AND column_name = ?
            ) AS ok",
            [$table, $column],
            false
        )->ok ?? false);
    }
}
