<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV System Settings (`/api/admin/management/settings*`).
 */
final class AdminQtvSystemSettingsTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;

    /** @var array<string, mixed> */
    private array $originalSettings = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Settings Tester']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Settings Tester']);
        $this->studentUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Settings Tester']);

        $rows = DB::connection('pgsql')->select(
            "SELECT key, value, updated_by FROM system_settings WHERE key IN ('registration_enabled', 'minimum_password_length', 'session_idle_minutes', 'ai_enabled', 'vip_sales_enabled', 'free_practice_daily_limit', 'free_mistake_book_limit', 'free_ai_daily_limit', 'vip_ai_daily_limit')"
        );
        foreach ($rows as $row) {
            $this->originalSettings[(string)$row->key] = [
                'value' => $row->value,
                'updated_by' => $row->updated_by,
            ];
        }
    }

    protected function tearDown(): void
    {
        foreach ($this->originalSettings as $key => $orig) {
            DB::connection('pgsql')->update(
                'UPDATE system_settings SET value = ?::jsonb, updated_by = ? WHERE key = ?',
                [$orig['value'], $orig['updated_by'], $key]
            );
        }
        DB::connection('pgsql')->delete(
            "DELETE FROM audit_logs WHERE actor_id = ?::uuid AND action = 'SYSTEM_SETTING_UPDATE'",
            [$this->qtvUser['accountId']]
        );
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testSettingsAuthorizationAndAiApiKeyRedaction(): void
    {
        // Unauthenticated -> 401
        $unauth = $this->request('GET', '/api/admin/management/settings');
        $this->assertSame(401, $unauth['status']);

        // Student -> 403
        $studentRes = $this->request('GET', '/api/admin/management/settings', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $studentRes['status']);

        // QTND -> 403 on read & update
        $qtndRead = $this->request('GET', '/api/admin/management/settings', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndRead['status']);

        $qtndPut = $this->request('PUT', '/api/admin/management/settings/ai_enabled', [], ['value' => true], [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndPut['status']);

        // QTV -> 200 with metadata & history, never exposing ai_api_key
        $qtvRes = $this->request('GET', '/api/admin/management/settings', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $qtvRes['status']);
        $this->assertArrayHasKey('items', $qtvRes['body']);
        $this->assertArrayHasKey('history', $qtvRes['body']);

        $keys = array_map(static fn(array $item): string => (string)($item['key'] ?? ''), $qtvRes['body']['items']);
        $this->assertNotContains('ai_api_key', $keys);
        $this->assertContains('ai_enabled', $keys);

        foreach ($qtvRes['body']['items'] as $item) {
            $this->assertArrayHasKey('group', $item);
            $this->assertArrayHasKey('description', $item);
            $this->assertArrayHasKey('applied', $item);
            if ($item['key'] === 'ai_enabled') {
                $this->assertTrue($item['applied']);
            }
            if ($item['key'] === 'vip_sales_enabled') {
                $this->assertTrue($item['applied']);
            }
        }
    }

    public function testSettingsValidationAndAuditTrail(): void
    {
        // Invalid values -> 400
        $invalidCases = [
            ['key' => 'minimum_password_length', 'value' => 7],
            ['key' => 'minimum_password_length', 'value' => 129],
            ['key' => 'minimum_password_length', 'value' => '12'],
            ['key' => 'session_idle_minutes', 'value' => 4],
            ['key' => 'session_idle_minutes', 'value' => 241],
            ['key' => 'registration_enabled', 'value' => 'true'],
            ['key' => 'ai_enabled', 'value' => 1],
            ['key' => 'unknown_key', 'value' => true],
        ];

        foreach ($invalidCases as $case) {
            $res = $this->request(
                'PUT',
                '/api/admin/management/settings/' . $case['key'],
                [],
                ['value' => $case['value']],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(400, $res['status'], 'Expected 400 for key ' . $case['key']);
        }

        // Valid update -> 200 + audit log + history
        $updateRes = $this->request(
            'PUT',
            '/api/admin/management/settings/minimum_password_length',
            [],
            ['value' => 12],
            [],
            $this->qtvUser['cookies']
        );
        $this->assertSame(200, $updateRes['status']);
        $this->assertTrue($updateRes['body']['ok']);
        $this->assertSame('minimum_password_length', $updateRes['body']['key']);
        $this->assertSame(12, $updateRes['body']['value']);
        $this->assertTrue($updateRes['body']['applied']);

        $auditRows = DB::connection('pgsql')->select(
            "SELECT action, target_id, details FROM audit_logs WHERE actor_id = ?::uuid AND action = 'SYSTEM_SETTING_UPDATE' AND target_id = 'minimum_password_length' ORDER BY created_at DESC LIMIT 1",
            [$this->qtvUser['accountId']]
        );
        $this->assertCount(1, $auditRows);

        $listAfter = $this->request('GET', '/api/admin/management/settings', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $listAfter['status']);
        $this->assertNotEmpty($listAfter['body']['history']);
    }
}
