#!/usr/bin/env bash
# ==============================================================================
# package-release.sh — Chuẩn hóa quy trình đóng gói & quét secret trước khi phát hành
# Đảm bảo không bao giờ đóng gói file .env, secret, private key, node_modules,
# build artifacts hoặc log vào gói ZIP phát hành.
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT_ZIP="${1:-$ROOT_DIR/scholyx-php-single-backend-final.zip}"

echo "=== [1/4] Kiểm tra sự tồn tại của các file cấu hình nhạy cảm ==="
FORBIDDEN_FILES=(
  "backend/.env"
  "frontend/.env"
  ".env"
)

for f in "${FORBIDDEN_FILES[@]}"; do
  if [[ -f "$ROOT_DIR/$f" ]]; then
    echo "⚠️ Phát hiện file '$f' trong workspace. Sẽ loại trừ khỏi bản đóng gói."
  fi
done

if [[ ! -f "$ROOT_DIR/backend/.env.example" ]]; then
  echo "❌ LỖI: Thiếu backend/.env.example"
  exit 1
fi

echo "=== [2/4] Quét secret tĩnh trong mã nguồn và .env.example ==="
if grep -E "scholyx_cookie_secret_dev|scholyx_session_secret_dev|scholyx_otp_keyed_hash_secret|scholyx_dev_pass|re_[A-Za-z0-9]{20,}" "$ROOT_DIR/backend/.env.example" >/dev/null 2>&1; then
  echo "❌ LỖI BẢO MẬT: backend/.env.example vẫn chứa secret thật hoặc secret dev cũ!"
  exit 1
fi

if grep -rnE --exclude-dir={node_modules,.git,dist,build,vendor} "BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY" "$ROOT_DIR" >/dev/null 2>&1; then
  echo "❌ LỖI BẢO MẬT: Phát hiện Private Key trong mã nguồn!"
  exit 1
fi

echo "✅ Quét secret hoàn tất — Không phát hiện thông tin nhạy cảm bị lộ."

echo "=== [3/4] Đóng gói source code sạch vào $OUTPUT_ZIP ==="
rm -f "$OUTPUT_ZIP"

cd "$ROOT_DIR"
zip -r -q "$OUTPUT_ZIP" . \
  -x ".git/*" \
  -x "*/node_modules/*" \
  -x "node_modules/*" \
  -x "*/dist/*" \
  -x "dist/*" \
  -x "*/build/*" \
  -x "build/*" \
  -x "*.env" \
  -x "*/.env" \
  -x "*.env.local" \
  -x "*/.env.local" \
  -x "*.env.production" \
  -x "*/.env.production" \
  -x "*.pem" \
  -x "*.key" \
  -x "*.p12" \
  -x "*.pfx" \
  -x "*.log" \
  -x "*/logs/*" \
  -x "backend/storage/logs/*" \
  -x "backend/storage/cache/*" \
  -x "*.bak" \
  -x "*.backup" \
  -x "*.zip" \
  -x "*.tar.gz" \
  -x "tests/gd3/gd3-results.json"

echo "=== [4/4] Xác minh gói ZIP đầu ra ==="
if unzip -l "$OUTPUT_ZIP" | grep -E "(\s|/)(\.env|\.env\.local|\.env\.production|node_modules/)$" >/dev/null 2>&1; then
  echo "❌ LỖI: Gói ZIP vẫn chứa file bị cấm!"
  exit 1
fi

echo "✅ Đóng gói thành công: $OUTPUT_ZIP"
