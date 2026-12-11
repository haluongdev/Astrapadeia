<?php

declare(strict_types=1);

namespace Scholyx\Tests\APIContract;

use Scholyx\Tests\TestCaseHelper;

final class APIContractTest extends TestCaseHelper
{
    private array $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->user['accountId']);
        parent::tearDown();
    }

    public function testAllCoreEndpointsMatchExactFrontendTypeScriptJsonKeysAndTypes(): void
    {
        // 1. GET /api/health
        $health = $this->request('GET', '/api/health');
        $this->assertSame(200, $health['status']);
        $this->assertSame('healthy', $health['body']['status']);
        $this->assertTrue($health['body']['database']['connected']);
        $this->assertArrayHasKey('timestamp', $health['body']);

        // 2. GET /api/courses/subjects
        $subjects = $this->request('GET', '/api/courses/subjects');
        $this->assertSame(200, $subjects['status']);
        $this->assertArrayHasKey('items', $subjects['body']);
        $firstSubject = $subjects['body']['items'][0];
        foreach (['ma_mon', 'ma_khoa', 'ten_mon', 'thu_tu', 'he_so_diem', 'la_mon_bat_buoc'] as $key) {
            $this->assertArrayHasKey($key, $firstSubject, "Missing subject key: {$key}");
        }

        // 3. GET /api/courses/topics
        $topics = $this->request('GET', '/api/courses/topics');
        $this->assertSame(200, $topics['status']);
        $firstTopic = $topics['body']['items'][0];
        foreach (['ma_chu_de', 'ma_mon', 'ten_chu_de', 'khoi_lop', 'thu_tu', 'la_trong_tam', 'trang_thai'] as $key) {
            $this->assertArrayHasKey($key, $firstTopic, "Missing topic key: {$key}");
        }

        // 4. GET /api/lessons & GET /api/lessons/:lessonId
        $lessons = $this->request('GET', '/api/lessons', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $lessons['status']);
        $this->assertArrayHasKey('items', $lessons['body']);
        if (!empty($lessons['body']['items'])) {
            $firstLesson = $lessons['body']['items'][0];
            foreach (['ma_bai_giang', 'ma_chu_de', 'tieu_de', 'ma_mon', 'thoi_luong_phut', 'muc_truy_cap'] as $key) {
                $this->assertArrayHasKey($key, $firstLesson, "Missing lesson summary key: {$key}");
            }
            $lessonDetail = $this->request('GET', '/api/lessons/' . $firstLesson['ma_bai_giang'], [], null, [], $this->user['cookies']);
            $this->assertSame(200, $lessonDetail['status']);
            $this->assertArrayHasKey('noi_dung', $lessonDetail['body']['lesson']);
        }

        // 5. GET /api/questions (without answer leaks)
        $questions = $this->request('GET', '/api/questions', ['limit' => '5']);
        $this->assertSame(200, $questions['status']);
        $this->assertArrayHasKey('items', $questions['body']);
        $firstQ = $questions['body']['items'][0];
        foreach (['ma_cau_hoi', 'ma_chu_de', 'ma_mon', 'noi_dung', 'dinh_dang_cau', 'muc_do', 'du_lieu_cau_hoi'] as $key) {
            $this->assertArrayHasKey($key, $firstQ, "Missing question key: {$key}");
        }
        $this->assertArrayNotHasKey('dap_an_dung', $firstQ);
        $this->assertArrayNotHasKey('loi_giai', $firstQ);

        // 6. GET /api/progress
        $progress = $this->request('GET', '/api/progress', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $progress['status']);
        foreach (['overview', 'topics', 'weakTopics'] as $key) {
            $this->assertArrayHasKey($key, $progress['body'], "Missing progress overview key: {$key}");
        }

        // 7. GET /api/analytics
        $analytics = $this->request('GET', '/api/analytics', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $analytics['status']);
        foreach (['timeline', 'cognitiveBreakdown', 'topicMastery', 'weakTopics'] as $key) {
            $this->assertArrayHasKey($key, $analytics['body'], "Missing analytics key: {$key}");
        }

        // 8. GET /api/exams & Start/Submit Exam Attempt Contract
        $exams = $this->request('GET', '/api/exams', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $exams['status']);
        $this->assertArrayHasKey('items', $exams['body']);
        $this->assertNotEmpty($exams['body']['items']);

        $firstExam = $exams['body']['items'][0];
        foreach (['ma_de', 'tieu_de', 'ma_mon', 'thoi_gian_phut', 'so_cau_thuc_te', 'tong_diem_toi_da'] as $key) {
            $this->assertArrayHasKey($key, $firstExam, "Missing exam catalog key: {$key}");
        }

        $examId = (string)$firstExam['ma_de'];
        $startAttempt = $this->request('POST', "/api/exams/{$examId}/start", [], [], [], $this->user['cookies']);
        $this->assertContains($startAttempt['status'], [200, 201], 'Start exam failed: ' . $startAttempt['rawBody']);
        $attemptSession = $startAttempt['body'];
        foreach (['attemptId', 'exam', 'remainingSeconds', 'savedAnswers', 'questions'] as $key) {
            $this->assertArrayHasKey($key, $attemptSession, "Missing exam attempt session key: {$key}");
        }

        $attemptId = (string)$attemptSession['attemptId'];
        $submitExam = $this->request('POST', "/api/exams/attempts/{$attemptId}/submit", [], ['answers' => []], [], $this->user['cookies']);
        $this->assertSame(200, $submitExam['status']);
        foreach (['attemptId', 'examId', 'status', 'score', 'maxScore', 'correctCount', 'wrongCount', 'unansweredCount', 'items'] as $key) {
            $this->assertArrayHasKey($key, $submitExam['body'], "Missing exam result key: {$key}");
        }

        // 9. GET /api/exams/:examId/statistics & /api/exams/:examId/leaderboard
        $stats = $this->request('GET', "/api/exams/{$examId}/statistics");
        $this->assertSame(200, $stats['status']);
        foreach (['examId', 'examTitle', 'unlocked', 'validAttemptsCount', 'minimumRequiredAttempts', 'distribution', 'summary', 'myRanking'] as $key) {
            $this->assertArrayHasKey($key, $stats['body'], "Missing exam statistics key: {$key}");
        }

        $leaderboard = $this->request('GET', "/api/exams/{$examId}/leaderboard");
        $this->assertSame(200, $leaderboard['status']);
        foreach (['examId', 'examTitle', 'unlocked', 'minimumRequiredAttempts', 'validAttemptsCount', 'entries', 'myRanking'] as $key) {
            $this->assertArrayHasKey($key, $leaderboard['body'], "Missing exam leaderboard key: {$key}");
        }
    }
}
