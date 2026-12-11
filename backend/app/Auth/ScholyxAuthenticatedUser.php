<?php

declare(strict_types=1);

namespace App\Auth;

use Illuminate\Contracts\Auth\Authenticatable;

/** A session-backed identity; password and remember-me credentials are not loaded. */
final class ScholyxAuthenticatedUser implements Authenticatable
{
    public readonly string $id;

    public function __construct(private readonly array $account)
    {
        $this->id = (string) $account['id'];
    }

    public function toScholyxAccount(): array { return $this->account; }
    public function getAuthIdentifierName(): string { return 'id'; }
    public function getAuthIdentifier(): string { return $this->id; }
    public function getAuthPasswordName(): string { return 'password'; }
    public function getAuthPassword(): ?string { return null; }
    public function getRememberToken(): ?string { return null; }
    public function setRememberToken($value): void {}
    public function getRememberTokenName(): string { return ''; }
}
