<?php

declare(strict_types=1);

namespace Scholyx\Shared\Database;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * CmsSchema — Transactional, idempotent PostgreSQL CMS schema adoption & signature verification.
 * Supabase-compatible: verifies privileges on `scholyx_user` only when that role exists;
 * otherwise validates privileges on `current_user`.
 */
final class CmsSchema
{
    public static function assets(): void
    {
        self::apply('cms_assets.sql', ['bai_giang', 'cms_assets', 'bai_giang_tai_nguyen', 'chu_de_tai_nguyen'], ['cms_documents']);
    }

    public static function versions(): void
    {
        self::apply('cms_video_versions.sql', ['cms_video_versions'], ['cms_assets']);
    }

    public static function rollbackVersionsInIsolatedTestDb(): void
    {
        $db = self::assertDisposableTestDb();
        $db->unprepared('DROP TABLE IF EXISTS public.cms_video_versions;');
    }

    public static function rollbackAssetsInIsolatedTestDb(): void
    {
        $db = self::assertDisposableTestDb();
        $db->unprepared(<<<'SQL'
            DROP TABLE IF EXISTS public.bai_giang_tai_nguyen;
            DROP TABLE IF EXISTS public.chu_de_tai_nguyen;
            DROP TABLE IF EXISTS public.cms_assets;
            ALTER TABLE public.bai_giang
                DROP COLUMN IF EXISTS mo_ta,
                DROP COLUMN IF EXISTS updated_by;
        SQL);
    }

    private static function assertDisposableTestDb(): Connection
    {
        $db = DB::connection();
        $dbName = (string) $db->getDatabaseName();
        if ($db->getDriverName() !== 'pgsql' || !str_ends_with($dbName, '_test')) {
            throw new RuntimeException('CMS schema rollback is only permitted on disposable *_test databases; production/non-test databases are forward-only.');
        }
        return $db;
    }

    private static function apply(string $ddl, array $objects, array $requires): void
    {
        $db = DB::connection();
        if ($db->getDriverName() !== 'pgsql' || $db->transactionLevel() === 0 || $db->pretending()) {
            throw new RuntimeException('CMS schema adoption requires a real, transactional PostgreSQL migration.');
        }
        $db->statement('SET LOCAL search_path TO public');
        $db->statement("SET LOCAL lock_timeout TO '5s'");
        $db->selectOne('SELECT pg_advisory_xact_lock(20261208, 20261209)');
        $dir = base_path('../database/schema');
        $signature = (string) file_get_contents($dir . '/cms_signature.sql');
        $expected = json_decode((string) file_get_contents($dir . '/cms_signature.json'), true, flags: JSON_THROW_ON_ERROR);

        $assert = static function (array $current, array $names) use ($db, $expected): void {
            foreach ($names as $name) {
                if (($current[$name] ?? []) !== $expected[$name]) {
                    throw new RuntimeException("Incompatible CMS schema: public.{$name}. Compare cms_signature.sql/json before retrying; no automatic destructive repair.");
                }
                if ($name !== 'bai_giang') {
                    self::assertRuntimeGrants($db, $name);
                }
            }
        };

        $read = static fn () => array_column(array_map(static fn ($row) => [
            'object' => $row->object,
            'definitions' => json_decode($row->definitions, true, flags: JSON_THROW_ON_ERROR),
        ], $db->select($signature, [], false)), 'definitions', 'object');

        $current = $read();
        $assert($current, $requires);
        $db->unprepared((string) file_get_contents($dir . '/' . $ddl));
        $assert($read(), $objects);
    }

    private static function assertRuntimeGrants(Connection $db, string $table): void
    {
        $hasScholyxRole = (bool) ($db->selectOne(
            "SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') AS ok",
            [],
            false
        )->ok ?? false);

        $roleExpr = $hasScholyxRole ? "'scholyx_user'" : 'current_user';
        $row = $db->selectOne(<<<SQL
            SELECT has_schema_privilege({$roleExpr}, 'public', 'USAGE')
               AND has_table_privilege({$roleExpr}, ?, 'SELECT')
               AND has_table_privilege({$roleExpr}, ?, 'INSERT')
               AND has_table_privilege({$roleExpr}, ?, 'UPDATE')
               AND has_table_privilege({$roleExpr}, ?, 'DELETE') AS allowed
            SQL, array_fill(0, 4, 'public.' . $table), false);

        if (!$row->allowed) {
            $roleLabel = $hasScholyxRole ? 'scholyx_user' : 'current_user';
            throw new RuntimeException("Missing {$roleLabel} privileges on public.{$table} or its schema.");
        }
    }
}
