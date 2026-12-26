<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase4RevisionDiffAndCmsAuditTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Audit P4']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Audit P4']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Audit P4']);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtnd['accountId']]);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtv['accountId']]);
    }

    protected function tearDown(): void
    {
        $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $this->qtnd['accountId']]);
        $this->pdo->prepare('UPDATE bai_giang SET created_by = NULL WHERE created_by = :id')->execute([':id' => $this->qtnd['accountId']]);
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testRevisionCompareEndpointReturnsBothSnapshotsAccurately(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $lessonId = "BG_P4_DIFF_{$sfx}";

        try {
            $create = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => "Bài Diff Gốc {$sfx}",
                'content' => "Dòng gốc 1\nDòng gốc 2",
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'published',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $create['status'], $create['rawBody']);

            $open = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/draft", body: [
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            $draft = $open['body']['draft'];

            $save = $this->request('PUT', "/api/cms/lessons/{$lessonId}/revisions/draft", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
                'document' => array_merge($draft['document'], [
                    'title' => "Bài Diff Mới {$sfx}",
                    'content' => "Dòng gốc 1\nDòng đã sửa 2\nDòng thêm mới 3",
                    'slug' => 'bai-diff-moi-' . strtolower($sfx),
                ]),
                'assetLinks' => [],
                'keyPoints' => [
                    [
                        'id' => "{$lessonId}_KP_NEW",
                        'title' => 'Đầu mục mới',
                        'category' => 'vi_du',
                        'content' => 'Ví dụ $x^2=4$',
                    ],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $save['status'], $save['rawBody']);

            $cmp = $this->request(
                'GET',
                "/api/cms/lessons/{$lessonId}/revisions/compare?left=published&right=draft",
                cookies: $this->qtnd['cookies']
            );
            self::assertSame(200, $cmp['status'], $cmp['rawBody']);
            self::assertSame("Bài Diff Gốc {$sfx}", $cmp['body']['left']['document']['title'] ?? null);
            self::assertSame("Bài Diff Mới {$sfx}", $cmp['body']['right']['document']['title'] ?? null);
            self::assertCount(0, $cmp['body']['left']['keyPoints'] ?? []);
            self::assertCount(1, $cmp['body']['right']['keyPoints'] ?? []);
            self::assertSame('bai-diff-moi-' . strtolower($sfx), $cmp['body']['right']['document']['slug'] ?? null);
        } finally {
            $ragId = 'TL_BG_' . $lessonId;
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }

    public function testCmsAuditEndpointStrictlyScopesToCmsActionsAndEnforcesSeparationOfDuties(): void
    {
        $marker = 'P4AUDIT_' . bin2hex(random_bytes(4));
        $audit = new AuditLogRepository($this->pdo);

        try {
            // Ghi 2 log thuộc phạm vi CMS/QTND và 3 log quản trị hệ thống của QTV cùng chứa $marker
            $audit->record($this->qtnd['accountId'], 'CMS_EXAM_UPDATE', "{$marker}_CMS", ['note' => 'ok']);
            $audit->record($this->qtnd['accountId'], 'ATTEMPT_REGRADED', "{$marker}_REGRADE", ['note' => 'ok']);
            $audit->record($this->qtv['accountId'], 'ADMIN_ACCOUNT_LOCK', "{$marker}_QTV_ADMIN", ['secret' => true]);
            $audit->record($this->qtv['accountId'], 'RBAC_ROLE_UPDATE', "{$marker}_QTV_RBAC", ['secret' => true]);
            $audit->record($this->qtv['accountId'], 'AI_SEMANTIC_CACHE_CLEAR', "{$marker}_QTV_CACHE", ['secret' => true]);

            // 1. QTV và Student bị chặn 403 trên /api/cms/audit
            $qtvRes = $this->request('GET', "/api/cms/audit?q={$marker}", cookies: $this->qtv['cookies']);
            self::assertSame(403, $qtvRes['status'], $qtvRes['rawBody']);

            $stuRes = $this->request('GET', "/api/cms/audit?q={$marker}", cookies: $this->student['cookies']);
            self::assertSame(403, $stuRes['status'], $stuRes['rawBody']);

            // 2. QTND nhận 200 và CHỈ thấy 2 bản ghi CMS/REGRADE, TUYỆT ĐỐI KHÔNG lộ 3 log của QTV
            $qtndRes = $this->request('GET', "/api/cms/audit?q={$marker}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $qtndRes['status'], $qtndRes['rawBody']);
            $actions = array_column($qtndRes['body']['items'] ?? [], 'action');
            self::assertContains('CMS_EXAM_UPDATE', $actions);
            self::assertContains('ATTEMPT_REGRADED', $actions);
            self::assertNotContains('ADMIN_ACCOUNT_LOCK', $actions);
            self::assertNotContains('RBAC_ROLE_UPDATE', $actions);
            self::assertNotContains('AI_SEMANTIC_CACHE_CLEAR', $actions);
            self::assertSame(2, (int) ($qtndRes['body']['total'] ?? 0));
        } finally {
            $this->pdo->prepare('DELETE FROM audit_logs WHERE target_id LIKE :m')->execute([':m' => $marker . '%']);
        }
    }
}
