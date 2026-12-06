<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class MistakeBookTest extends TestCaseHelper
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

    public function testWrongAnswerRecordedInMistakeBookAndResolvedWhenAnsweredCorrectly(): void
    {
        // 1. Start a 3-question Math practice session
        $createRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            ['subjectId' => 'toan', 'format' => 'nhieu_lua_chon', 'questionCount' => 3],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $createRes['status']);
        $session = $createRes['body'];
        $attemptId = (string)$session['attemptId'];
        $firstQuestionId = (string)$session['questions'][0]['ma_cau_hoi'];

        // Look up the actual correct answer in DB so we can intentionally answer wrong first, then right
        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare("SELECT dinh_dang_cau, dap_an_dung FROM cau_hoi WHERE ma_cau_hoi = :id LIMIT 1");
        $stmt->execute([':id' => $firstQuestionId]);
        $dbQ = $stmt->fetch(\PDO::FETCH_ASSOC);
        $correctAnswer = DatabaseConnection::decodeJson($dbQ['dap_an_dung']);

        // Intentionally submit a wrong answer for the first question
        $wrongSubmission = [
            $firstQuestionId => ['selectedOption' => 'Z_WRONG', 'shortAnswerText' => 'WRONG_999999'],
        ];
        $submitWrong = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            ['answers' => $wrongSubmission],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $submitWrong['status']);

        // 2. Verify mistakes are recorded in GET /api/practice/mistakes
        $mistakesRes = $this->request('GET', '/api/practice/mistakes', ['subjectId' => 'toan'], null, [], $this->user['cookies']);
        $this->assertSame(200, $mistakesRes['status']);
        $mistakes = $mistakesRes['body']['items'];
        $this->assertNotEmpty($mistakes);

        $mistakeIds = array_column($mistakes, 'ma_cau_hoi');
        $this->assertContains($firstQuestionId, $mistakeIds);

        // 3. Start a retryMistakes practice session and answer the first question correctly
        $retrySessionRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            ['subjectId' => 'toan', 'retryMistakes' => true, 'questionCount' => 3],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $retrySessionRes['status']);
        $retryAttemptId = (string)$retrySessionRes['body']['attemptId'];

        // Build a guaranteed-correct payload for $firstQuestionId based on its format
        $rightPayload = $this->buildCorrectAnswerPayload((string)$dbQ['dinh_dang_cau'], $correctAnswer);

        $submitRight = $this->request(
            'POST',
            "/api/practice/sessions/{$retryAttemptId}/submit",
            [],
            ['answers' => [$firstQuestionId => $rightPayload]],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $submitRight['status']);

        // 4. Verify $firstQuestionId is now marked resolved (da_khac_phuc = true) and excluded from open mistakes
        $openMistakesAfter = $this->request('GET', '/api/practice/mistakes', ['subjectId' => 'toan'], null, [], $this->user['cookies']);
        $openIdsAfter = array_column($openMistakesAfter['body']['items'], 'ma_cau_hoi');
        $this->assertNotContains($firstQuestionId, $openIdsAfter);
    }

    /**
     * @param array<string, mixed> $correctAnswer
     * @return array<string, mixed>
     */
    private function buildCorrectAnswerPayload(string $format, array $correctAnswer): array
    {
        if ($format === 'nhieu_lua_chon') {
            if (array_key_exists('index', $correctAnswer) && is_numeric($correctAnswer['index'])) {
                return ['selectedOptionIndex' => (int)$correctAnswer['index']];
            }
            if (array_key_exists('correctOptionIndex', $correctAnswer) && is_numeric($correctAnswer['correctOptionIndex'])) {
                return ['selectedOptionIndex' => (int)$correctAnswer['correctOptionIndex']];
            }
            if (isset($correctAnswer['dap_an'])) {
                return ['selectedOption' => (string)$correctAnswer['dap_an']];
            }
            return ['selectedOptionIndex' => 0];
        }
        if ($format === 'dung_sai') {
            $props = $correctAnswer['menh_de'] ?? $correctAnswer['propositions'] ?? $correctAnswer;
            return ['selectedPropositions' => $props];
        }
        if ($format === 'tra_loi_ngan') {
            $val = $correctAnswer['gia_tri'] ?? $correctAnswer['shortAnswerKey'] ?? $correctAnswer['dap_an'] ?? '0';
            return ['shortAnswerText' => (string)$val];
        }
        return ['selectedOptionIndex' => 0];
    }
}
