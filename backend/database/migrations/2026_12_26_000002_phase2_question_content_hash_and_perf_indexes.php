<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Thêm cột content_hash cho bảng cau_hoi để chống trùng lặp O(1) theo (ma_chu_de, dinh_dang_cau, content_hash)
        $db->unprepared(<<<'SQL'
ALTER TABLE cau_hoi
    ADD COLUMN IF NOT EXISTS content_hash text NULL;
SQL);

        // 2. Backfill bằng chính chuẩn hóa UTF-8 của PHP (mb_strtolower + \s+ -> ' ')
        //    để bảo đảm khớp 100% giữa mọi locale PostgreSQL (kể cả tiếng Việt có dấu "Đồ thị..." vs "đồ thị...").
        $pdo = $db->getPdo();
        $rows = $db->table('cau_hoi')
            ->whereNull('content_hash')
            ->get(['ma_cau_hoi', 'noi_dung']);

        if ($rows->isNotEmpty()) {
            $upd = $pdo->prepare('UPDATE cau_hoi SET content_hash = :hash WHERE ma_cau_hoi = :id');
            foreach ($rows as $row) {
                $normalized = mb_strtolower(
                    (string) preg_replace('/\s+/u', ' ', trim((string) ($row->noi_dung ?? ''))),
                    'UTF-8'
                );
                $upd->execute([
                    ':hash' => md5($normalized),
                    ':id' => (string) $row->ma_cau_hoi,
                ]);
            }
        }

        // 3. Tạo index tra cứu trùng lặp O(1) và index phân trang kho RAG
        $db->unprepared(<<<'SQL'
CREATE INDEX IF NOT EXISTS cau_hoi_topic_format_hash_idx
    ON cau_hoi (ma_chu_de, dinh_dang_cau, content_hash)
    WHERE trang_thai <> 'archived';

CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_updated_idx
    ON tai_lieu_tri_thuc (updated_at DESC, ma_tai_lieu ASC);
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS tai_lieu_tri_thuc_updated_idx;
DROP INDEX IF EXISTS cau_hoi_topic_format_hash_idx;
ALTER TABLE cau_hoi DROP COLUMN IF EXISTS content_hash;
SQL);
    }
};
