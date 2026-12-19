<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
-- 1. Chuẩn hóa dữ liệu tiêu chí KHUNG_KHTN_2026 về đúng chuẩn QĐ 764 (18/4/6 = 10.00 điểm)
--    Chỉ áp dụng khi khung vẫn đang ở trạng thái seed lỗi tổng 8.50/10.00 (12/4/6) để đảm bảo idempotent
--    và không ghi đè chỉnh sửa chủ động của giáo viên.
DO $$
DECLARE
    v_total numeric(8,2);
    v_part1_count integer;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM khuon_mau_de
        WHERE ma_khuon = 'KHUNG_KHTN_2026'
          AND thang_diem = 10.00
    ) THEN
        SELECT
            COALESCE(SUM(so_cau * COALESCE(diem_moi_cau, 0)), 0),
            COALESCE(SUM(CASE WHEN dinh_dang_cau = 'nhieu_lua_chon' AND phan_thi = 'phan_I' THEN so_cau ELSE 0 END), 0)
        INTO v_total, v_part1_count
        FROM tieu_chi_ma_tran
        WHERE ma_khuon = 'KHUNG_KHTN_2026';

        IF v_total = 8.50 AND v_part1_count = 12 THEN
            UPDATE tieu_chi_ma_tran
            SET so_cau = CASE muc_do
                WHEN 'biet' THEN 7
                WHEN 'hieu' THEN 6
                WHEN 'van_dung' THEN 5
                ELSE so_cau
            END
            WHERE ma_khuon = 'KHUNG_KHTN_2026'
              AND dinh_dang_cau = 'nhieu_lua_chon'
              AND phan_thi = 'phan_I'
              AND ma_chu_de IS NULL
              AND muc_do IN ('biet', 'hieu', 'van_dung');
        END IF;
    END IF;
END $$;

-- 2. Khởi tạo chunk ts_vector cho các tài liệu RAG đã duyệt (approved) đang có so_doan = 0
--    và có nội dung văn bản (không làm kích hoạt trigger qtnd_rag_invalidate).
INSERT INTO tai_lieu_tri_thuc_doan (
    ma_tai_lieu,
    thu_tu_doan,
    noi_dung_doan,
    so_ky_tu,
    embedding_model,
    ts_vector,
    rag_version
)
SELECT
    t.ma_tai_lieu,
    0,
    t.noi_dung,
    char_length(t.noi_dung),
    'pg-tsvector-fallback',
    to_tsvector('simple', t.noi_dung),
    t.rag_version
FROM tai_lieu_tri_thuc t
WHERE t.trang_thai = 'approved'
  AND t.da_duyet = true
  AND t.so_doan = 0
  AND btrim(COALESCE(t.noi_dung, '')) <> ''
  AND NOT EXISTS (
      SELECT 1
      FROM tai_lieu_tri_thuc_doan d
      WHERE d.ma_tai_lieu = t.ma_tai_lieu
        AND d.rag_version = t.rag_version
  )
ON CONFLICT (ma_tai_lieu, thu_tu_doan) DO UPDATE
SET noi_dung_doan = EXCLUDED.noi_dung_doan,
    so_ky_tu = EXCLUDED.so_ky_tu,
    embedding_model = EXCLUDED.embedding_model,
    ts_vector = EXCLUDED.ts_vector,
    rag_version = EXCLUDED.rag_version;

UPDATE tai_lieu_tri_thuc t
SET so_doan = sub.chunk_count,
    lan_lap_chi_muc_cuoi = COALESCE(t.lan_lap_chi_muc_cuoi, NOW()),
    rag_job_state = CASE
        WHEN t.rag_job_state IN ('idle', 'stale') THEN 'ready'
        ELSE t.rag_job_state
    END,
    rag_job_at = COALESCE(t.rag_job_at, NOW())
FROM (
    SELECT d.ma_tai_lieu, d.rag_version, COUNT(*)::integer AS chunk_count
    FROM tai_lieu_tri_thuc_doan d
    GROUP BY d.ma_tai_lieu, d.rag_version
) sub
WHERE t.ma_tai_lieu = sub.ma_tai_lieu
  AND t.rag_version = sub.rag_version
  AND t.trang_thai = 'approved'
  AND t.da_duyet = true
  AND t.so_doan = 0
  AND sub.chunk_count > 0;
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
        // Data normalization migration — no schema changes to revert.
    }
};
