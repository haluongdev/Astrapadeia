<?php

declare(strict_types=1);

namespace Scholyx\Modules\Grading\Services;

use Scholyx\Shared\Database\DatabaseConnection;

/**
 * GradingService — Server-side scoring engine for Scholyx (2025/2026 THPT National Exam format).
 *
 * Strictly enforces:
 * - Client-sent scores are NEVER trusted.
 * - Multiple choice (`nhieu_lua_chon`): 4 options, exact match (`dap_an_dung.index`, `dap_an_dung.correctOptionIndex` or `dap_an_dung.dap_an`).
 * - True/False (`dung_sai`): 4 propositions (a, b, c, d). Partial credit per official MOET 2025/2026 rule:
 *     1/4 correct -> 10% of maxScore (default 0.10 on 1.00 scale)
 *     2/4 correct -> 25% of maxScore (default 0.25 on 1.00 scale)
 *     3/4 correct -> 50% of maxScore (default 0.50 on 1.00 scale)
 *     4/4 correct -> 100% of maxScore (default 1.00 on 1.00 scale)
 * - Short answer (`tra_loi_ngan`): numeric/text normalization (accepts both `,` and `.` decimal separators)
 *   and optional numeric tolerance (`sai_so_cho_phep`).
 * - Essay (`tu_luan`): if `essayText` is non-empty, sets `requiresManualGrading = true` and attempt status to `cho_cham`.
 */
final class GradingService
{
    public const DEFAULT_TRUE_FALSE_RULE = [
        '1' => 0.1,
        '2' => 0.25,
        '3' => 0.5,
        '4' => 1.0,
    ];

    public static function normalizeShortText(mixed $raw): string
    {
        if ($raw === null || $raw === false) {
            return '';
        }
        $str = trim((string)$raw);
        $str = str_replace(["\u{2212}", "\u{2013}", "\u{2014}"], '-', $str);
        $str = (string)preg_replace('/\s+/u', '', $str);
        $str = str_replace(',', '.', $str);
        return mb_strtolower($str, 'UTF-8');
    }

    /**
     * Checks whether a saved answer payload is empty/unanswered using the exact same rules as gradeQuestion().
     */
    public static function isAnswerEmpty(string $format, mixed $rawAnswer): bool
    {
        $answer = is_array($rawAnswer) ? $rawAnswer : [];

        if ($format === 'nhieu_lua_chon') {
            $hasIndex = array_key_exists('selectedOptionIndex', $answer)
                && is_int($answer['selectedOptionIndex']);
            $hasOption = isset($answer['selectedOption'])
                && is_string($answer['selectedOption'])
                && trim($answer['selectedOption']) !== '';
            return !$hasIndex && !$hasOption;
        }

        if ($format === 'dung_sai') {
            $selected = isset($answer['selectedPropositions']) && is_array($answer['selectedPropositions'])
                ? $answer['selectedPropositions']
                : [];
            return count($selected) === 0;
        }

        if ($format === 'tra_loi_ngan') {
            return self::normalizeShortText($answer['shortAnswerText'] ?? null) === '';
        }

        if ($format === 'tu_luan') {
            $essayText = isset($answer['essayText']) && is_string($answer['essayText'])
                ? trim($answer['essayText'])
                : '';
            return $essayText === '';
        }

        return count($answer) === 0;
    }

