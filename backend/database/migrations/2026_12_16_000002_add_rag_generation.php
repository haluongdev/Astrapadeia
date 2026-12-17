<?php

declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';
    public function up(): void { DB::connection('pgsql')->unprepared(file_get_contents(base_path('../database/schema/qtnd_rag_versions.sql'))); }
    public function down(): void
    {
        $db=DB::connection('pgsql');
        if (getenv('QTND_G5_DISPOSABLE')!=='yes' || !str_starts_with((string)$db->getConfig('host'),'/') || !str_ends_with($db->getDatabaseName(),'_test') || $db->selectOne('SELECT inet_server_addr() AS addr')?->addr!==null) throw new RuntimeException('Disposable socket fixture only');
        $db->unprepared('DROP TRIGGER qtnd_rag_invalidate ON tai_lieu_tri_thuc; DROP FUNCTION qtnd_rag_invalidate(); ALTER TABLE tai_lieu_tri_thuc_doan DROP COLUMN rag_version; ALTER TABLE tai_lieu_tri_thuc DROP COLUMN rag_version, DROP COLUMN rag_job_id, DROP COLUMN rag_job_state, DROP COLUMN rag_job_at, DROP COLUMN rag_checksum');
    }
};
