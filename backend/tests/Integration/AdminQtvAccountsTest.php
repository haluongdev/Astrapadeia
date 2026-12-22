<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV Accounts Management (`/api/admin/accounts*`, `/api/admin/audit`).
 */
final class AdminQtvAccountsTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;
    private array $targetUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Accounts Tester']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Tester']);
        $this->studentUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Tester']);
        $this->targetUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Alpha Target User']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->targetUser['accountId']);
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testAccountsAuthorizationMatrix(): void
    {
        // Unauthenticated -> 401
        $unauth = $this->request('GET', '/api/admin/accounts');
        $this->assertSame(401, $unauth['status']);

        // Student -> 403
        $studentRes = $this->request('GET', '/api/admin/accounts', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $studentRes['status']);

        // QTND -> 403
        $qtndRes = $this->request('GET', '/api/admin/accounts', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndRes['status']);

        // Non-QTV cannot force-logout or lock accounts
        $qtndManage = $this->request('POST', "/api/admin/accounts/{$this->targetUser['accountId']}/force-logout", [], [
            'reason' => 'Unauthorized test',
        ], [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndManage['status']);

        // QTV -> 200
        $qtvRes = $this->request('GET', '/api/admin/accounts', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $qtvRes['status']);
        $this->assertArrayHasKey('items', $qtvRes['body']);
        $this->assertArrayHasKey('summary', $qtvRes['body']);
        $this->assertArrayHasKey('total', $qtvRes['body']);
    }

    public function testSearchFilterPaginationSortAndNoSensitiveLeak(): void
    {
        // Search by full_name
        $searchRes = $this->request('GET', '/api/admin/accounts', [
            'q' => 'Alpha Target User',
            'status' => 'active',
            'role' => 'student',
            'page' => '1',
            'limit' => '10',
            'sort' => 'full_name',
            'direction' => 'asc',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $searchRes['status']);
        $this->assertGreaterThanOrEqual(1, $searchRes['body']['total']);

        $found = null;
        foreach ($searchRes['body']['items'] as $row) {
            if ($row['id'] === $this->targetUser['accountId']) {
                $found = $row;
            }
            $this->assertArrayNotHasKey('password_hash', $row);
            $this->assertArrayNotHasKey('token_hash', $row);
            $this->assertArrayHasKey('lock_reason', $row);
            $this->assertArrayHasKey('last_login_at', $row);
            $this->assertArrayHasKey('anonymized_at', $row);
        }
        $this->assertNotNull($found);

        // Invalid sort / direction / status -> 400
        foreach ([
            ['sort' => 'password_hash'],
            ['sort' => 'created_at; DROP TABLE accounts'],
            ['direction' => 'sideways'],
            ['status' => 'unknown_status'],
        ] as $badQuery) {
            $bad = $this->request('GET', '/api/admin/accounts', $badQuery, null, [], $this->qtvUser['cookies']);
            $this->assertSame(400, $bad['status']);
        }
    }

    public function testLockUnlockForceLogoutAuditAndAnonymizedGuard(): void
    {
        $targetId = $this->targetUser['accountId'];

        // 1. Lock account with reason
        $lockRes = $this->request('POST', "/api/admin/accounts/{$targetId}/lock", [], [
            'reason' => 'Vi phạm quy chế kiểm tra bảo mật QTV',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $lockRes['status']);
        $this->assertSame('locked', $lockRes['body']['status']);

        // Verify lock_reason returned in list
        $listLocked = $this->request('GET', '/api/admin/accounts', [
            'q' => $this->targetUser['email'],
            'status' => 'locked',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $listLocked['status']);
        $this->assertSame('Vi phạm quy chế kiểm tra bảo mật QTV', $listLocked['body']['items'][0]['lock_reason']);

        // 2. Unlock account
        $unlockRes = $this->request('POST', "/api/admin/accounts/{$targetId}/unlock", [], [
            'reason' => 'Đã xác minh và mở khóa lại tài khoản',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $unlockRes['status']);
        $this->assertSame('active', $unlockRes['body']['status']);

        // 3. Force logout revokes session (re-create an active session after unlock)
        $freshToken = \Scholyx\Shared\Security\Hash::generateRandomToken(32);
        (new \Scholyx\Modules\Auth\Repositories\SessionRepository(\Scholyx\Shared\Database\DatabaseConnection::getInstance()))
            ->create($targetId, \Scholyx\Shared\Security\Hash::sha256($freshToken));
        $logoutRes = $this->request('POST', "/api/admin/accounts/{$targetId}/force-logout", [], [
            'reason' => 'Thu hồi phiên kiểm thử',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $logoutRes['status']);
        $this->assertGreaterThanOrEqual(1, $logoutRes['body']['revokedSessions']);

        // 4. Recent audit log includes actor_email and no password/secret
        $auditRes = $this->request('GET', '/api/admin/audit', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $auditRes['status']);
        $this->assertNotEmpty($auditRes['body']['items']);
        $first = $auditRes['body']['items'][0];
        $this->assertArrayHasKey('actor_email', $first);

        // 5. Anonymized account cannot be locked, unlocked, disabled or force-logged-out
        $conn = DB::connection('pgsql');
        $pdo = $conn->getPdo();
        $initialTxLevel = $conn->transactionLevel();
        $conn->beginTransaction();
        try {
            $pdo->prepare("UPDATE accounts SET status = 'anonymized', anonymized_at = NOW(), lock_reason = NULL WHERE id = :id")
                ->execute([':id' => $targetId]);

            foreach (['lock', 'unlock', 'disable', 'force-logout'] as $act) {
                $anonRes = $this->request('POST', "/api/admin/accounts/{$targetId}/{$act}", [], [
                    'reason' => 'Thao tác không hợp lệ trên tài khoản ẩn danh',
                ], [], $this->qtvUser['cookies']);
                $this->assertSame(400, $anonRes['status']);
            }
        } finally {
            while ($conn->transactionLevel() > $initialTxLevel) {
                $conn->rollBack();
            }
        }
    }
}
