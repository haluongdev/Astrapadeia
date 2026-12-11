<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Eloquent Model for PostgreSQL `accounts` table.
 */
final class Account extends Model
{
    protected $connection = 'pgsql';
    protected $table = 'accounts';
    protected $primaryKey = 'id';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = true;

    protected $fillable = [
        'id',
        'full_name',
        'email',
        'phone',
        'grade',
        'password_hash',
        'status',
        'lock_reason',
        'consent_terms_version',
        'consent_privacy_version',
        'consent_at',
        'last_login_at',
        'anonymized_at',
    ];

    protected $hidden = [
        'password_hash',
    ];

    protected function casts(): array
    {
        return [
            'grade' => 'integer',
            'consent_at' => 'datetime',
            'last_login_at' => 'datetime',
            'anonymized_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }
}