    /**
     * Grades a single question against a student's submitted answer.
     *
     * @param array<string, mixed> $question
     * @param array<string, mixed>|null $rawAnswer
     * @return array{
     *   questionId: string,
     *   topicId: string,
     *   level: string,
     *   format: string,
     *   earnedScore: float|int,
     *   maxScore: float|int,
     *   isCorrect: bool,
     *   isUnanswered: bool,
     *   requiresManualGrading: bool,
     *   propositionBreakdown: array<string, bool>|object
     * }
     */
    public function gradeQuestion(array $question, ?array $rawAnswer = null): array
    {
        $questionId = (string)($question['ma_cau_hoi'] ?? '');
        $topicId = (string)($question['ma_chu_de'] ?? '');
        $level = (string)($question['muc_do'] ?? 'biet');
        $format = (string)($question['dinh_dang_cau'] ?? 'nhieu_lua_chon');

        $defaultMax = $format === 'dung_sai' ? 1.0 : ($format === 'tra_loi_ngan' ? 0.25 : 0.25);
        $maxScore = isset($question['diem_toi_da']) && $question['diem_toi_da'] !== null
            ? (float)$question['diem_toi_da']
            : $defaultMax;

        $dapAnDung = DatabaseConnection::decodeJson($question['dap_an_dung'] ?? [], []);
        if (!is_array($dapAnDung)) {
            $dapAnDung = [];
        }

        $answer = $rawAnswer ?? [];

        if ($format === 'nhieu_lua_chon') {
            $hasIndex = array_key_exists('selectedOptionIndex', $answer)
                && is_int($answer['selectedOptionIndex']);
            $hasOption = isset($answer['selectedOption'])
                && is_string($answer['selectedOption'])
                && trim($answer['selectedOption']) !== '';

            if (!$hasIndex && !$hasOption) {
                return [
                    'questionId' => $questionId,
                    'topicId' => $topicId,
                    'level' => $level,
                    'format' => $format,
                    'earnedScore' => 0,
                    'maxScore' => $maxScore,
                    'isCorrect' => false,
                    'isUnanswered' => true,
                    'requiresManualGrading' => false,
                    'propositionBreakdown' => new \stdClass(),
                ];
            }

            $keyIndex = null;
            if (isset($dapAnDung['index']) && is_numeric($dapAnDung['index'])) {
                $keyIndex = (int)$dapAnDung['index'];
            } elseif (isset($dapAnDung['correctOptionIndex']) && is_numeric($dapAnDung['correctOptionIndex'])) {
                $keyIndex = (int)$dapAnDung['correctOptionIndex'];
            }

            $keyLetter = isset($dapAnDung['dap_an']) && is_string($dapAnDung['dap_an'])
                ? strtoupper(trim($dapAnDung['dap_an']))
                : null;

            $isCorrect = false;
            if ($hasIndex && $keyIndex !== null) {
                $isCorrect = (int)$answer['selectedOptionIndex'] === $keyIndex;
            } elseif ($hasIndex && $keyLetter !== null && $keyLetter !== '') {
                $letters = ['A', 'B', 'C', 'D'];
                $idx = (int)$answer['selectedOptionIndex'];
                $isCorrect = isset($letters[$idx]) && $letters[$idx] === $keyLetter;
            } elseif ($hasOption && $keyLetter !== null && $keyLetter !== '') {
                $isCorrect = strtoupper(trim((string)$answer['selectedOption'])) === $keyLetter;
            } elseif ($hasOption && $keyIndex !== null) {
                $letters = ['A', 'B', 'C', 'D'];
                $expectedLetter = $letters[$keyIndex] ?? null;
                $isCorrect = $expectedLetter !== null && strtoupper(trim((string)$answer['selectedOption'])) === $expectedLetter;
            }

            return [
                'questionId' => $questionId,
                'topicId' => $topicId,
                'level' => $level,
                'format' => $format,
                'earnedScore' => $isCorrect ? $maxScore : 0,
                'maxScore' => $maxScore,
                'isCorrect' => $isCorrect,
                'isUnanswered' => false,
                'requiresManualGrading' => false,
                'propositionBreakdown' => new \stdClass(),
            ];
        }

        if ($format === 'dung_sai') {
            $selected = isset($answer['selectedPropositions']) && is_array($answer['selectedPropositions'])
                ? $answer['selectedPropositions']
                : [];

            $expectedRaw = $dapAnDung['menh_de']
                ?? $dapAnDung['propositions']
                ?? $dapAnDung;
            if (!is_array($expectedRaw)) {
                $expectedRaw = [];
            }

            $propKeys = [];
            foreach ($expectedRaw as $k => $v) {
                if (is_bool($v)) {
                    $propKeys[] = (string)$k;
                }
            }

            if (count($selected) === 0) {
                return [
                    'questionId' => $questionId,
                    'topicId' => $topicId,
                    'level' => $level,
                    'format' => $format,
                    'earnedScore' => 0,
                    'maxScore' => $maxScore,
                    'isCorrect' => false,
                    'isUnanswered' => true,
                    'requiresManualGrading' => false,
                    'propositionBreakdown' => new \stdClass(),
                ];
            }

            $breakdown = [];
            $correctPropCount = 0;

            foreach ($propKeys as $key) {
                $isPropRight = array_key_exists($key, $selected) && $selected[$key] === $expectedRaw[$key];
                $breakdown[$key] = $isPropRight;
                if ($isPropRight) {
                    $correctPropCount++;
                }
            }

            $customRule = isset($question['quy_tac_diem_dung_sai'])
                ? DatabaseConnection::decodeJson($question['quy_tac_diem_dung_sai'], null)
                : null;
            $rule = is_array($customRule) && count($customRule) > 0
                ? $customRule
                : self::DEFAULT_TRUE_FALSE_RULE;

            $basePoints = isset($rule[(string)$correctPropCount]) ? (float)$rule[(string)$correctPropCount] : 0.0;
            $earnedScore = round($basePoints * $maxScore, 2);
            $isFullCorrect = count($propKeys) > 0 && $correctPropCount === count($propKeys);

            return [
                'questionId' => $questionId,
                'topicId' => $topicId,
                'level' => $level,
                'format' => $format,
                'earnedScore' => $earnedScore,
                'maxScore' => $maxScore,
                'isCorrect' => $isFullCorrect,
                'isUnanswered' => false,
                'requiresManualGrading' => false,
                'propositionBreakdown' => count($breakdown) > 0 ? $breakdown : new \stdClass(),
            ];
        }

        if ($format === 'tra_loi_ngan') {
            $candidate = self::normalizeShortText($answer['shortAnswerText'] ?? null);
            if ($candidate === '') {
                return [
                    'questionId' => $questionId,
                    'topicId' => $topicId,
                    'level' => $level,
                    'format' => $format,
                    'earnedScore' => 0,
                    'maxScore' => $maxScore,
                    'isCorrect' => false,
                    'isUnanswered' => true,
                    'requiresManualGrading' => false,
                    'propositionBreakdown' => new \stdClass(),
                ];
            }

            $expectedValue = $dapAnDung['gia_tri']
                ?? $dapAnDung['shortAnswerKey']
                ?? $dapAnDung['dap_an']
                ?? '';
            $normalizedExpected = self::normalizeShortText($expectedValue);
            $tolerance = isset($question['sai_so_cho_phep']) && $question['sai_so_cho_phep'] !== null
                ? (float)$question['sai_so_cho_phep']
                : 0.0;

            $isCorrect = $candidate === $normalizedExpected;
            if (!$isCorrect && is_numeric($candidate) && is_numeric($normalizedExpected)) {
                $candidateNum = (float)$candidate;
                $expectedNum = (float)$normalizedExpected;
                if (is_finite($candidateNum) && is_finite($expectedNum)) {
                    $isCorrect = abs($candidateNum - $expectedNum) <= max($tolerance, 1e-6);
                }
            }

            return [
                'questionId' => $questionId,
                'topicId' => $topicId,
                'level' => $level,
                'format' => $format,
                'earnedScore' => $isCorrect ? $maxScore : 0,
                'maxScore' => $maxScore,
                'isCorrect' => $isCorrect,
                'isUnanswered' => false,
                'requiresManualGrading' => false,
                'propositionBreakdown' => new \stdClass(),
            ];
        }

        if ($format === 'tu_luan') {
            $essayText = isset($answer['essayText']) && is_string($answer['essayText'])
                ? trim($answer['essayText'])
                : '';
            if ($essayText === '') {
                return [
                    'questionId' => $questionId,
                    'topicId' => $topicId,
                    'level' => $level,
                    'format' => $format,
                    'earnedScore' => 0,
                    'maxScore' => $maxScore,
                    'isCorrect' => false,
                    'isUnanswered' => true,
                    'requiresManualGrading' => false,
                    'propositionBreakdown' => new \stdClass(),
                ];
            }
            return [
                'questionId' => $questionId,
                'topicId' => $topicId,
                'level' => $level,
                'format' => $format,
                'earnedScore' => 0,
                'maxScore' => $maxScore,
                'isCorrect' => false,
                'isUnanswered' => false,
                'requiresManualGrading' => true,
                'propositionBreakdown' => new \stdClass(),
            ];
        }

        return [
            'questionId' => $questionId,
            'topicId' => $topicId,
            'level' => $level,
            'format' => 'nhieu_lua_chon',
            'earnedScore' => 0,
            'maxScore' => $maxScore,
            'isCorrect' => false,
            'isUnanswered' => true,
            'requiresManualGrading' => false,
            'propositionBreakdown' => new \stdClass(),
        ];
    }

