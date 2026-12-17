#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(id -u) != 0 && ! -e backend/.env && ! -e backend/.env.testing && ! -e backend/bootstrap/cache/config.php ]]
bin=$(pg_config --bindir)
tmp=$(mktemp -d /tmp/sxf.XXXXXXXX)
trap '"$bin/pg_ctl" -D "$tmp/data" -m fast -w stop >/dev/null 2>&1 || true; rm -rf -- "$tmp"' EXIT
"$bin/initdb" -D "$tmp/data" -U fixture_owner --auth-local=trust --auth-host=reject --no-locale -E UTF8 >/dev/null
"$bin/pg_ctl" -D "$tmp/data" -o "-c listen_addresses='' -k $tmp -p 55485" -l "$tmp/pg.log" -w start >/dev/null
pg() { env -i PATH="$PATH" "$bin/psql" -X -v ON_ERROR_STOP=1 -h "$tmp" -p 55485 -U fixture_owner -d "$1" "${@:2}"; }
[[ $(pg postgres -Atc "SELECT current_setting('data_directory') || ':' || current_setting('listen_addresses')") == "$tmp/data:" ]]
run() {
  local db="$1"; shift
  env -i PATH="$PATH" HOME="$tmp" APP_ENV=testing DB_HOST="$tmp" DB_PORT=55485 DB_DATABASE="$db" DB_USERNAME=fixture_owner DB_SSLMODE=disable SCHOLYX_LOCAL_DB_APPROVED="$db" SCHOLYX_PG_ISREADY="$bin/pg_isready" php scripts/bootstrap-database.php "$@"
}
digest() { pg "$1" -Atc 'SELECT md5((SELECT jsonb_agg(to_jsonb(b) ORDER BY ma_bai_giang) FROM bai_giang b)::text), md5((SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM scholyx_bootstrap_history h)::text),md5((SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM accounts a)::text), md5((SELECT jsonb_agg(to_jsonb(r) ORDER BY ma_tai_lieu) FROM tai_lieu_tri_thuc r)::text), (SELECT count(*) FROM laravel_migrations);'; }
schema_fp() {
  pg "$1" -Atc "
    WITH objs AS (
      SELECT 'table:' || tablename AS k FROM pg_tables WHERE schemaname='public'
      UNION ALL SELECT 'view:' || viewname FROM pg_views WHERE schemaname='public'
      UNION ALL SELECT 'col:' || table_name || '.' || column_name || ':' || udt_name || ':' || is_nullable || ':' || COALESCE(column_default,'') FROM information_schema.columns WHERE table_schema='public'
      UNION ALL SELECT 'con:' || conrelid::regclass::text || ':' || contype::text || ':' || pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace='public'::regnamespace
      UNION ALL SELECT 'idx:' || indexname || ':' || indexdef FROM pg_indexes WHERE schemaname='public'
      UNION ALL SELECT 'trg:' || tgrelid::regclass::text || ':' || tgname || ':' || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid::regclass::text LIKE '%' AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)
    )
    SELECT md5(string_agg(k, E'\n' ORDER BY k COLLATE \"C\")) FROM objs;
  "
}

# 1. Fresh DB with default demo seed (DB-02, DB-03)
run f_new_test
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM accounts') == 10 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM de_thi') == 9 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM bai_lam') == 90 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM cau_hoi') == 49 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM bai_giang') == 169 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM tai_lieu_tri_thuc') == 21 ]]
[[ $(pg f_new_test -Atc 'SELECT count(*) FROM tai_lieu_tri_thuc_doan') == 7 ]]
[[ $(pg f_new_test -Atc "SELECT count(*) FROM scholyx_bootstrap_history WHERE id='seed:020-demo'") == 1 ]]
[[ $(pg f_new_test -Atc "SELECT EXISTS (SELECT 1 FROM bai_giang_tai_nguyen l JOIN cms_assets a ON a.id=l.tai_nguyen_id WHERE l.bai_giang_id='BG_TOAN_KSHS_01' AND a.loai_tai_nguyen='video' AND a.trang_thai='active')") == t ]]
[[ $(pg f_new_test -Atc "SELECT count(*) >= 167 FROM cms_assets WHERE trang_thai='active'") == t ]]
[[ $(pg f_new_test -Atc "SELECT count(*) >= 169 FROM bai_giang_tai_nguyen") == t ]]
first=$(digest f_new_test)
run f_new_test
[[ $(digest f_new_test) == "$first" ]]
run f_new_test
[[ $(digest f_new_test) == "$first" ]]
echo 'PASS fresh bootstrap with demo seed and three-run identity'

