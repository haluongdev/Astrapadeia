<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Eloquent Model for PostgreSQL `mon_hoc` table (6 THPT subjects).
 */
final class Subject extends Model
{
    protected $connection = 'pgsql';
    protected $table = 'mon_hoc';
    protected $primaryKey = 'ma_mon';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [
        'ma_mon',
        'ma_khoa',
        'ten_mon',
        'thu_tu',
        'he_so_diem',
        'la_mon_bat_buoc',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'thu_tu' => 'integer',
            'he_so_diem' => 'float',
            'la_mon_bat_buoc' => 'boolean',
        ];
    }
}
