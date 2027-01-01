<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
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

Schedule::command('scholyx:cms-prune-video-versions --apply')
    ->dailyAt('03:00')
    ->withoutOverlapping();

Artisan::command('scholyx:cms-publish-scheduled {--dry-run : Liệt kê các bài giảng/đề thi đến hạn mà không ghi dữ liệu}', function (): void {
    $dryRun = (bool) $this->option('dry-run');
    $summary = (new \Scholyx\Modules\Cms\Services\ScheduledPublishService())->publishDue($dryRun);
    $this->line(json_encode($summary, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
})->purpose('Automatically publish scheduled CMS lessons, lesson revisions, and exams when due');

Schedule::command('scholyx:cms-publish-scheduled')
    ->everyMinute()
    ->withoutOverlapping();

Artisan::command('scholyx:vip-expire-due {--dry-run : Liệt kê số lượng thuê bao PRE quá hạn mà không cập nhật}', function (): void {
    $dryRun = (bool) $this->option('dry-run');
    $summary = \Scholyx\Modules\Billing\Services\VipEntitlementService::expireDueSubscriptions(
        DatabaseConnection::getInstance(),
        $dryRun
    );
    $this->line(json_encode($summary, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
})->purpose('Automatically mark overdue active PRE/VIP subscriptions in dang_ky_pre as expired');

Schedule::command('scholyx:vip-expire-due')
    ->everyFiveMinutes()
    ->withoutOverlapping();

Artisan::command('rag:pgvector-sync {--dim=768 : Target vector dimension (768/1536 -> vector, >2000 -> halfvec)}', function (): int {
    $dim = max(64, min(4000, (int) $this->option('dim')));
    $db = \Illuminate\Support\Facades\DB::connection('pgsql');

    $available = $db->selectOne("SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'vector'");
    if ($available === null) {
        $this->warn('Extension `vector` (pgvector) chưa được cài trên instance PostgreSQL hiện tại. Hệ thống tiếp tục chạy Dual-Mode (NumPy L2-norm fallback).');
        return 0;
    }

    $useHalfvec = $dim > 2000;
    $colType = $useHalfvec ? "halfvec({$dim})" : "vector({$dim})";
    $opsClass = $useHalfvec ? 'halfvec_cosine_ops' : 'vector_cosine_ops';

    $db->unprepared('CREATE EXTENSION IF NOT EXISTS vector;');

    $existingCol = $db->selectOne(
        "SELECT udt_name, format_type(a.atttypid, a.atttypmod) AS formatted_type
         FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN information_schema.columns ic
           ON ic.table_schema = n.nspname AND ic.table_name = c.relname AND ic.column_name = a.attname
         WHERE n.nspname = 'public' AND c.relname = 'tai_lieu_tri_thuc_doan' AND a.attname = 'embedding_vec'"
    );

    if ($existingCol === null) {
        $db->unprepared("ALTER TABLE tai_lieu_tri_thuc_doan ADD COLUMN embedding_vec {$colType};");
        $this->info("Đã tạo cột embedding_vec ({$colType}).");
    } else {
        $this->line("Cột embedding_vec đã tồn tại: {$existingCol->formatted_type}.");
        $colType = (string) $existingCol->formatted_type;
        $opsClass = str_starts_with($colType, 'halfvec') ? 'halfvec_cosine_ops' : 'vector_cosine_ops';
    }

    $db->unprepared(
        "CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_embedding_hnsw_idx
         ON tai_lieu_tri_thuc_doan USING hnsw (embedding_vec {$opsClass})
         WITH (m = 16, ef_construction = 64);"
    );

    if (preg_match('/\((\d+)\)/', $colType, $m)) {
        $targetDim = (int) $m[1];
        $updated = $db->affectingStatement(
            "UPDATE tai_lieu_tri_thuc_doan
             SET embedding_vec = (embedding::text)::{$colType}
             WHERE embedding_vec IS NULL
               AND embedding IS NOT NULL
               AND jsonb_typeof(embedding) = 'array'
               AND jsonb_array_length(embedding) = ?",
            [$targetDim]
        );
        $this->info("pgvector HNSW sẵn sàng ({$colType}). Đã backfill {$updated} đoạn từ embedding JSONB.");
    }

    return 0;
})->purpose('Enable pgvector HNSW column/index when extension is available and backfill from JSONB embeddings');

Artisan::command('rag:sync-lessons {--index : Trigger immediate RAG indexing for synced lessons} {--limit=0 : Optional limit of lessons to process}', function (): int {
    $triggerIndex = (bool) $this->option('index');
    $limit = max(0, (int) $this->option('limit'));
    $stats = (new \Scholyx\Modules\AI\Services\LessonRagSyncService())->syncAllLessons($triggerIndex, $limit);
    $this->line(json_encode($stats, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    return 0;
})->purpose('One-way controlled sync of published lessons (bai_giang) into RAG knowledge base (tai_lieu_tri_thuc)');
