<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Scholyx\Shared\Database\DatabaseConnection;

Artisan::command('scholyx:health', function (): void {
    $db = DatabaseConnection::checkHealth();
    $this->info('Scholyx Laravel 13 Backend Health:');
    $this->line(' - PHP Version: ' . PHP_VERSION);
    $this->line(' - Laravel Version: ' . app()->version());
    $this->line(' - PostgreSQL Connected: ' . (($db['connected'] ?? false) ? 'YES' : 'NO'));
    $this->line(' - Latency: ' . ($db['latencyMs'] ?? 0) . 'ms');
})->purpose('Check Scholyx Laravel 13 & PostgreSQL health');

Artisan::command('scholyx:cms-audit-legacy', function (): void {
    $db = \Illuminate\Support\Facades\DB::connection('pgsql');
    $report = (array) $db->selectOne(<<<'SQL'
        SELECT count(b.ma_bai_giang) AS lessons,
            count(*) FILTER (WHERE b.ma_bai_giang IS NOT NULL AND doc.content_id IS NULL) AS lessons_without_cms_json,
            count(*) FILTER (WHERE b.ma_bai_giang IS NULL AND doc.content_id IS NOT NULL) AS cms_json_without_lesson,
            count(*) FILTER (WHERE b.tep_dinh_kem <> '[]'::jsonb) AS lessons_with_legacy_json,
            count(*) FILTER (WHERE b.ma_bai_giang IS NOT NULL AND doc.content_id IS NOT NULL AND
                ((jsonb_exists(doc.payload, 'title') AND doc.payload->>'title' IS DISTINCT FROM b.tieu_de) OR
                 (jsonb_exists(doc.payload, 'content') AND doc.payload->>'content' IS DISTINCT FROM b.noi_dung) OR
                 (jsonb_exists(doc.payload, 'status') AND doc.payload->>'status' IS DISTINCT FROM b.trang_thai))) AS canonically_different
        FROM bai_giang b FULL JOIN (SELECT content_id, payload FROM cms_documents WHERE kind = 'lessons') doc ON doc.content_id = b.ma_bai_giang
        SQL);
    $report['asset_migration'] = (new \Scholyx\Modules\Cms\Services\LegacyLessonAssetMigrator($db))->audit();
    $this->line(json_encode($report, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
})->purpose('Read-only: inventory lesson JSON and CMS asset migration coverage');

Artisan::command('scholyx:cms-migrate-legacy-assets {--dry-run : Preview migration counts without writing to PostgreSQL}', function (): void {
    $dryRun = (bool) $this->option('dry-run');
    $db = \Illuminate\Support\Facades\DB::connection('pgsql');
    $summary = (new \Scholyx\Modules\Cms\Services\LegacyLessonAssetMigrator($db))->migrate($dryRun);
    $this->line(json_encode($summary, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
})->purpose('Idempotently migrate legacy bai_giang.tep_dinh_kem resources into cms_assets and bai_giang_tai_nguyen');

Artisan::command('scholyx:cms-prune-video-versions {--apply : Actually remove expired versions}', function (): void {
    $db = \Illuminate\Support\Facades\DB::connection('pgsql');
    // Allow in-flight HTTP responses a full additional day after URLs expire.
    $expired = $db->table('cms_video_versions')->where('expires_at', '<', now()->subDay());
    if (!$this->option('apply')) {
        $this->info('Retired versions eligible for cleanup: ' . $expired->count());
        return;
    }
    $removed = 0;
    $expired->orderBy('id')->chunkById(100, function ($rows) use ($db, &$removed): void {
        foreach ($rows as $row) {
            if (!preg_match('~\Avideos/[0-9a-f-]{36}\.(?:mp4|webm)\z~', (string) $row->duong_dan)) {
                $this->warn('Skipped unexpected storage path for version ' . $row->id);
                continue;
            }
            $diskName = (string) ($row->storage_disk ?? \Scholyx\Modules\Cms\Services\CmsStorage::PRIVATE);
            if (\Scholyx\Modules\Cms\Services\CmsStorage::deleteSafely((string) $row->duong_dan, $diskName)) {
                $removed += $db->table('cms_video_versions')->where('id', $row->id)->delete();
            }
        }
    });
    $this->info('Retired versions removed: ' . $removed);
})->purpose('Clean up expired, no-longer-addressable video versions');