    /**
     * Grades an entire attempt (practice or exam) and builds topicBreakdown and sectionBreakdown.
     *
     * @param array<int, array<string, mixed>> $questions
     * @param array<string, array<string, mixed>> $submittedAnswers
     * @return array{
     *   totalScore: float,
     *   maxScore: float,
     *   correctCount: int,
     *   wrongCount: int,
     *   unansweredCount: int,
     *   status: 'da_cham'|'cho_cham',
     *   topicBreakdown: array<string, array{earned: float, max: float, correct: int, total: int}>,
     *   sectionBreakdown: array<string, array{earned: float, max: float, correct: int, total: int}>,
     *   items: array<int, array<string, mixed>>
     * }
     */
    public function gradeAttempt(array $questions, array $submittedAnswers): array
    {
        $items = [];
        $topicBreakdown = [];
        $sectionBreakdown = [];

        $totalScore = 0.0;
        $maxScore = 0.0;
        $correctCount = 0;
        $wrongCount = 0;
        $unansweredCount = 0;
        $hasPendingEssay = false;

        foreach ($questions as $q) {
            $qId = (string)($q['ma_cau_hoi'] ?? '');
            $ans = isset($submittedAnswers[$qId]) && is_array($submittedAnswers[$qId])
                ? $submittedAnswers[$qId]
                : null;

            $graded = $this->gradeQuestion($q, $ans);
            $items[] = $graded;

            $totalScore += (float)$graded['earnedScore'];
            $maxScore += (float)$graded['maxScore'];

            if ($graded['requiresManualGrading']) {
                $hasPendingEssay = true;
            }

            if ($graded['isUnanswered']) {
                $unansweredCount++;
            } elseif ($graded['isCorrect']) {
                $correctCount++;
            } elseif (!$graded['requiresManualGrading']) {
                $wrongCount++;
            }

            $topicId = $graded['topicId'];
            if (!isset($topicBreakdown[$topicId])) {
                $topicBreakdown[$topicId] = [
                    'earned' => 0.0,
                    'max' => 0.0,
                    'correct' => 0,
                    'total' => 0,
                ];
            }
            $topicBreakdown[$topicId]['earned'] = round($topicBreakdown[$topicId]['earned'] + (float)$graded['earnedScore'], 2);
            $topicBreakdown[$topicId]['max'] = round($topicBreakdown[$topicId]['max'] + (float)$graded['maxScore'], 2);
            $topicBreakdown[$topicId]['total'] += 1;
            if ($graded['isCorrect']) {
                $topicBreakdown[$topicId]['correct'] += 1;
            }

            $sectionId = (string)($q['phan_thi'] ?? 'phan_I');
            if (!isset($sectionBreakdown[$sectionId])) {
                $sectionBreakdown[$sectionId] = [
                    'earned' => 0.0,
                    'max' => 0.0,
                    'correct' => 0,
                    'total' => 0,
                ];
            }
            $sectionBreakdown[$sectionId]['earned'] = round($sectionBreakdown[$sectionId]['earned'] + (float)$graded['earnedScore'], 2);
            $sectionBreakdown[$sectionId]['max'] = round($sectionBreakdown[$sectionId]['max'] + (float)$graded['maxScore'], 2);
            $sectionBreakdown[$sectionId]['total'] += 1;
            if ($graded['isCorrect']) {
                $sectionBreakdown[$sectionId]['correct'] += 1;
            }
        }

        return [
            'totalScore' => round($totalScore, 2),
            'maxScore' => round($maxScore, 2),
            'correctCount' => $correctCount,
            'wrongCount' => $wrongCount,
            'unansweredCount' => $unansweredCount,
            'status' => $hasPendingEssay ? 'cho_cham' : 'da_cham',
            'topicBreakdown' => $topicBreakdown,
            'sectionBreakdown' => $sectionBreakdown,
            'items' => $items,
        ];
    }

