<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('scholyx.student.{accountId}', static function ($user, string $accountId): bool {
    $currentId = is_array($user) ? ($user['id'] ?? '') : ($user->id ?? '');
    return (string)$currentId !== '' && (string)$currentId === $accountId;
});

Broadcast::channel('scholyx.exam.{attemptId}', static function ($user, string $attemptId): bool {
    $currentId = is_array($user) ? ($user['id'] ?? '') : ($user->id ?? '');
    return (string)$currentId !== '';
});
