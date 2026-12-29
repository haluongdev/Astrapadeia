<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Scholyx\Modules\Admin\Repositories\RbacRepository;
use Scholyx\Modules\Admin\Services\RbacService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Phase 1 (QTV <-> QTND):
 * - Separation of Duties (SoD) permission containment & 9 locked QTV core permissions.
 * - Atomic system role replacement (`mode = 'replace'`), blocking conflicting system role stacking (`409`),
 *   preserving custom role flexibility, and immediate session revocation.
 * - Strict isolation of `PATCH /api/ai/observability/feedback/{messageId}` (QTND write vs QTV read-only).
 * - Granular permission-based authorization on `/api/admin/sys/*`, `/api/admin/management/vip/report*`,
 *   `cms.rules` (exam matrices), and `cms.reports` (CMS audit & AI observability read).
 * - Real-time `roles` + `permissions` in `/api/auth/login` & `/api/auth/me`.
 */
final class Phase1QtvQtndSodAndRbacSyncTest extends TestCaseHelper
{
    /** @var array<string, mixed> */
    private array $qtv = [];
    /** @var array<string, mixed> */
    private array $qtnd = [];
    /** @var array<string, mixed> */
    private array $student = [];
    /** @var string[] */
    private array $extraAccounts = [];
    /** @var string[] */
    private array $createdRoles = [];
    /** @var int[] */
    private array $createdMessageIds = [];
    /** @var string[] */
    private array $createdSessionIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtv = $this->createPureRoleUser('qtv');
        $this->qtnd = $this->createPureRoleUser('qtnd');
        $this->student = $this->createAuthenticatedUser();
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();

        foreach ($this->createdMessageIds as $msgId) {
            try {
                $pdo->prepare('DELETE FROM tin_nhan_ai WHERE ma_tin_nhan = :id')->execute([':id' => $msgId]);
            } catch (\Throwable) {
            }
        }
        foreach ($this->createdSessionIds as $sid) {
            try {
                $pdo->prepare('DELETE FROM phien_hoi_thoai WHERE ma_phien = :id')->execute([':id' => $sid]);
            } catch (\Throwable) {
            }
        }

        $allAccountIds = array_filter([
            $this->qtv['accountId'] ?? null,
            $this->qtnd['accountId'] ?? null,
            $this->student['accountId'] ?? null,
            ...$this->extraAccounts,
        ]);
        foreach ($allAccountIds as $accId) {
            $this->cleanupTestAccount((string)$accId);
        }

        foreach ($this->createdRoles as $roleId) {
            try {
                $pdo->prepare('DELETE FROM account_roles WHERE role_id = :r')->execute([':r' => $roleId]);
                $pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute([':r' => $roleId]);
                $pdo->prepare('DELETE FROM roles WHERE id = :r')->execute([':r' => $roleId]);
            } catch (\Throwable) {
            }
        }

