<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        DB::connection('pgsql')->unprepared(file_get_contents(base_path('../database/schema/cms_lesson_revisions.sql')));
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');
        if (getenv('QTND_G4_DISPOSABLE') !== 'yes' || !str_starts_with((string) $db->getConfig('host'), '/')
            || !str_ends_with($db->getDatabaseName(), '_test') || $db->selectOne('SELECT inet_server_addr() AS addr')?->addr !== null) {
            throw new RuntimeException('Forward-only outside a disposable test database. See the G4 rollback plan.');
        }
        $db->unprepared('DROP TABLE cms_lesson_revisions; ALTER TABLE bai_giang DROP COLUMN cms_published_key_points');
    }
};
