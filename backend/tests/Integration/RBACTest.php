<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Scholyx\Tests\TestCaseHelper;

final class RBACTest extends TestCaseHelper
{
    private array $studentUser;
    private array $qtndUser;
    private array $qtvUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->studentUser = $this->createAuthenticatedUser(['student']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd']);
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testStudentCannotAccessGradingQueueOrAdminEndpoints(): void
    {
        // Student lacks cms.grading
        $gradingRes = $this->request('GET', '/api/grading/queue', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $gradingRes['status']);
        $this->assertSame('FORBIDDEN', $gradingRes['body']['code']);

        // Student lacks qtv role
        $adminRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $adminRes['status']);
        $this->assertSame('FORBIDDEN', $adminRes['body']['code']);
    }

    public function testContentManagerQtndCanAccessManualEssayGradingQueue(): void
    {
        $gradingRes = $this->request('GET', '/api/grading/queue', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(200, $gradingRes['status']);
        $this->assertArrayHasKey('items', $gradingRes['body']);
    }

    public function testAdminQtvCanAccessAdminOverviewAndAccountsList(): void
    {
        $overviewRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $overviewRes['status']);
        $this->assertArrayHasKey('accounts', $overviewRes['body']);
        $this->assertArrayHasKey('roles', $overviewRes['body']);

        $usersRes = $this->request('GET', '/api/admin/accounts', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $usersRes['status']);
        $this->assertArrayHasKey('items', $usersRes['body']);
        $this->assertNotEmpty($usersRes['body']['items']);
    }
}
