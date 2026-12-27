<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Student Phase 1 — Hợp nhất nguồn sự thật VIP về bảng `dang_ky_pre`.
 *
 * - Đảm bảo 3 gói chuẩn `PRE_30` (30 ngày), `PRE_90` (90 ngày), `PRE_365` (365 ngày) tồn tại trong `goi_pre`.
 * - Backfill idempotent mọi giao dịch `giao_dich` (`paid` thật hoặc `simulated` còn hạn) chưa có bản ghi
 *   `dang_ky_pre` để không làm gián đoạn quyền VIP của các tài khoản hiện hữu sau khi hợp nhất nguồn kiểm tra.
 */
return new class extends Migration {
    public function up(): void
    {
        $conn = DB::connection('pgsql');

        // 1. Bảo đảm 3 gói PRE chuẩn luôn tồn tại trong `goi_pre`
        $conn->unprepared(<<<'SQL'
INSERT INTO goi_pre (ma_goi, ten_goi, loai_goi, so_ngay, gia_vnd, mo_ta, thu_tu, dang_ban, quyen_loi, gioi_han) VALUES
  (
    'PRE_30', 'PRE 30 ngày', 'vip', 30, 79000, 'Gói trải nghiệm 1 tháng', 1, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_90', 'PRE 90 ngày', 'vip', 90, 199000, 'Gói 3 tháng, tiết kiệm 16%', 2, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_365', 'PRE 365 ngày', 'vip', 365, 499000, 'Gói năm học, tiết kiệm 47%', 3, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  )
ON CONFLICT (ma_goi) DO NOTHING;
SQL);

        // 2. Backfill an toàn các giao dịch còn hạn chưa có `ma_dang_ky` sang `dang_ky_pre`
        $conn->unprepared(<<<'SQL'
DO $$
DECLARE
  rec RECORD;
  v_ma_goi text;
  v_days integer;
  v_start timestamptz;
  v_end timestamptz;
  v_sub_id text;
  v_source text;
  v_existing_sub text;
BEGIN
  FOR rec IN
    SELECT
      gd.id,
      gd.ma_giao_dich,
      gd.ma_tai_khoan,
      gd.trang_thai,
      gd.la_demo,
      gd.ma_goi,
      gd.du_lieu_doi_soat->>'plan_code' AS legacy_plan_code,
      COALESCE(gd.paid_at, gd.completed_at, gd.updated_at) AS effective_at,
      gp.ma_goi AS joined_ma_goi,
      gp.so_ngay AS joined_days
    FROM giao_dich gd
    LEFT JOIN goi_pre gp ON gp.id = gd.goi_id OR gp.ma_goi = gd.ma_goi
    WHERE gd.ma_dang_ky IS NULL
      AND (
        (gd.la_demo = false AND gd.trang_thai IN ('paid', 'thanh_cong') AND COALESCE(gd.paid_at, gd.completed_at) IS NOT NULL)
        OR (gd.trang_thai = 'simulated' AND COALESCE(gd.completed_at, gd.updated_at) IS NOT NULL)
      )
    ORDER BY COALESCE(gd.paid_at, gd.completed_at, gd.updated_at) ASC
  LOOP
    v_ma_goi := COALESCE(
      rec.joined_ma_goi,
      CASE rec.legacy_plan_code
        WHEN 'plan-comet' THEN 'PRE_30'
        WHEN 'plan-galaxy' THEN 'PRE_90'
        WHEN 'plan-cosmos' THEN 'PRE_365'
        ELSE NULL
      END,
      'PRE_30'
    );

    SELECT so_ngay INTO v_days FROM goi_pre WHERE ma_goi = v_ma_goi LIMIT 1;
    v_days := COALESCE(v_days, rec.joined_days, 30);
    v_start := COALESCE(rec.effective_at, now());
    v_end := v_start + make_interval(days => v_days);

    IF v_end <= now() THEN
      CONTINUE;
    END IF;

    SELECT ma_dang_ky INTO v_existing_sub
    FROM dang_ky_pre
    WHERE ma_tai_khoan = rec.ma_tai_khoan
      AND trang_thai = 'active'
      AND ngay_het_han > now()
    ORDER BY ngay_het_han DESC
    LIMIT 1;

    IF v_existing_sub IS NOT NULL THEN
      UPDATE dang_ky_pre
      SET ngay_het_han = GREATEST(ngay_het_han, v_end)
      WHERE ma_dang_ky = v_existing_sub;
      v_sub_id := v_existing_sub;
    ELSE
      v_sub_id := 'SUB_BF_' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
      v_source := CASE WHEN rec.la_demo OR rec.trang_thai = 'simulated' THEN 'dung_thu' ELSE 'thanh_toan' END;
      INSERT INTO dang_ky_pre (
        ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_thanh_toan
      )
      VALUES (
        v_sub_id, rec.ma_tai_khoan, v_ma_goi, v_start, v_end, 'active', v_source, rec.ma_giao_dich
      );
    END IF;

    UPDATE giao_dich
    SET ma_dang_ky = v_sub_id,
        da_kich_hoat = true,
        ma_goi = COALESCE(ma_goi, v_ma_goi),
        updated_at = now()
    WHERE id = rec.id;
  END LOOP;
END $$;
SQL);
    }

    public function down(): void
    {
        // Idempotent data backfill migration — không xóa gói chuẩn hoặc bản ghi kích hoạt đã tồn tại.
    }
};
