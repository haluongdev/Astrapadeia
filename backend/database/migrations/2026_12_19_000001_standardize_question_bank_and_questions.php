<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
-- 1. Làm sạch dữ liệu hiện có trước khi siết CHECK constraint xuất bản
UPDATE cau_hoi
SET trang_thai = 'draft',
    da_duyet = false,
    updated_at = NOW()
WHERE trang_thai = 'published'
  AND (dap_an_dung = '{}'::jsonb OR btrim(COALESCE(loi_giai, '')) = '');

-- 2. Siết CHECK constraint cau_hoi_publish_needs_answer (không chấp nhận chuỗi rỗng/khoảng trắng)
ALTER TABLE cau_hoi DROP CONSTRAINT IF EXISTS cau_hoi_publish_needs_answer;
ALTER TABLE cau_hoi ADD CONSTRAINT cau_hoi_publish_needs_answer CHECK (
    trang_thai <> 'published'
    OR (dap_an_dung <> '{}'::jsonb AND btrim(COALESCE(loi_giai, '')) <> '')
);

-- 3. Bổ sung cột updated_at cho ngan_hang_cau_hoi & các index truy vấn còn thiếu
ALTER TABLE ngan_hang_cau_hoi
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS cau_hoi_ngan_hang_idx
  ON cau_hoi (ma_ngan_hang);

CREATE INDEX IF NOT EXISTS ngan_hang_cau_hoi_mon_idx
  ON ngan_hang_cau_hoi (ma_mon, trang_thai);

-- 4. Chuẩn hóa 7 ngân hàng seed cấp môn học về phạm vi toàn môn (ma_chu_de = NULL)
--    để khớp tên ngân hàng và cho phép quản lý đa chủ đề trong cùng môn học
UPDATE ngan_hang_cau_hoi
SET ma_chu_de = NULL,
    updated_at = NOW()
WHERE ma_ngan_hang IN (
    'NH_TOAN_2026', 'NH_LI_2026', 'NH_HOA_2026',
    'NH_SINH_2026', 'NH_SU_2026', 'NH_DIA_2026', 'NH_ANH_2026'
)
  AND ma_chu_de IS NOT NULL;
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');
        if (
            getenv('QTND_G5_DISPOSABLE') !== 'yes'
            || !str_starts_with((string) $db->getConfig('host'), '/')
            || !str_ends_with($db->getDatabaseName(), '_test')
            || $db->selectOne('SELECT inet_server_addr() AS addr')?->addr !== null
        ) {
            throw new RuntimeException('Disposable socket fixture only');
        }

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS cau_hoi_ngan_hang_idx;
DROP INDEX IF EXISTS ngan_hang_cau_hoi_mon_idx;
ALTER TABLE ngan_hang_cau_hoi DROP COLUMN IF EXISTS updated_at;
ALTER TABLE cau_hoi DROP CONSTRAINT IF EXISTS cau_hoi_publish_needs_answer;
ALTER TABLE cau_hoi ADD CONSTRAINT cau_hoi_publish_needs_answer CHECK (
    trang_thai <> 'published'
    OR (dap_an_dung <> '{}'::jsonb AND loi_giai IS NOT NULL)
);
SQL);
    }
};
