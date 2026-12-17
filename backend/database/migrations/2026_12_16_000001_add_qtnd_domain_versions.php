<?php

declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';
    public function up(): void
    {
        DB::connection('pgsql')->unprepared('ALTER TABLE ngan_hang_cau_hoi ADD COLUMN IF NOT EXISTS phien_ban integer NOT NULL DEFAULT 1 CHECK (phien_ban>0); ALTER TABLE khuon_mau_de ADD COLUMN IF NOT EXISTS phien_ban integer NOT NULL DEFAULT 1 CHECK (phien_ban>0)');
    }
    public function down(): void
    {
        $db=DB::connection('pgsql');
        if (getenv('QTND_G5_DISPOSABLE')!=='yes' || !str_starts_with((string)$db->getConfig('host'),'/') || !str_ends_with($db->getDatabaseName(),'_test') || $db->selectOne('SELECT inet_server_addr() AS addr')?->addr!==null) throw new RuntimeException('Disposable socket fixture only');
        $db->unprepared('ALTER TABLE ngan_hang_cau_hoi DROP COLUMN phien_ban; ALTER TABLE khuon_mau_de DROP COLUMN phien_ban');
    }
};
