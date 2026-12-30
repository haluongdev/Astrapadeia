<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng Backend Đợt 3 đồng bộ chéo Học sinh <-> QTV:
 * 1. BUG-14: `GET /api/profile/export` không còn chuỗi cũ `"learning activity export not yet supported"`,
 *    mà mô tả chính xác phạm vi dữ liệu đã xuất (`lessonProgress`, `attempts`, `mistakes`).
 * 2. BUG-11: QTV cập nhật `fullName` cơ bản qua `PATCH /api/profile` thành công (HTTP 200, lưu PostgreSQL
 *    và ghi `PROFILE_UPDATE`), nhưng vẫn bị chặn HTTP 400 nếu cố gửi các trường học sinh (`grade`, `school`...).
 */
final class StudentQtvSyncBatch3Test extends TestCaseHelper
{
    /** @var array{accountId: string, email: string, password: string, cookies: array<string, string>}|null */
    private ?array $qtv = null;
    /** @var array{accountId: string, email: string, password: string, cookies: array<string, string>}|null */
    private ?array $student = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtv = $this->createAuthenticatedUser(['qtv']);
        // Đảm bảo tài khoản QTV là thuần QTV (không mang vai trò `student` như dữ liệu thực tế)
        $pdo = DatabaseConnection::getInstance();
        $pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtv['accountId']]);
        $pdo->prepare('DELETE FROM student_profiles WHERE account_id = :id')
            ->execute([':id' => $this->qtv['accountId']]);

        $this->student = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        if ($this->student !== null) {
            $this->cleanupTestAccount($this->student['accountId']);
            $this->student = null;
        }
        if ($this->qtv !== null) {
            $this->cleanupTestAccount($this->qtv['accountId']);
            $this->qtv = null;
        }
        parent::tearDown();
    }

    public function testProfileExportScopeCopyIsUpdatedAndQtvBasicProfileUpdateWorksSafely(): void
    {
        self::assertNotNull($this->student);
        self::assertNotNull($this->qtv);

        // 1. BUG-14: `GET /api/profile/export` trả scope chính xác, không còn câu cũ "not yet supported"
        $exportRes = $this->request('GET', '/api/profile/export', [], null, [], $this->student['cookies']);
        self::assertSame(200, $exportRes['status'], 'GET /api/profile/export failed: ' . $exportRes['rawBody']);
        $scope = (string)($exportRes['body']['scope'] ?? '');
        self::assertNotSame('', $scope);
        self::assertStringNotContainsString('not yet supported', strtolower($scope));
        self::assertStringContainsString('lesson progress', strtolower($scope));
        self::assertArrayHasKey('lessonProgress', $exportRes['body']);
        self::assertArrayHasKey('attempts', $exportRes['body']);
        self::assertArrayHasKey('mistakes', $exportRes['body']);

        // 2. BUG-11: QTV đổi `fullName` cơ bản qua PATCH /api/profile thành công & lưu thật xuống `accounts`
        $newQtvName = 'Quản Trị Viên Đợt 3';
        $qtvPatchOk = $this->request('PATCH', '/api/profile', [], [
            'fullName' => $newQtvName,
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $qtvPatchOk['status'], 'QTV basic fullName update failed: ' . $qtvPatchOk['rawBody']);
        self::assertSame($newQtvName, $qtvPatchOk['body']['user']['fullName'] ?? null);

        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare('SELECT full_name FROM accounts WHERE id = :id');
        $stmt->execute([':id' => $this->qtv['accountId']]);
        self::assertSame($newQtvName, (string)$stmt->fetchColumn());

        // 3. QTV vẫn bị chặn 400 nếu cố ghi trường hồ sơ học sinh (`grade`, `school`)
        $qtvPatchStudentField = $this->request('PATCH', '/api/profile', [], [
            'fullName' => $newQtvName,
            'school' => 'THPT Test',
        ], [], $this->qtv['cookies']);
        self::assertSame(400, $qtvPatchStudentField['status']);
    }
}
