<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\ScholyxGuard;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\DatabaseManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use PDO;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;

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

        $this->configureRateLimiters();
    }

    private function configureRateLimiters(): void
    {
        $extractIdentity = static function (Request $request): string {
            $body = ScholyxRequestInput::body($request);
            $raw = $body['identifier'] ?? $body['email'] ?? $request->input('identifier') ?? $request->input('email') ?? null;
            if (is_string($raw) && trim($raw) !== '') {
                return strtolower(trim($raw));
            }
            $token = $body['token'] ?? $request->input('token') ?? null;
            if (is_string($token) && trim($token) !== '') {
                return 'tok:' . substr(hash('sha256', trim($token)), 0, 16);
            }
            return 'anon';
        };

        $isLocalLoopback = static function (string $ip): bool {
            return in_array($ip, ['127.0.0.1', '::1', 'localhost'], true);
        };

        // Chặn brute-force đăng nhập, kích hoạt OTP, đặt lại mật khẩu & admin-password-link
        // Khóa theo cặp (route + IP + email/identifier đã chuẩn hóa) + trần IP hợp lý.
        RateLimiter::for('auth-sensitive', static function (Request $request) use ($extractIdentity, $isLocalLoopback): array {
            $ip = (string) ($request->ip() ?: '127.0.0.1');
            $ident = $extractIdentity($request);
            $routeKey = strtolower(trim($request->path(), '/'));
            $ipCap = (app()->environment('production') || !$isLocalLoopback($ip)) ? 60 : 600;

            return [
                Limit::perMinute(10)->by("auth-sensitive:{$routeKey}:{$ip}|{$ident}"),
                Limit::perMinute($ipCap)->by("auth-sensitive-ip:{$ip}"),
            ];
        });

        // Chặn spam đăng ký & gửi lại OTP / quên mật khẩu
        RateLimiter::for('auth-otp', static function (Request $request) use ($extractIdentity, $isLocalLoopback): array {
            $ip = (string) ($request->ip() ?: '127.0.0.1');
            $ident = $extractIdentity($request);
            $routeKey = strtolower(trim($request->path(), '/'));
            $ipCap = (app()->environment('production') || !$isLocalLoopback($ip)) ? 30 : 300;

            return [
                Limit::perMinute(5)->by("auth-otp:{$routeKey}:{$ip}|{$ident}"),
                Limit::perMinute($ipCap)->by("auth-otp-ip:{$ip}"),
            ];
        });

        // Giới hạn tốc độ tải tệp lên kho lưu trữ `/api/storage/upload` theo tài khoản (hoặc IP)
        RateLimiter::for('storage-upload', static function (Request $request): Limit {
            $actorId = ScholyxRequestInput::actorId($request);
            $key = $actorId !== '' ? ('acc:' . $actorId) : ('ip:' . (string) ($request->ip() ?: '127.0.0.1'));
            return Limit::perMinute(30)->by('storage-upload:' . $key);
        });
    }
}
