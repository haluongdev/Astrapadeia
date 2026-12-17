#!/usr/bin/env bash
# Creates its own PostgreSQL instance; never reads a DB URL or reuses a server.
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
[[ $(id -u) != 0 && -r backend/vendor/autoload.php ]]
if compgen -G 'backend/.env*' | grep -vx 'backend/.env.example' || test -e backend/bootstrap/cache/config.php; then
  echo 'Use a clean unpacked copy with no backend .env files or Laravel config cache.' >&2; exit 1
fi
bin=$(pg_config --bindir)
php=$(command -v php)
# Keep the socket path short; mktemp also gives the directory mode 0700.
tmp=$(mktemp -d /tmp/sxg4.XXXXXXXX)
clean() {
  "$bin/pg_ctl" -D "$tmp/data" -m fast -w stop >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
trap clean EXIT
"$bin/initdb" -D "$tmp/data" -U g4_owner --auth-local=trust --auth-host=reject --no-locale -E UTF8 >/dev/null
"$bin/pg_ctl" -D "$tmp/data" -o "-c listen_addresses='' -k $tmp -p 55484" -l "$tmp/postgres.log" -w start >/dev/null
pg() { env -i PATH="$PATH" "$bin/psql" -X -v ON_ERROR_STOP=1 -h "$tmp" -p 55484 -U g4_owner -d "$1" "${@:2}"; }
[[ $(pg postgres -Atc "SELECT current_setting('data_directory') || ':' || current_setting('listen_addresses')") == "$tmp/data:" ]]
pg postgres -qc 'CREATE DATABASE qtnd_g4_test'
for f in database/migrations/{000_database_roles,001_auth,007_rbac_appendix_a,008_sys_vip_foundation,012_cms_content,013_content_domain,014_adaptive_ai,015_billing_domain}.sql database/schema/{cms_assets,cms_video_versions}.sql; do
  pg qtnd_g4_test -qf "$f"
done
pg qtnd_g4_test -q <<'SQL'
INSERT INTO mon_hoc(ma_mon,ten_mon) VALUES ('toan','Fixture Toán');
INSERT INTO chu_de(ma_chu_de,ma_mon,ten_chu_de,khoi_lop) VALUES ('g4-fixture','toan','Fixture chủ đề',12);
INSERT INTO bai_giang(ma_bai_giang,ma_chu_de,tieu_de,noi_dung,trang_thai,muc_truy_cap,tep_dinh_kem)
VALUES ('g4-pre-migration','g4-fixture','Fixture Published','Legacy','published','public','[{"type":"video","embedUrl":"https://www.youtube.com/embed/abcdefghijk"}]');
INSERT INTO goi_pre(ma_goi,ten_goi,so_ngay,gia_vnd) VALUES ('g4-vip','VIP fixture',30,0);
SQL
# Use the checked-in curriculum's chapters/lessons only; do not seed RAG or user data.
pg qtnd_g4_test -qc "INSERT INTO mon_hoc(ma_mon,ten_mon) SELECT id,id FROM unnest(ARRAY['TOAN','VAT_LI','HOA_HOC','SINH_HOC','LICH_SU','DIA_LI','TIENG_ANH','TIN_HOC','GDKT_PL','GDCD','CONG_NGHE']) AS id"
{ awk '/^-- 4[.]/ {exit} {print}' database/migrations/024_grade12_tai_lieu_content.sql; echo COMMIT\;; } | pg qtnd_g4_test -q
mkdir -p backend/bootstrap/cache backend/storage/framework/{cache,sessions,views} backend/storage/logs
cd backend
php_local() {
  local role=$1; shift
  env -i PATH="$PATH" HOME="$tmp" APP_ENV=testing APP_DEBUG=false APP_URL=http://localhost:8000 \
    FRONTEND_ORIGIN=http://localhost:5173 CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173 \
    DB_CONNECTION=pgsql DB_HOST="$tmp" DB_PORT=55484 DB_DATABASE=qtnd_g4_test DB_USERNAME="$role" DB_SSLMODE=disable \
    QTND_G4_DISPOSABLE=yes QTND_G5_DISPOSABLE=yes CACHE_STORE=array "$php" "$@"
}
migration=database/migrations/2026_12_15_000001_add_cms_lesson_revisions.php
ql="FROM bai_giang b WHERE ma_bai_giang='g4-pre-migration'"
before=$(pg qtnd_g4_test -Atc "SELECT md5(to_jsonb(b)::text) $ql")
php_local g4_owner artisan migrate --path="$migration" --force
[[ $(pg qtnd_g4_test -Atc "SELECT md5((to_jsonb(b)-'cms_published_key_points')::text) $ql AND cms_published_key_points IS NULL") == "$before" ]]
echo 'Migrate up preserves legacy Published; projected key points remain NULL.'
php_local g4_owner artisan migrate:rollback --path="$migration" --force
[[ $(pg qtnd_g4_test -Atc "SELECT md5(to_jsonb(b)::text) $ql") == "$before" ]]
[[ $(pg qtnd_g4_test -Atc "SELECT to_regclass('cms_lesson_revisions') IS NULL") == t ]]
echo 'Migrate down preserves legacy Published; revision schema removed only from the isolated fixture.'
php_local g4_owner artisan migrate --path="$migration" --force
[[ $(pg qtnd_g4_test -Atc "SELECT has_table_privilege('scholyx_user','cms_lesson_revisions','select,insert,update')") == t ]]
pg qtnd_g4_test -q <<'SQL'
CREATE FUNCTION g4_test_publish_barrier() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.state = 'published' THEN
   IF NEW.snapshot #>> '{document,title}' = 'G4 TEST: fail after projection' THEN
     RAISE EXCEPTION 'fixture: fail after projection';
   ELSIF NEW.snapshot #>> '{document,title}' = 'Bản mới' THEN
     PERFORM pg_advisory_xact_lock(20261215, 401);
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER g4_test_publish_barrier BEFORE UPDATE ON cms_lesson_revisions
 FOR EACH ROW EXECUTE FUNCTION g4_test_publish_barrier();
SQL
php_local scholyx_user vendor/bin/phpunit --colors=never tests/Feature/LessonRevisionTest.php
# Suitability of storage APIs is checked with local/fake objects, never real cloud credentials.
php_local scholyx_user vendor/bin/phpunit --colors=never tests/Unit/CmsStorageAndUploadTest.php tests/Feature/CmsStorageBootTest.php tests/Feature/CmsAssetsTest.php

for migration in database/migrations/2026_12_16_*.php; do
  php_local g4_owner artisan migrate --path="$migration" --force
  php_local g4_owner artisan migrate:rollback --path="$migration" --force
  php_local g4_owner artisan migrate --path="$migration" --force
done
php_local scholyx_user vendor/bin/phpunit --colors=never tests/Feature/QtndDomainTest.php
if [[ -n ${QTND_PYTHON:-} ]]; then
  (cd ../ai_service && env -i PATH="$PATH" HOME="$tmp" PYTHONDONTWRITEBYTECODE=1 QTND_G5_DISPOSABLE=yes \
    "DATABASE_URL=postgresql://scholyx_user@/qtnd_g4_test?host=$tmp&port=55484" "$QTND_PYTHON" -m unittest discover -s tests -p test_qtnd_rag.py -v)
else
  echo 'Python RAG integration skipped: set QTND_PYTHON to a venv interpreter.'
fi