        parent::tearDown();
    }

    /**
     * Create an authenticated account holding ONLY the single specified system role (no stray `student` row).
     *
     * @return array<string, mixed>
     */
    private function createPureRoleUser(string $role): array
    {
        $user = $this->createAuthenticatedUser([$role]);
        if ($role !== 'student') {
            DB::connection('pgsql')->table('account_roles')
                ->where('account_id', $user['accountId'])
                ->where('role_id', 'student')
                ->delete();
        }
        return $user;
    }

    public function testQtvAllNineCorePermissionsCannotBeRemoved(): void
    {
        $repo = new RbacRepository(DatabaseConnection::getInstance());
        $currentQtvPerms = $repo->rolePermissions('qtv');

        foreach (RbacService::QTV_CORE_PERMISSIONS as $corePerm) {
            $this->assertContains($corePerm, $currentQtvPerms, "Seeded qtv role must hold {$corePerm}");

            $missingOne = array_values(array_filter(
                $currentQtvPerms,
                static fn(string $p): bool => $p !== $corePerm
            ));

            $res = $this->request(
                'PUT',
                '/api/admin/rbac/roles/qtv/permissions',
                [],
                ['permissions' => $missingOne],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(400, $res['status'], "Removing core QTV permission {$corePerm} must be rejected with 400");
            $this->assertStringContainsString($corePerm, (string)($res['body']['error'] ?? ''));
        }
    }

    public function testSodBlocksCrossDomainPermissionsOnSystemRolesAndKeepsCustomRolesFlexible(): void
    {
        $repo = new RbacRepository(DatabaseConnection::getInstance());
        $qtvPerms = $repo->rolePermissions('qtv');
        $qtndPerms = $repo->rolePermissions('qtnd');
        $studentPerms = $repo->rolePermissions('student');

        // 1. QTV cannot receive editorial/study permissions
        foreach (['cms.lessons', 'cms.rag', 'feedback.manage', 'study.practice', 'ai.self'] as $forbiddenForQtv) {
            $res = $this->request(
                'PUT',
                '/api/admin/rbac/roles/qtv/permissions',
                [],
                ['permissions' => array_values(array_unique([...$qtvPerms, $forbiddenForQtv]))],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(409, $res['status'], "QTV must not be granted {$forbiddenForQtv}");
            $this->assertSame('SOD_PERMISSION_CONFLICT', $res['body']['code'] ?? null);
        }

        // 2. QTND cannot receive system/admin/vip/study permissions
        foreach (['admin.accounts', 'rbac.manage', 'system.audit', 'vip.plans', 'vip.revenue', 'study.practice'] as $forbiddenForQtnd) {
            $res = $this->request(
                'PUT',
                '/api/admin/rbac/roles/qtnd/permissions',
                [],
                ['permissions' => array_values(array_unique([...$qtndPerms, $forbiddenForQtnd]))],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(409, $res['status'], "QTND must not be granted {$forbiddenForQtnd}");
            $this->assertSame('SOD_PERMISSION_CONFLICT', $res['body']['code'] ?? null);
        }

        // 3. Student cannot receive admin/rbac/system/cms/vip-management permissions
        foreach (['cms.lessons', 'admin.accounts', 'system.config', 'vip.plans', 'feedback.manage'] as $forbiddenForStudent) {
            $res = $this->request(
                'PUT',
                '/api/admin/rbac/roles/student/permissions',
                [],
                ['permissions' => array_values(array_unique([...$studentPerms, $forbiddenForStudent]))],
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(409, $res['status'], "Student must not be granted {$forbiddenForStudent}");
            $this->assertSame('SOD_PERMISSION_CONFLICT', $res['body']['code'] ?? null);
        }

        // 4. Custom roles remain flexible (can combine permissions and be granted/revoked cleanly)
        $customRole = 'ops_audit_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $customRole;

        $createRes = $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $customRole,
            'description' => 'Custom auditor combining system.audit and cms.reports',
        ], [], $this->qtv['cookies']);
        $this->assertSame(201, $createRes['status']);

        $setPermRes = $this->request('PUT', "/api/admin/rbac/roles/{$customRole}/permissions", [], [
            'permissions' => ['system.audit', 'cms.reports'],
        ], [], $this->qtv['cookies']);
        $this->assertSame(200, $setPermRes['status']);

        $grantCustom = $this->request('POST', "/api/admin/rbac/accounts/{$this->student['accountId']}/role", [], [
            'role' => $customRole,
            'mode' => 'grant',
        ], [], $this->qtv['cookies']);
        $this->assertSame(200, $grantCustom['status']);
        $this->assertContains($customRole, $grantCustom['body']['roles'] ?? []);

        $revokeCustom = $this->request('POST', "/api/admin/rbac/accounts/{$this->student['accountId']}/role", [], [
            'role' => $customRole,
            'mode' => 'revoke',
        ], [], $this->qtv['cookies']);
        $this->assertSame(200, $revokeCustom['status']);
        $this->assertNotContains($customRole, $revokeCustom['body']['roles'] ?? []);
    }

    public function testAtomicSystemRoleReplaceBlocksConflictingGrantAndRevokesSessions(): void
    {
        $target = $this->createAuthenticatedUser();
        $this->extraAccounts[] = $target['accountId'];

        // Confirm target session is live before role transition
        $meBefore = $this->request('GET', '/api/auth/me', [], null, [], $target['cookies']);
        $this->assertSame(200, $meBefore['status']);
        $this->assertSame('student', $meBefore['body']['user']['role'] ?? null);

        // 1. Stacking `qtnd` onto `student` via `grant` must fail with 409 SOD_SYSTEM_ROLE_CONFLICT
        $conflictGrant = $this->request('POST', "/api/admin/rbac/accounts/{$target['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'grant',
        ], [], $this->qtv['cookies']);
        $this->assertSame(409, $conflictGrant['status']);
        $this->assertSame('SOD_SYSTEM_ROLE_CONFLICT', $conflictGrant['body']['code'] ?? null);

        // 2. Non-QTV (`qtnd`) cannot use `replace` (403)
        $nonQtvReplace = $this->request('POST', "/api/admin/rbac/accounts/{$target['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'replace',
        ], [], $this->qtnd['cookies']);
        $this->assertSame(403, $nonQtvReplace['status']);

        // 3. QTV cannot self-demote via `replace`
        $selfReplace = $this->request('POST', "/api/admin/rbac/accounts/{$this->qtv['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'replace',
        ], [], $this->qtv['cookies']);
        $this->assertSame(400, $selfReplace['status']);

        // 4. QTV atomically replaces `student` -> `qtnd`
        $replaceToQtnd = $this->request('POST', "/api/admin/rbac/accounts/{$target['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'replace',
        ], [], $this->qtv['cookies']);
        $this->assertSame(200, $replaceToQtnd['status']);
        $this->assertSame(['qtnd'], $replaceToQtnd['body']['roles'] ?? null);

        // 5. Previous session cookie is revoked immediately (no zombie session!)
        $meAfter = $this->request('GET', '/api/auth/me', [], null, [], $target['cookies']);
        $this->assertSame(401, $meAfter['status']);

        // 6. Audit log records RBAC_ROLE_REPLACE with before/after roles
        $auditRow = DB::connection('pgsql')->table('audit_logs')
            ->where('action', 'RBAC_ROLE_REPLACE')
            ->where('target_id', $target['accountId'])
            ->orderByDesc('id')
            ->first();
        $this->assertNotNull($auditRow, 'Audit log must record RBAC_ROLE_REPLACE');
        $details = is_string($auditRow->details) ? json_decode($auditRow->details, true) : (array)$auditRow->details;
        $this->assertSame(['student'], $details['before'] ?? null);
        $this->assertSame(['qtnd'], $details['after'] ?? null);

        // 7. Re-applying replace with the exact same system role returns 409
        $dupReplace = $this->request('POST', "/api/admin/rbac/accounts/{$target['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'replace',
        ], [], $this->qtv['cookies']);
        $this->assertSame(409, $dupReplace['status']);

        // 8. Replacing with a non-system role fails with 400
        $customRole = 'non_sys_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $customRole;
        $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $customRole,
            'description' => 'Non-system role for replace validation',
        ], [], $this->qtv['cookies']);
        $invalidReplace = $this->request('POST', "/api/admin/rbac/accounts/{$target['accountId']}/role", [], [
            'role' => $customRole,
            'mode' => 'replace',
        ], [], $this->qtv['cookies']);
        $this->assertSame(400, $invalidReplace['status']);
    }

    public function testAiFeedbackPatchIsStrictlyIsolatedToQtndWhileQtvRemainsReadOnly(): void
    {
        $db = DB::connection('pgsql');
        $sessionId = 'PH_SOD_' . bin2hex(random_bytes(5));
        $db->table('phien_hoi_thoai')->insert([
            'ma_phien' => $sessionId,
            'ma_tai_khoan' => $this->student['accountId'],
            'tieu_de' => 'SoD Feedback Isolation Test',
            'so_tin_nhan' => 1,
        ]);
        $this->createdSessionIds[] = $sessionId;

        $msgId = (int)$db->table('tin_nhan_ai')->insertGetId([
            'ma_phien' => $sessionId,
            'ben_gui' => 'ai',
            'noi_dung' => 'Câu trả lời AI thử nghiệm tách bạch SoD.',
            'huu_ich' => false,
            'bao_cao_sai' => 'Thiếu công thức nguyên hàm chuẩn',
            'bao_cao_luc' => DB::raw('NOW()'),
            'xu_ly_trang_thai' => 'open',
        ], 'ma_tin_nhan');
        $this->createdMessageIds[] = $msgId;

        // QTV can monitor (GET list + JSONL export)
        $qtvList = $this->request('GET', '/api/ai/observability/feedback', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $qtvList['status']);

        $qtvExport = $this->request('GET', '/api/ai/observability/feedback/export.jsonl', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $qtvExport['status']);

        // QTV MUST be blocked from mutating editorial triage status (403 FORBIDDEN)
        $qtvPatch = $this->request(
            'PATCH',
            "/api/ai/observability/feedback/{$msgId}",
            [],
            ['status' => 'resolved', 'resolutionNote' => 'QTV should not mutate'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(403, $qtvPatch['status']);

        // QTND CAN resolve editorial feedback triage (200 OK)
        $qtndPatch = $this->request(
            'PATCH',
            "/api/ai/observability/feedback/{$msgId}",
            [],
            ['status' => 'resolved', 'resolutionNote' => 'QTND đã cập nhật tài liệu RAG'],
            [],
            $this->qtnd['cookies']
        );
        $this->assertSame(200, $qtndPatch['status']);
    }

    public function testGranularSystemVipAndCmsRulesReportsPermissions(): void
    {
        $createScopedUser = function (array $perms): array {
            $roleId = 'scoped_' . bin2hex(random_bytes(3));
            $this->createdRoles[] = $roleId;

            $c = $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $roleId,
                'description' => 'Scoped permission verification role',
            ], [], $this->qtv['cookies']);
            $this->assertSame(201, $c['status']);

            $s = $this->request('PUT', "/api/admin/rbac/roles/{$roleId}/permissions", [], [
                'permissions' => $perms,
            ], [], $this->qtv['cookies']);
            $this->assertSame(200, $s['status']);

            $u = $this->createAuthenticatedUser([$roleId]);
            $this->extraAccounts[] = $u['accountId'];
            return $u;
        };

        // 1. `/api/admin/sys/*` respects individual permissions (`system.audit` vs `system.stats` vs `system.deletions`)
        $auditOnly = $createScopedUser(['system.audit']);
        $this->assertSame(200, $this->request('GET', '/api/admin/sys/audit', [], null, [], $auditOnly['cookies'])['status']);
        $this->assertSame(200, $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $auditOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/sys/overview', [], null, [], $auditOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/sys/deletion-requests', [], null, [], $auditOnly['cookies'])['status']);

        // 2. `/api/admin/management/vip/report*` requires `vip.revenue` (not `vip.transactions`)
        $txOnly = $createScopedUser(['vip.transactions']);
        $this->assertSame(200, $this->request('GET', '/api/admin/management/vip/transactions', [], null, [], $txOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/report', [], null, [], $txOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/reports', [], null, [], $txOnly['cookies'])['status']);

        $revOnly = $createScopedUser(['vip.revenue']);
        $this->assertSame(200, $this->request('GET', '/api/admin/management/vip/report', [], null, [], $revOnly['cookies'])['status']);
        $this->assertSame(200, $this->request('GET', '/api/admin/management/vip/reports', [], null, [], $revOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/transactions', [], null, [], $revOnly['cookies'])['status']);

        // 3. `cms.rules` grants matrix/availability routes without exposing `cms.questions` banks
        $rulesOnly = $createScopedUser(['cms.rules']);
        $this->assertSame(200, $this->request('GET', '/api/cms/qtnd/matrices', [], null, [], $rulesOnly['cookies'])['status']);
        $this->assertSame(200, $this->request('GET', '/api/ai/exam/availability', ['subjectId' => 'TOAN'], null, [], $rulesOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/cms/qtnd/banks', [], null, [], $rulesOnly['cookies'])['status']);

        // 4. `cms.reports` grants CMS audit & AI observability read routes without editorial write
        $reportsOnly = $createScopedUser(['cms.reports']);
        $this->assertSame(200, $this->request('GET', '/api/cms/audit', [], null, [], $reportsOnly['cookies'])['status']);
        $this->assertSame(200, $this->request('GET', '/api/ai/observability/summary', [], null, [], $reportsOnly['cookies'])['status']);
        $this->assertSame(200, $this->request('GET', '/api/ai/observability/feedback', [], null, [], $reportsOnly['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/cms/lesson-catalog', [], null, [], $reportsOnly['cookies'])['status']);
    }

    public function testAuthLoginAndMeReturnLiveRolesAndPermissionsReflectingDynamicRevocation(): void
    {
        $repo = new RbacRepository(DatabaseConnection::getInstance());
        $originalQtndPerms = $repo->rolePermissions('qtnd');
        $this->assertContains('cms.lessons', $originalQtndPerms);

        // 1. `/api/auth/login` returns full `roles` + `permissions`
        $loginRes = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $this->qtnd['email'],
            'password' => 'StrongPass!2026',
        ]);
        $this->assertSame(200, $loginRes['status']);
        $this->assertSame('qtnd', $loginRes['body']['user']['role'] ?? null);
        $this->assertSame(['qtnd'], $loginRes['body']['user']['roles'] ?? null);
        $this->assertIsArray($loginRes['body']['user']['permissions'] ?? null);
        $this->assertContains('cms.lessons', $loginRes['body']['user']['permissions']);

        $freshCookies = [];
        foreach ($loginRes['cookies'] as $cookie) {
            if (is_array($cookie) && isset($cookie['name'], $cookie['value'])) {
                $freshCookies[(string)$cookie['name']] = (string)$cookie['value'];
            }
        }
        $this->assertNotEmpty($freshCookies['sx_session'] ?? null);

        // 2. `/api/auth/me` matches live permissions and `/api/cms/lesson-catalog` returns 200
        $meBefore = $this->request('GET', '/api/auth/me', [], null, [], $freshCookies);
        $this->assertSame(200, $meBefore['status']);
        $this->assertContains('cms.lessons', $meBefore['body']['user']['permissions'] ?? []);
        $this->assertSame(200, $this->request('GET', '/api/cms/lesson-catalog', [], null, [], $freshCookies)['status']);

        try {
            // 3. QTV dynamically revokes `cms.lessons` from role `qtnd`
            $withoutLessons = array_values(array_filter(
                $originalQtndPerms,
                static fn(string $p): bool => $p !== 'cms.lessons'
            ));
            $revokeRes = $this->request('PUT', '/api/admin/rbac/roles/qtnd/permissions', [], [
                'permissions' => $withoutLessons,
            ], [], $this->qtv['cookies']);
            $this->assertSame(200, $revokeRes['status']);

            // 4. `/api/auth/me` immediately reflects removed permission & API rejects with 403
            $meAfter = $this->request('GET', '/api/auth/me', [], null, [], $freshCookies);
            $this->assertSame(200, $meAfter['status']);
            $this->assertNotContains('cms.lessons', $meAfter['body']['user']['permissions'] ?? []);
            $this->assertSame(403, $this->request('GET', '/api/cms/lesson-catalog', [], null, [], $freshCookies)['status']);
        } finally {
            // Always restore baseline QTND permissions
            $restoreRes = $this->request('PUT', '/api/admin/rbac/roles/qtnd/permissions', [], [
                'permissions' => $originalQtndPerms,
            ], [], $this->qtv['cookies']);
            $this->assertSame(200, $restoreRes['status']);
        }

        // 5. After restoration, permission is immediately active again
        $meRestored = $this->request('GET', '/api/auth/me', [], null, [], $freshCookies);
        $this->assertSame(200, $meRestored['status']);
        $this->assertContains('cms.lessons', $meRestored['body']['user']['permissions'] ?? []);
        $this->assertSame(200, $this->request('GET', '/api/cms/lesson-catalog', [], null, [], $freshCookies)['status']);
    }
}
