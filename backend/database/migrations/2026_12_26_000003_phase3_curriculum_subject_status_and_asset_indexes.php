<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Bổ sung cột trạng thái cho bảng `mon_hoc` để hỗ trợ lưu trữ mềm (soft-archive)
        //    đồng nhất cả 3 tầng cây chương trình (`khoa_on_luyen`, `mon_hoc`, `chu_de`),
        //    mặc định 'published' để giữ nguyên 100% tương thích với dữ liệu và luồng Học sinh.
        $db->unprepared(<<<'SQL'
ALTER TABLE mon_hoc
    ADD COLUMN IF NOT EXISTS trang_thai text NOT NULL DEFAULT 'published';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'mon_hoc_trang_thai_check'
    ) THEN
        ALTER TABLE mon_hoc
            ADD CONSTRAINT mon_hoc_trang_thai_check
            CHECK (trang_thai IN ('draft', 'published', 'archived'));
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS mon_hoc_khoa_status_order_idx
    ON mon_hoc (ma_khoa, trang_thai, thu_tu);

-- 2. Index cho hàng đợi kiểm duyệt bình luận bài giảng toàn hệ thống
CREATE INDEX IF NOT EXISTS bai_giang_binh_luan_mod_queue_idx
    ON bai_giang_binh_luan (deleted_at, created_at DESC);

-- 3. Expression index trên URL ảnh minh họa câu hỏi để kiểm tra chống xóa nhầm `cms_assets` nhanh O(log n)
CREATE INDEX IF NOT EXISTS cau_hoi_image_url_idx
    ON cau_hoi ((du_lieu_cau_hoi->>'imageUrl'))
    WHERE (du_lieu_cau_hoi->>'imageUrl') IS NOT NULL;
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS cau_hoi_image_url_idx;
DROP INDEX IF EXISTS bai_giang_binh_luan_mod_queue_idx;
DROP INDEX IF EXISTS mon_hoc_khoa_status_order_idx;
ALTER TABLE mon_hoc DROP CONSTRAINT IF EXISTS mon_hoc_trang_thai_check;
ALTER TABLE mon_hoc DROP COLUMN IF EXISTS trang_thai;
SQL);
    }
};
