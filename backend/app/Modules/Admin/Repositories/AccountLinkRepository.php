<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Repositories;

use PDO;

/**
 * AccountLinkRepository — Persistence for one-shot admin account links (`admin_account_links`)
 * and internal account provisioning.
 */
final class AccountLinkRepository
{
    public const LINK_TTL_MINUTES = 30;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function findAccountIdByEmail(string $email): ?string
    {
        $stmt = $this->pdo->prepare('SELECT id FROM accounts WHERE lower(email) = lower(:email) LIMIT 1');
        $stmt->execute([':email' => $email]);
        $id = $stmt->fetchColumn();
        return is_string($id) && $id !== '' ? $id : null;
    }

    public function createPendingInternalAccount(string $fullName, string $email, string $passwordHash, string $role): string
    {
        $stmt = $this->pdo->prepare(
            "INSERT INTO accounts(full_name, email, password_hash, status, consent_terms_version, consent_privacy_version)
             VALUES (:name, :email, :hash, 'pending', 'not-accepted', 'not-accepted')
             RETURNING id"
        );
        $stmt->execute([
            ':name' => $fullName,
            ':email' => $email,
            ':hash' => $passwordHash,
        ]);
        $id = (string)$stmt->fetchColumn();

        $this->pdo->prepare('INSERT INTO account_roles(account_id, role_id) VALUES (:acc, :role)')
            ->execute([':acc' => $id, ':role' => $role]);

        return $id;
    }

    /**
     * @return array{id: string, full_name: string|null, email: string|null, status: string}|null
     */
    public function findAccountForUpdate(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, full_name, email, status FROM accounts WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function issue(string $accountId, string $purpose, string $tokenHash, string $createdBy): void
    {
        $this->pdo->prepare(
            'UPDATE admin_account_links SET used_at = NOW() WHERE account_id = :acc AND purpose = :purpose AND used_at IS NULL'
        )->execute([':acc' => $accountId, ':purpose' => $purpose]);

        $ttl = self::LINK_TTL_MINUTES;
        $this->pdo->prepare(
            "INSERT INTO admin_account_links(account_id, purpose, token_hash, expires_at, created_by)
             VALUES (:acc, :purpose, :hash, NOW() + INTERVAL '{$ttl} minutes', :actor)"
        )->execute([
            ':acc' => $accountId,
            ':purpose' => $purpose,
            ':hash' => $tokenHash,
            ':actor' => $createdBy,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findUsableForUpdate(string $tokenHash, string $purpose): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT l.id, l.account_id, l.purpose, a.status
             FROM admin_account_links l
             JOIN accounts a ON a.id = l.account_id
             WHERE l.token_hash = :hash AND l.used_at IS NULL AND l.expires_at > NOW() AND l.purpose = :purpose
             FOR UPDATE OF l, a'
        );
        $stmt->execute([':hash' => $tokenHash, ':purpose' => $purpose]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function acceptInvite(string $accountId, string $passwordHash): void
    {
        $this->pdo->prepare(
            "UPDATE accounts
             SET password_hash = :hash, status = 'active',
                 consent_terms_version = 'accepted-on-invite',
                 consent_privacy_version = 'accepted-on-invite',
                 consent_at = NOW()
             WHERE id = :id"
        )->execute([':hash' => $passwordHash, ':id' => $accountId]);
    }

    public function completeReset(string $accountId, string $passwordHash): void
    {
        $this->pdo->prepare('UPDATE accounts SET password_hash = :hash WHERE id = :id')
            ->execute([':hash' => $passwordHash, ':id' => $accountId]);
    }

    public function markAllUsed(string $accountId): void
    {
        $this->pdo->prepare('UPDATE admin_account_links SET used_at = NOW() WHERE account_id = :id AND used_at IS NULL')
            ->execute([':id' => $accountId]);
    }
}
