<?php

declare(strict_types=1);

namespace Scholyx\Tests\Unit;

use PHPUnit\Framework\TestCase;
use Scholyx\Modules\Grading\Services\GradingService;

final class GradingTest extends TestCase
{
    private GradingService $gradingService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->gradingService = new GradingService();
    }

    public function testMultipleChoiceExactMatchByOptionLetterAndIndex(): void
    {
        $question = [
            'ma_cau_hoi' => 'q-mcq-1',
            'ma_chu_de' => 'cd-toan-1',
            'muc_do' => 'biet',
            'dinh_dang_cau' => 'nhieu_lua_chon',
            'diem_toi_da' => 0.25,
            'dap_an_dung' => ['index' => 2, 'dap_an' => 'C'],
            'quy_tac_diem_dung_sai' => null,
            'sai_so_cho_phep' => null,
        ];

        // Correct by letter 'C'
        $res1 = $this->gradingService->gradeQuestion($question, ['selectedOption' => 'C']);
        $this->assertTrue($res1['isCorrect']);
        $this->assertEquals(0.25, $res1['earnedScore']);
        $this->assertFalse($res1['requiresManualGrading']);

        // Correct by index 2
        $res2 = $this->gradingService->gradeQuestion($question, ['selectedOptionIndex' => 2]);
        $this->assertTrue($res2['isCorrect']);
        $this->assertEquals(0.25, $res2['earnedScore']);

        // Incorrect option 'A'
        $res3 = $this->gradingService->gradeQuestion($question, ['selectedOption' => 'A']);
        $this->assertFalse($res3['isCorrect']);
        $this->assertEquals(0.0, $res3['earnedScore']);
    }

    public function testTrueFalse4PropositionsPartialCreditBGD2025Rule(): void
    {
        $question = [
            'ma_cau_hoi' => 'q-tf-1',
            'ma_chu_de' => 'cd-toan-1',
            'muc_do' => 'hieu',
            'dinh_dang_cau' => 'dung_sai',
            'diem_toi_da' => 1.0,
            'dap_an_dung' => [
                'menh_de' => [
                    'a' => true,
                    'b' => false,
                    'c' => true,
                    'd' => false,
                ],
            ],
            'quy_tac_diem_dung_sai' => null,
            'sai_so_cho_phep' => null,
        ];

        // 0/4 correct -> 0.0
        $res0 = $this->gradingService->gradeQuestion($question, [
            'selectedPropositions' => ['a' => false, 'b' => true, 'c' => false, 'd' => true],
        ]);
        $this->assertFalse($res0['isCorrect']);
        $this->assertEquals(0.0, $res0['earnedScore']);

        // 1/4 correct -> 0.1
        $res1 = $this->gradingService->gradeQuestion($question, [
            'selectedPropositions' => ['a' => true, 'b' => true, 'c' => false, 'd' => true],
        ]);
        $this->assertFalse($res1['isCorrect']); // Partial credit is still NOT fully correct!
        $this->assertEquals(0.1, $res1['earnedScore']);

        // 2/4 correct -> 0.25
        $res2 = $this->gradingService->gradeQuestion($question, [
            'selectedPropositions' => ['a' => true, 'b' => false, 'c' => false, 'd' => true],
        ]);
        $this->assertFalse($res2['isCorrect']);
        $this->assertEquals(0.25, $res2['earnedScore']);

        // 3/4 correct -> 0.5
        $res3 = $this->gradingService->gradeQuestion($question, [
            'selectedPropositions' => ['a' => true, 'b' => false, 'c' => true, 'd' => true],
        ]);
        $this->assertFalse($res3['isCorrect']);
        $this->assertEquals(0.5, $res3['earnedScore']);

        // 4/4 correct -> 1.0 and isCorrect = true
        $res4 = $this->gradingService->gradeQuestion($question, [
            'selectedPropositions' => ['a' => true, 'b' => false, 'c' => true, 'd' => false],
        ]);
        $this->assertTrue($res4['isCorrect']);
        $this->assertEquals(1.0, $res4['earnedScore']);
    }

    public function testShortAnswerDecimalCommaWhitespaceAndTolerance(): void
    {
        $question = [
            'ma_cau_hoi' => 'q-sa-1',
            'ma_chu_de' => 'cd-toan-1',
            'muc_do' => 'van_dung',
            'dinh_dang_cau' => 'tra_loi_ngan',
            'diem_toi_da' => 0.5,
            'dap_an_dung' => ['gia_tri' => '12.5'],
            'quy_tac_diem_dung_sai' => null,
            'sai_so_cho_phep' => 0.05,
        ];

        // Comma decimal with extra whitespace -> normalized to '12.5'
        $resComma = $this->gradingService->gradeQuestion($question, ['shortAnswerText' => '  12,5  ']);
        $this->assertTrue($resComma['isCorrect']);

        // Unicode minus sign (U+2212) normalized to ASCII hyphen '-'
        $negQuestion = array_merge($question, ['dap_an_dung' => ['gia_tri' => '-2.5']]);
        $resUnicodeMinus = $this->gradingService->gradeQuestion($negQuestion, ['shortAnswerText' => " \u{2212}2,5 "]);
        $this->assertTrue($resUnicodeMinus['isCorrect']);
        $this->assertEquals(0.5, $resComma['earnedScore']);

        // Within tolerance (12.54 <= 12.5 + 0.05)
        $resTolerance = $this->gradingService->gradeQuestion($question, ['shortAnswerText' => '12,54']);
        $this->assertTrue($resTolerance['isCorrect']);
        $this->assertEquals(0.5, $resTolerance['earnedScore']);

        // Outside tolerance (12.6 > 12.55)
        $resWrong = $this->gradingService->gradeQuestion($question, ['shortAnswerText' => '12.6']);
        $this->assertFalse($resWrong['isCorrect']);
        $this->assertEquals(0.0, $resWrong['earnedScore']);
    }

    public function testEssayQuestionRequiresManualGradingWhenTextProvided(): void
    {
        $question = [
            'ma_cau_hoi' => 'q-essay-1',
            'ma_chu_de' => 'cd-toan-1',
            'muc_do' => 'van_dung',
            'dinh_dang_cau' => 'tu_luan',
            'diem_toi_da' => 2.0,
            'dap_an_dung' => ['rubric' => 'Giải thích đầy đủ định luật bảo toàn'],
            'quy_tac_diem_dung_sai' => null,
            'sai_so_cho_phep' => null,
        ];

        $resWithText = $this->gradingService->gradeQuestion($question, ['essayText' => 'Bài làm tự luận của học sinh...']);
        $this->assertFalse($resWithText['isCorrect']);
        $this->assertEquals(0.0, $resWithText['earnedScore']);
        $this->assertTrue($resWithText['requiresManualGrading']);

        $resEmpty = $this->gradingService->gradeQuestion($question, ['essayText' => '   ']);
        $this->assertFalse($resEmpty['isCorrect']);
        $this->assertFalse($resEmpty['requiresManualGrading']);
        $this->assertTrue($resEmpty['isUnanswered']);
    }
}