# 2. Fresh DB without demo seed (DB-01) and schema equivalence (DB-04)
run f_clean_test --no-demo-seed
[[ $(pg f_clean_test -Atc 'SELECT count(*) FROM accounts') == 0 ]]
[[ $(pg f_clean_test -Atc 'SELECT count(*) FROM bai_lam') == 0 ]]
[[ $(pg f_clean_test -Atc 'SELECT count(*) FROM bai_giang') == 169 ]]
[[ $(pg f_clean_test -Atc 'SELECT count(*) FROM tai_lieu_tri_thuc') == 21 ]]
[[ $(pg f_clean_test -Atc 'SELECT count(*) FROM tai_lieu_tri_thuc_doan') == 7 ]]
[[ $(schema_fp f_new_test) == $(schema_fp f_clean_test) ]]
echo 'PASS clean base bootstrap (--no-demo-seed) has zero demo rows and identical schema'

# 3. Upgrade from base SQL only + preserve edited Published row + identical final schema (DB-04)
pg postgres -qc 'CREATE DATABASE f_old_test'
pg f_old_test -qf database/scholyx_database.sql
pg f_old_test -qc "UPDATE bai_giang SET tieu_de='Existing fixture',noi_dung='Preserved fixture' WHERE ma_bai_giang='BG_TOAN_KSHS_01';"
old=$(pg f_old_test -Atc "SELECT md5(to_jsonb(b)::text) FROM bai_giang b WHERE ma_bai_giang='BG_TOAN_KSHS_01'")
run f_old_test
[[ $(pg f_old_test -Atc "SELECT md5((to_jsonb(b)-'mo_ta'-'updated_by'-'cms_published_key_points')::text) FROM bai_giang b WHERE ma_bai_giang='BG_TOAN_KSHS_01'") == "$old" ]]
[[ $(schema_fp f_new_test) == $(schema_fp f_old_test) ]]
old=$(digest f_old_test); run f_old_test; [[ $(digest f_old_test) == "$old" ]]; run f_old_test; [[ $(digest f_old_test) == "$old" ]]
echo 'PASS old canonical schema upgrade preserves edited Published row and produces identical schema'

# 4. Atomic rollback on actual migration failure
pg postgres -qc 'CREATE DATABASE f_fault_test'
pg f_fault_test -qf database/scholyx_database.sql
pg f_fault_test -qc 'ALTER TABLE tai_lieu_tri_thuc ADD COLUMN rag_version text'
if run f_fault_test; then echo 'FAIL expected migration failure'; exit 1; fi
[[ $(pg f_fault_test -Atc "SELECT to_regclass('public.scholyx_bootstrap_history') IS NULL AND to_regclass('public.laravel_migrations') IS NULL AND to_regclass('public.cms_lesson_revisions') IS NULL") == t ]]
pg f_fault_test -qc 'ALTER TABLE tai_lieu_tri_thuc DROP COLUMN rag_version'
run f_fault_test
echo 'PASS actual migration failure rolls back ledger and earlier changes; repaired fixture reruns'

# 5. Checksum drift rejection (SQL and demo seed)
pg f_new_test -qc "UPDATE scholyx_bootstrap_history SET sha256=repeat('a',64) WHERE id='sql:023-ai-additive'"
if run f_new_test; then echo 'FAIL expected checksum drift rejection'; exit 1; fi
echo 'PASS migration checksum drift refuses replay'
