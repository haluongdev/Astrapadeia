<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Scholyx\Modules\Cms\Services\LegacyLessonAssetMigrator;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');
        if ($db->getDriverName() !== 'pgsql') {
            return;
        }
        (new LegacyLessonAssetMigrator($db))->migrate(dryRun: false);
    }

    public function down(): void
    {
        // Forward-only data migration: never delete migrated cms_assets or bai_giang_tai_nguyen links.
        // Legacy column bai_giang.tep_dinh_kem is intentionally retained read-only until verified safe to drop.
    }
};
