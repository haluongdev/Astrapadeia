<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Eloquent Model for PostgreSQL `goi_pre` table.
 */
final class VipPlan extends Model
{
    protected $connection = 'pgsql';
    protected $table = 'goi_pre';
    protected $primaryKey = 'id';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = true;

    protected $fillable = [
        'id',
        'ma_goi',
        'ten_goi',
        'so_ngay',
        'gia_vnd',
        'mo_ta',
        'quyen_loi',
        'dang_ban',
    ];

    protected function casts(): array
    {
        return [
            'so_ngay' => 'integer',
            'gia_vnd' => 'integer',
            'quyen_loi' => 'array',
            'dang_ban' => 'boolean',
        ];
    }
}
