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
pg qtnd_g4_test -qc "INSERT INTO khoa_on_luyen(ma_khoa,ten_khoa) VALUES ('THPTQG2026','Khóa fixture G6') ON CONFLICT DO NOTHING"
pg qtnd_g4_test -qf database/migrations/019_mock_exam_enhancements.sql
pg qtnd_g4_test -q <<'SQL'
CREATE FUNCTION g6_test_question_barrier() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.noi_dung='G6 TEST: import SQL rollback' THEN RAISE EXCEPTION 'G6 fixture rollback after first import row'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER g6_test_question_barrier BEFORE INSERT ON cau_hoi FOR EACH ROW EXECUTE FUNCTION g6_test_question_barrier();
CREATE FUNCTION g6_test_matrix_barrier() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.so_cau=17 THEN RAISE EXCEPTION 'G6 fixture rollback after matrix and criteria writes'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER g6_test_matrix_barrier BEFORE INSERT ON tieu_chi_ma_tran FOR EACH ROW EXECUTE FUNCTION g6_test_matrix_barrier();
SQL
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
for migration in database/migrations/2026_12_16_*.php; do
  php_local g4_owner artisan migrate --path="$migration" --force
  php_local g4_owner artisan migrate:rollback --path="$migration" --force
  php_local g4_owner artisan migrate --path="$migration" --force
done
# Only the new socket and loopback services are used. PM2 namespace is disposable.
[[ ! -e ../ai_service/.env && -x ${QTND_PYTHON:?Set QTND_PYTHON to the lite venv interpreter} ]]
if compgen -G '../frontend/.env*' | grep -vx '../frontend/.env.example'; then
  echo 'Use an unpacked frontend without active dotenv files.' >&2; exit 1
fi
evidence=$(realpath "${QTND_EVIDENCE:?Set QTND_EVIDENCE to a dedicated output directory}")
mkdir -p "$evidence" "$tmp/storage"
export PM2_HOME="$tmp/pm2"
clean() {
  PM2_HOME="$tmp/pm2" pm2 kill >/dev/null 2>&1 || true
  for f in "$tmp/pm2/logs/"*.log; do [[ ! -f $f ]] || cp -- "$f" "$evidence/"; done
  "$bin/pg_ctl" -D "$tmp/data" -m fast -w stop >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
frontend=http://127.0.0.1:46173
backend=http://127.0.0.1:46400
ai=http://127.0.0.1:46801
(cd ../frontend && env -i HOME="$HOME" PATH="$PATH" VITE_API_BASE_URL="$backend" npm run build) > "$evidence/native-build.log" 2>&1
# Fail on occupied test ports; never terminate unrelated services.
python3 -c 'import socket; sockets=[]
for port in (46173,46400,46801):
 s=socket.socket();s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind(("127.0.0.1",port));sockets.append(s)'
export QTND_FIXTURE_PASSWORD="G6-$(openssl rand -hex 16)!"
key=$(openssl rand -hex 32)
pg qtnd_g4_test -Atc "SELECT current_database(),inet_server_addr() IS NULL,current_setting('data_directory')" > "$evidence/db-identity.log"
common=(env -i HOME="$tmp" PATH="$PATH" APP_ENV=testing APP_DEBUG=false APP_URL="$backend" FRONTEND_ORIGIN="$frontend" CORS_ALLOWED_ORIGINS="$frontend" DB_CONNECTION=pgsql DB_HOST="$tmp" DB_PORT=55484 DB_DATABASE=qtnd_g4_test DB_USERNAME=scholyx_user DB_SSLMODE=disable CACHE_STORE=array CMS_UPLOAD_ROOT="$tmp/storage")
env -i PATH="$PATH" APP_ENV=testing AI_SERVICE_URL="$ai" AI_INTERNAL_KEY="$key" "$php" ../scripts/g6-check-ai-config.php > "$evidence/rag-config-after.log"
"${common[@]}" QTND_FIXTURE_PASSWORD="$QTND_FIXTURE_PASSWORD" "$php" ../scripts/g6-fixture.php
pm2 start /usr/bin/env --name g6-laravel --interpreter none --cwd "$root/backend" -- "${common[@]:1}" APP_KEY="base64:$(openssl rand -base64 32)" AI_SERVICE_URL="$ai" AI_INTERNAL_KEY="$key" "$php" -S 127.0.0.1:46400 -t public public/index.php
pm2 start /usr/bin/env --name g6-python --interpreter none --cwd "$root/ai_service" -- -i HOME="$tmp" PATH="$PATH" "DATABASE_URL=postgresql://scholyx_user@/qtnd_g4_test?host=$tmp&port=55484" AI_INTERNAL_KEY="$key" EMBED_PROVIDER=gemini PYTHONDONTWRITEBYTECODE=1 "$QTND_PYTHON" -m uvicorn app.main:app --host 127.0.0.1 --port 46801
pm2 start /usr/bin/env --name g6-frontend --interpreter none --cwd "$root/frontend" -- -i HOME="$tmp" PATH="$PATH" "$root/frontend/node_modules/.bin/vite" preview --host 127.0.0.1 --port 46173 --strictPort
for pair in "$backend/api/health laravel" "$ai/health python" "$frontend frontend"; do
 read -r url name <<< "$pair"
 curl --retry 15 --retry-connrefused --retry-delay 1 --max-time 2 -fsS "$url" > "$evidence/health-$name.log"
done
# Evidence is browser UI + native HTTP + independent read-only PostgreSQL queries.
QTND_STORAGE="$tmp/storage" QTND_FRONTEND="$frontend" QTND_BACKEND="$backend" QTND_SOCKET="$tmp" QTND_PSQL="$bin/psql" QTND_EVIDENCE="$evidence" node ../scripts/g6-browser.mjs
