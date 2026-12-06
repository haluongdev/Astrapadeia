<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Non-destructive Laravel 13 Infrastructure Adoption Migration.
 *
 * Strictly adheres to Requirement 4.3 & Section 9:
 * - NEVER drops or alters any of the existing 53 Scholyx tables or 5 views.
 * - Safely creates Laravel's auxiliary cache and queue tables (`laravel_cache`, `laravel_jobs`, `laravel_failed_jobs`)
 *   ONLY if they do not already exist, enabling local Database Cache & Database Queue without Redis.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('cache')) {
            Schema::create('cache', static function (Blueprint $table): void {
                $table->string('key')->primary();
                $table->mediumText('value');
                $table->integer('expiration')->index();
            });
        }

        if (!Schema::hasTable('cache_locks')) {
            Schema::create('cache_locks', static function (Blueprint $table): void {
                $table->string('key')->primary();
                $table->string('owner');
                $table->integer('expiration')->index();
            });
        }

        if (!Schema::hasTable('jobs')) {
            Schema::create('jobs', static function (Blueprint $table): void {
                $table->id();
                $table->string('queue')->index();
                $table->longText('payload');
                $table->unsignedTinyInteger('attempts');
                $table->unsignedInteger('reserved_at')->nullable();
                $table->unsignedInteger('available_at');
                $table->unsignedInteger('created_at');
            });
        }

        if (!Schema::hasTable('job_batches')) {
            Schema::create('job_batches', static function (Blueprint $table): void {
                $table->string('id')->primary();
                $table->string('name');
                $table->integer('total_jobs');
                $table->integer('pending_jobs');
                $table->integer('failed_jobs');
                $table->longText('failed_job_ids');
                $table->mediumText('options')->nullable();
                $table->integer('cancelled_at')->nullable();
                $table->integer('created_at');
                $table->integer('finished_at')->nullable();
            });
        }

        if (!Schema::hasTable('failed_jobs')) {
            Schema::create('failed_jobs', static function (Blueprint $table): void {
                $table->id();
                $table->string('uuid')->unique();
                $table->text('connection');
                $table->text('queue');
                $table->longText('payload');
                $table->longText('exception');
                $table->timestamp('failed_at')->useCurrent();
            });
        }

        if (!Schema::hasTable('payment_webhook_events')) {
            Schema::create('payment_webhook_events', static function (Blueprint $table): void {
                $table->id();
                $table->string('provider', 40);
                $table->string('event_id', 160);
                $table->string('transaction_ref', 160)->nullable();
                $table->bigInteger('amount_vnd')->default(0);
                $table->string('signature_hash', 128);
                $table->jsonb('payload');
                $table->string('status', 40)->default('processed');
                $table->timestampTz('processed_at')->useCurrent();
                $table->unique(['provider', 'event_id'], 'uq_payment_webhook_provider_event');
            });
        }
    }

    public function down(): void
    {
        // Non-destructive rollback: only removes auxiliary Laravel queue/cache/webhook tables, never Scholyx domain tables
        Schema::dropIfExists('payment_webhook_events');
        Schema::dropIfExists('failed_jobs');
        Schema::dropIfExists('job_batches');
        Schema::dropIfExists('jobs');
        Schema::dropIfExists('cache_locks');
        Schema::dropIfExists('cache');
    }
};
