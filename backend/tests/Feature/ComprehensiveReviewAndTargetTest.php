<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Modules\Billing\Services\VipEntitlementService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Tests\TestCaseHelper;

final class ComprehensiveReviewAndTargetTest extends TestCaseHelper
{
    private array $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->createAuthenticatedUser(['student'], [
            'grade' => 12,
            'selectedSubjects' => ['TOAN', 'VAT_LI'],
            'targetScores' => ['TOAN' => 9.0, 'VAT_LI' => 8.5],
            'targetExamDate' => '2026-06-11',
        ]);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->user['accountId']]);
        $this->cleanupTestAccount($this->user['accountId']);
        parent::tearDown();
    }

    public function testProfileTargetSubjectsAndTargetScoresPersistence(): void
    {
        // 1. Read student profile
        $getRes = $this->request('GET', '/api/profile', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $getRes['status'], 'GET /api/profile failed: ' . $getRes['rawBody']);
        $profile = $getRes['body']['profile'];
        $this->assertSame(['TOAN', 'VAT_LI'], $profile['selected_subjects']);
        $this->assertSame(9.0, (float)$profile['target_scores']['TOAN']);
        $this->assertSame(8.5, (float)$profile['target_scores']['VAT_LI']);

        // 2. Update selectedSubjects and targetScores via PATCH /api/profile
        $patchRes = $this->request(
            'PATCH',
            '/api/profile',
            [],
            [
                'grade' => 12,
                'selectedSubjects' => ['TOAN', 'VAT_LI', 'HOA_HOC'],
                'targetScores' => ['TOAN' => 9.2, 'VAT_LI' => 8.8, 'HOA_HOC' => 8.5],
                'targetExamDate' => '2026-06-11',
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $patchRes['status']);
        $updated = $patchRes['body']['profile'];
        $this->assertSame(['TOAN', 'VAT_LI', 'HOA_HOC'], $updated['selected_subjects']);
        $this->assertSame(9.2, (float)$updated['target_scores']['TOAN']);
        $this->assertSame(8.5, (float)$updated['target_scores']['HOA_HOC']);
    }

    public function testPersonalizedRoadmapGenerationAndTaskStatusTransition(): void
    {
        // 0. Tài khoản Free bị chặn bởi VIP gate (Student Phase 1 security)
        $freeBlocked = $this->request(
            'POST',
            '/api/personalized-learning/roadmap',
            [],
            [
                'grade' => 12,
                'targetExamDate' => '2026-06-11',
                'dailyStudyMinutes' => 60,
                'allowAiPersonalization' => true,
                'subjectGoals' => [
                    ['subjectId' => 'TOAN', 'targetScore' => 9.0, 'isGraduationSubject' => true, 'priority' => 1],
                ],
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(403, $freeBlocked['status']);
        $this->assertSame('VIP_REQUIRED', $freeBlocked['body']['code'] ?? null);

        // Cấp VIP hợp lệ cho học sinh để tạo lộ trình cá nhân hóa
        UnitOfWork::withTransaction(function (\PDO $pdo): void {
            VipEntitlementService::activateOrExtendSubscription(
                $pdo,
                $this->user['accountId'],
                'PRE_30',
                30,
                'cap_tay'
            );
        });

        // 1. Generate personalized roadmap
        $roadmapRes = $this->request(
            'POST',
            '/api/personalized-learning/roadmap',
            [],
            [
                'grade' => 12,
                'targetExamDate' => '2026-06-11',
                'dailyStudyMinutes' => 60,
                'allowAiPersonalization' => true,
                'subjectGoals' => [
                    ['subjectId' => 'TOAN', 'targetScore' => 9.0, 'isGraduationSubject' => true, 'priority' => 1],
                    ['subjectId' => 'VAT_LI', 'targetScore' => 8.5, 'isGraduationSubject' => false, 'priority' => 2],
                ],
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $roadmapRes['status'], 'Roadmap generation failed: ' . $roadmapRes['rawBody']);
        $body = $roadmapRes['body'];
        $this->assertNotEmpty($body['roadmap']['ma_lo_trinh']);
        $this->assertCount(3, $body['stages']);
        $this->assertNotEmpty($body['tasks']);

        // 2. Update first task status to 'hoan_thanh'
        $firstTask = $body['tasks'][0];
        $taskId = (string)$firstTask['ma_nhiem_vu'];

        $updateTaskRes = $this->request(
            'PATCH',
            "/api/personalized-learning/tasks/{$taskId}",
            [],
            ['status' => 'hoan_thanh'],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $updateTaskRes['status']);
        $this->assertTrue($updateTaskRes['body']['ok']);
        $this->assertSame('hoan_thanh', $updateTaskRes['body']['task']['trang_thai']);
        $this->assertNotNull($updateTaskRes['body']['task']['hoan_thanh_luc']);
    }

    public function testComprehensiveReviewFiltersByTargetSubjectsAndReturnsCountdownAndMilestones(): void
    {
        $reviewRes = $this->request(
            'GET',
            '/api/personalized-learning/comprehensive-review',
            [],
            null,
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $reviewRes['status'], 'Comprehensive review failed: ' . $reviewRes['rawBody']);
        $body = $reviewRes['body'];

        // Verify targetSubjects match user's ['TOAN', 'VAT_LI']
        $targetCodes = array_column($body['targetSubjects'], 'code');
        $this->assertSame(['TOAN', 'VAT_LI'], $targetCodes);

        // Verify all returned coreTopics, lessons, and exams belong ONLY to TOAN or VAT_LI
        foreach ($body['coreTopics'] as $topic) {
            $this->assertContains((string)$topic['ma_mon'], ['TOAN', 'VAT_LI']);
        }
        foreach ($body['lessons'] as $lesson) {
            $this->assertContains((string)$lesson['ma_mon'], ['TOAN', 'VAT_LI']);
        }
        foreach ($body['exams'] as $exam) {
            $this->assertContains((string)$exam['ma_mon'], ['TOAN', 'VAT_LI']);
        }

        // Verify countdown and milestones
        $this->assertArrayHasKey('countdown', $body);
        $this->assertSame('2026-06-11T07:30:00+07:00', $body['countdown']['examDateIso']);
        $this->assertArrayHasKey('days', $body['countdown']);
        $this->assertArrayHasKey('hours', $body['countdown']);
        $this->assertArrayHasKey('minutes', $body['countdown']);
        $this->assertArrayHasKey('seconds', $body['countdown']);
        $this->assertNotEmpty($body['milestones']);
        $this->assertCount(4, $body['milestones']);
    }
}
