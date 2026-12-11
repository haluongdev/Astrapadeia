<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use PDO;
use RuntimeException;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Tests\TestCaseHelper;

final class TransactionTest extends TestCaseHelper
{
    public function testHashUuidToIntMatchesTypeScriptBitwise32BitSignedHash(): void
    {
        $uuid = '550e8400-e29b-41d4-a716-446655440000';
        $hash = UnitOfWork::hashUuidToInt($uuid);
        $this->assertIsInt($hash);
        $this->assertGreaterThanOrEqual(-2147483648, $hash);
        $this->assertLessThanOrEqual(2147483647, $hash);

        // Verify deterministic hash value matches exact JS `(hash * 31 + charCode) | 0`
        $expected = 0;
        for ($i = 0; $i < strlen($uuid); $i++) {
            $expected = (($expected * 31) + ord($uuid[$i])) & 0xFFFFFFFF;
            if ($expected >= 0x80000000) {
                $expected -= 0x100000000;
            }
        }
        $this->assertSame($expected, $hash);
    }

    public function testContainerAndNestedTransactionsUseTheSamePostgresConnection(): void
    {
        $connection = \Illuminate\Support\Facades\DB::connection('pgsql');
        $this->assertSame($connection->getPdo(), app(PDO::class));

        $connection->transaction(function () use ($connection): void {
            $this->assertSame(1, $connection->transactionLevel());
            try {
                UnitOfWork::withTransaction(function (PDO $pdo) use ($connection): void {
                    $this->assertSame(2, $connection->transactionLevel());
                    $this->assertSame(app(PDO::class), $pdo);
                    throw new RuntimeException('Rollback inner savepoint');
                });
                $this->fail('Expected inner rollback');
            } catch (RuntimeException $e) {
                $this->assertSame('Rollback inner savepoint', $e->getMessage());
            }
            $this->assertSame(1, $connection->transactionLevel());
            $this->assertSame(1, $connection->getPdo()->query('SELECT 1')->fetchColumn());
        });
        $this->assertSame(0, $connection->transactionLevel());
    }

    public function testTransactionRollbackLeavesNoPartialDataAndAdvisoryLockSucceeds(): void
    {
        $tempEmail = 'rollback_test_' . bin2hex(random_bytes(4)) . '@scholyx.local';

        try {
            UnitOfWork::withTransaction(static function (PDO $tx) use ($tempEmail): void {
                UnitOfWork::acquireAdvisoryLock($tx, 20261121, UnitOfWork::hashUuidToInt($tempEmail));
                $stmt = $tx->prepare(
                    "INSERT INTO accounts (email, password_hash, full_name, grade, status, consent_terms_version, consent_privacy_version)
                     VALUES (:email, 'dummy_hash', 'Rollback User', 12, 'pending', '2026-01', '2026-01')"
                );
                $stmt->execute([':email' => $tempEmail]);
                throw new RuntimeException('Intentional failure to trigger rollback');
            });
            $this->fail('Expected RuntimeException was not thrown');
        } catch (RuntimeException $e) {
            $this->assertSame('Intentional failure to trigger rollback', $e->getMessage());
        }

        // Verify account row was rolled back
        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare('SELECT id FROM accounts WHERE email = :email');
        $stmt->execute([':email' => $tempEmail]);
        $this->assertFalse($stmt->fetch(PDO::FETCH_ASSOC));
    }
}
