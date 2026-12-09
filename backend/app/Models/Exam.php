<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Eloquent Model for PostgreSQL `de_thi` table (THPT Mock Exams).
 */
final class Exam extends Model
{
    protected $connection = 'pgsql';
    protected $table = 'de_thi';
    protected $primaryKey = 'ma_de';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = true;

    protected $fillable = [
        'ma_de',
        'ma_mon',
        'tieu_de',
        'loai_de',
        'thoi_gian_phut',
        'trang_thai',
        'ten_de',
        'thang_diem',
        'nguong_dat',
        'phien_ban',
        'nam',
        'so_lan_lam_toi_da',
        'mo_luc',
        'dong_luc',
        'xao_tron_cau',
        'xao_tron_phuong_an',
        'hien_dap_an',
        'muc_truy_cap',
        'ma_khuon',
        'ma_khoa',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'thoi_gian_phut' => 'integer',
            'thang_diem' => 'float',
            'nguong_dat' => 'float',
            'phien_ban' => 'integer',
            'nam' => 'integer',
            'so_lan_lam_toi_da' => 'integer',
            'xao_tron_cau' => 'boolean',
            'xao_tron_phuong_an' => 'boolean',
            'mo_luc' => 'datetime',
            'dong_luc' => 'datetime',
        ];
    }
}