    /**
     * Formats human-readable summary of a user's answer (`userAnswerSummary` / `userLastAnswerSummary`).
     * Exact port of `formatUserAnswerSummary` in `practice.service.ts` and `exam.service.ts`.
     */
    public static function formatUserAnswerSummary(string $format, mixed $ans): string
    {
        if (!is_array($ans)) {
            return 'Bỏ trống';
        }

        if ($format === 'nhieu_lua_chon') {
            if (array_key_exists('selectedOptionIndex', $ans) && is_numeric($ans['selectedOptionIndex'])) {
                $idx = (int)$ans['selectedOptionIndex'];
                $letters = ['A', 'B', 'C', 'D'];
                $letter = $letters[$idx] ?? (string)($idx + 1);
                return "Chọn đáp án {$letter}";
            }
            if (isset($ans['selectedOption']) && is_string($ans['selectedOption']) && trim($ans['selectedOption']) !== '') {
                return 'Chọn đáp án ' . strtoupper(trim($ans['selectedOption']));
            }
            return 'Bỏ trống';
        }

        if ($format === 'dung_sai') {
            $props = isset($ans['selectedPropositions']) && is_array($ans['selectedPropositions'])
                ? $ans['selectedPropositions']
                : [];
            if (count($props) === 0) {
                return 'Bỏ trống';
            }
            ksort($props, SORT_STRING);
            $parts = [];
            foreach ($props as $k => $v) {
                $parts[] = "{$k}: " . ($v ? 'Đúng' : 'Sai');
            }
            return 'Chọn: ' . implode(', ', $parts);
        }

        if ($format === 'tra_loi_ngan') {
            if (isset($ans['shortAnswerText']) && is_string($ans['shortAnswerText']) && trim($ans['shortAnswerText']) !== '') {
                return 'Nhập: "' . trim($ans['shortAnswerText']) . '"';
            }
            return 'Bỏ trống';
        }

        if ($format === 'tu_luan') {
            if (isset($ans['essayText']) && is_string($ans['essayText']) && trim($ans['essayText']) !== '') {
                return 'Đã nộp bài tự luận';
            }
            return 'Bỏ trống';
        }

        return 'Đã trả lời';
    }
}
