<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $schema = Schema::connection('pgsql');

        // 1. Tạo bảng Laravel Queue chuẩn (`jobs`, `job_batches`, `failed_jobs`) an toàn idempotent cho `QUEUE_CONNECTION=database`
        if (!$schema->hasTable('jobs')) {
            $schema->create('jobs', static function (Blueprint $table): void {
                $table->id();
                $table->string('queue')->index();
                $table->longText('payload');
                $table->unsignedSmallInteger('attempts');
                $table->unsignedInteger('reserved_at')->nullable();
                $table->unsignedInteger('available_at');
                $table->unsignedInteger('created_at');
            });
        }

        if (!$schema->hasTable('job_batches')) {
            $schema->create('job_batches', static function (Blueprint $table): void {
                $table->string('id')->primary();
                $table->string('name');
                $table->integer('total_jobs');
                $table->integer('pending_jobs');
                $table->integer('failed_jobs');
                $table->longText('failed_job_ids');
                $table->mediumText('options')->nullable();
                $table->integer('cancelled_at')->nullable();
                $table->integer('created_at');
                $table->integer('finished_at')->nullable();
            });
        }

        if (!$schema->hasTable('failed_jobs')) {
            $schema->create('failed_jobs', static function (Blueprint $table): void {
                $table->id();
                $table->string('uuid')->unique();
                $table->text('connection');
                $table->text('queue');
                $table->longText('payload');
                $table->longText('exception');
                $table->timestamp('failed_at')->useCurrent();
            });
        }

        // 2. Mở rộng CHECK constraint `tai_lieu_tri_thuc.loai_tep` thêm `pptx` và `csv`, bổ sung `ten_tep_goc` và `storage_disk`
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc
    ADD COLUMN IF NOT EXISTS ten_tep_goc text NULL,
    ADD COLUMN IF NOT EXISTS storage_disk text NULL DEFAULT 'cms_private';

ALTER TABLE tai_lieu_tri_thuc
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_loai_tep_check;

ALTER TABLE tai_lieu_tri_thuc
    ADD CONSTRAINT tai_lieu_tri_thuc_loai_tep_check
    CHECK (loai_tep IN ('pdf', 'docx', 'pptx', 'txt', 'csv', 'html', 'md'));
SQL);
    }

    public function down(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc
    DROP COLUMN IF EXISTS ten_tep_goc,
    DROP COLUMN IF EXISTS storage_disk;
SQL);

        // Giữ nguyên bảng queue nếu đã có job thật trong môi trường sản xuất; chỉ rollback constraint khi không có bản ghi pptx/csv
        $hasExtendedTypes = DB::connection('pgsql')
            ->table('tai_lieu_tri_thuc')
            ->whereIn('loai_tep', ['pptx', 'csv'])
            ->exists();
        if (!$hasExtendedTypes) {
            DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_loai_tep_check;
ALTER TABLE tai_lieu_tri_thuc
    ADD CONSTRAINT tai_lieu_tri_thuc_loai_tep_check
    CHECK (loai_tep IN ('pdf', 'docx', 'txt', 'html', 'md'));
SQL);
        }
    }
};
