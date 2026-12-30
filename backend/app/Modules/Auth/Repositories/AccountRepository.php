<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Repositories;

use PDO;

/**
 * AccountRepository — Persistence for `accounts`, `account_roles`, `role_permissions`, and `student_profiles`.
 * Exact port of `backend/src/modules/auth/repositories/account.repository.ts`.
 */
final class AccountRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findByIdForUpdate(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM accounts WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findByIdentifierForUpdate(string $identifier): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT * FROM accounts WHERE LOWER(email) = LOWER(:ident) OR phone = :ident FOR UPDATE'
        );
        $stmt->execute([':ident' => $identifier]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function findActiveIdByEmailForUpdate(string $email): ?string
    {
        $stmt = $this->pdo->prepare(
            "SELECT id FROM accounts WHERE LOWER(email) = LOWER(:email) AND status = 'active' FOR UPDATE"
        );
        $stmt->execute([':email' => $email]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? (string)$row['id'] : null;
    }

    public function findPendingIdByEmail(string $email): ?string
    {
        $stmt = $this->pdo->prepare(
            "SELECT id FROM accounts WHERE LOWER(email) = LOWER(:email) AND status = 'pending' LIMIT 1"
        );
        $stmt->execute([':email' => $email]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? (string)$row['id'] : null;
    }

    /**
     * @param array{
     *   fullName: string,
     *   email: string,
     *   grade: int,
     *   passwordHash: string,
     *   termsVersion: string,
     *   privacyVersion: string
     * } $input
     */
    public function createStudent(array $input): string
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO accounts(full_name, email, grade, password_hash, consent_terms_version, consent_privacy_version)
             VALUES (:full_name, :email, :grade, :password_hash, :terms, :privacy)
             RETURNING id'
        );
        $stmt->execute([
            ':full_name' => $input['fullName'],
            ':email' => $input['email'],
            ':grade' => $input['grade'],
            ':password_hash' => $input['passwordHash'],
            ':terms' => $input['termsVersion'],
            ':privacy' => $input['privacyVersion'],
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        $accountId = (string)$row['id'];

        $roleStmt = $this->pdo->prepare('INSERT INTO account_roles(account_id, role_id) VALUES (:acc_id, :role_id)');
        $roleStmt->execute([
            ':acc_id' => $accountId,
            ':role_id' => 'student',
        ]);

        $profStmt = $this->pdo->prepare('INSERT INTO student_profiles(account_id) VALUES (:acc_id)');
        $profStmt->execute([':acc_id' => $accountId]);

        return $accountId;
    }

    public function activate(string $accountId): void
    {
        $stmt = $this->pdo->prepare("UPDATE accounts SET status = 'active' WHERE id = :id");
        $stmt->execute([':id' => $accountId]);
    }

    public function registerSuccessfulLogin(string $accountId): void
    {
        $stmt = $this->pdo->prepare('UPDATE accounts SET last_login_at = NOW() WHERE id = :id');
        $stmt->execute([':id' => $accountId]);
    }

    public function resetPassword(string $accountId, string $passwordHash): void
    {
        $stmt = $this->pdo->prepare('UPDATE accounts SET password_hash = :hash WHERE id = :id');
        $stmt->execute([
            ':hash' => $passwordHash,
            ':id' => $accountId,
        ]);
    }

    /**
     * @return string[]
     */
    public function systemRoles(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT role_id FROM account_roles WHERE account_id = :id AND role_id IN ('qtv', 'qtnd', 'student')"
        );
        $stmt->execute([':id' => $accountId]);
        return array_map(static fn($r) => (string)$r['role_id'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function hasRole(string $accountId, string $role): bool
    {
        $stmt = $this->pdo->prepare(
            'SELECT 1 FROM account_roles WHERE account_id = :acc_id AND role_id = :role_id LIMIT 1'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':role_id' => $role,
        ]);
        return (bool)$stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function hasPermission(string $accountId, string $permission): bool
    {
        $stmt = $this->pdo->prepare(
            'SELECT 1 FROM account_roles ar
             JOIN role_permissions rp ON rp.role_id = ar.role_id
             WHERE ar.account_id = :acc_id AND rp.permission_id = :perm_id
             LIMIT 1'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':perm_id' => $permission,
        ]);
        return (bool)$stmt->fetch(PDO::FETCH_ASSOC);
    }
}
