<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV Deletion Requests (`/api/admin/sys/deletion-requests`, `/api/admin/management/deletion-requests/{id}/review`).
 */
final class AdminQtvDeletionRequestsTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;

    /** @var array<int, string> */
    private array $createdRequestIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Deletion Tester']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Deletion Tester']);
        $this->studentUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Deletion Tester']);
    }

    protected function tearDown(): void
    {
        foreach ($this->createdRequestIds as $id) {
            DB::connection('pgsql')->delete('DELETE FROM deletion_requests WHERE id = ?::uuid', [$id]);
        }
        DB::connection('pgsql')->delete(
            "DELETE FROM audit_logs WHERE actor_id = ?::uuid AND action = 'DATA_DELETION_REVIEW'",
            [$this->qtvUser['accountId']]
        );
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testDeletionRequestsAuthFilterAndReviewWorkflow(): void
    {
        $unauth = $this->request('GET', '/api/admin/sys/deletion-requests');
        $this->assertSame(401, $unauth['status']);

        $qtndRes = $this->request('GET', '/api/admin/sys/deletion-requests', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndRes['status']);

        $reqRow = DB::connection('pgsql')->selectOne(
            "INSERT INTO deletion_requests (account_id, reason, status, created_at)
             VALUES (?::uuid, 'Test deletion request reason', 'new', NOW())
             RETURNING id",
            [$this->studentUser['accountId']]
        );
        $requestId = (string)$reqRow->id;
        $this->createdRequestIds[] = $requestId;

        // Invalid status filter -> 400
        $badFilter = $this->request('GET', '/api/admin/sys/deletion-requests', ['status' => 'invalid'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badFilter['status']);

        // List with filter & summary
        $listRes = $this->request('GET', '/api/admin/sys/deletion-requests', [
            'status' => 'new',
            'q' => $this->studentUser['email'],
            'page' => '1',
            'limit' => '10',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $listRes['status']);
        $this->assertArrayHasKey('items', $listRes['body']);
        $this->assertArrayHasKey('summary', $listRes['body']);
        $this->assertGreaterThanOrEqual(1, $listRes['body']['total']);

        // 'done' is blocked -> 400
        $doneBlocked = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'done',
            'reason' => 'Attempt irreversible delete',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(400, $doneBlocked['status']);

        // Reason < 5 chars -> 400
        $shortReason = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'in_review',
            'reason' => 'abc',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(400, $shortReason['status']);

        // Non-QTV review -> 403
        $qtndReview = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'in_review',
            'reason' => 'QTND should not review',
        ], [], $this->qtndUser['cookies']);
        $this->assertSame(403, $qtndReview['status']);

        // Valid transition new -> in_review -> rejected
        $inReviewRes = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'in_review',
            'reason' => 'Reviewing student deletion request',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $inReviewRes['status']);
        $this->assertSame('in_review', $inReviewRes['body']['status']);

        $rejectRes = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'rejected',
            'reason' => 'Rejected after verification with student',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $rejectRes['status']);
        $this->assertSame('rejected', $rejectRes['body']['status']);

        $updated = DB::connection('pgsql')->selectOne(
            'SELECT status, handled_by FROM deletion_requests WHERE id = ?::uuid',
            [$requestId]
        );
        $this->assertSame('rejected', $updated->status);
        $this->assertSame($this->qtvUser['accountId'], (string)$updated->handled_by);

        // Finished request cannot be reviewed again -> 400
        $reReview = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'in_review',
            'reason' => 'Cannot reopen finished request',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(400, $reReview['status']);
    }
}
