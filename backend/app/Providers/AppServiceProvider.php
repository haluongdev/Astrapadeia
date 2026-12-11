<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\ScholyxGuard;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use PDO;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Illuminate\Database\DatabaseManager;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(PDO::class, static fn ($app): PDO =>
            $app->make(DatabaseManager::class)->connection('pgsql')->getPdo());
    }

    public function boot(): void
    {
        Auth::extend('scholyx', static fn ($app): ScholyxGuard => new ScholyxGuard(
            static fn () => $app->make('request'),
            static fn () => $app->make(SessionRepository::class),
        ));

        Gate::before(static function ($user, string $ability): ?bool {
            $accountId = is_array($user) ? ($user['id'] ?? null) : ($user->id ?? null);
            if (!is_string($accountId) || $accountId === '') {
                return null;
            }
            $repo = app(AccountRepository::class);
            if ($repo->hasRole($accountId, 'qtv')) {
                return true;
            }
            return $repo->hasPermission($accountId, $ability);
        });
    }
}
