<?php

declare(strict_types=1);

namespace Scholyx\Modules\Grading\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

final class GradingValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    public static function assertAttemptIdForGrading(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã bài làm không hợp lệ');
        }
        return trim($raw);
    }

    /**
     * @return array{
     *   newScore: float|null,
     *   reason: string,
     *   questionId: string|null,
     *   answers: array<string, array<string, mixed>>|null
     * }
     */
    public static function validateRegradeInput(mixed $body): array
    {
        if (!is_array($body)) {
            throw new BadRequestException('Dữ liệu chấm điểm không hợp lệ');
        }

        $hasScore = array_key_exists('newScore', $body) || array_key_exists('score', $body);
        $rawScore = $body['newScore'] ?? $body['score'] ?? null;
        $newScore = $hasScore && is_numeric($rawScore) ? (float)$rawScore : null;

        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';
        $questionId = isset($body['questionId']) && is_string($body['questionId']) && trim($body['questionId']) !== ''
            ? trim($body['questionId'])
            : null;
        $answers = isset($body['answers']) && is_array($body['answers']) && !array_is_list($body['answers'])
            ? $body['answers']
            : null;

        if ($hasScore && ($newScore === null || !is_finite($newScore) || $newScore < 0 || $newScore > 10)) {
            throw new BadRequestException('Điểm số phải từ 0 đến 10');
        }
        if (!$hasScore && $answers === null) {
            throw new BadRequestException('Cần cung cấp điểm hoặc đáp án mới để chấm lại');
        }
        if ($answers !== null) {
            foreach ($answers as $answerId => $answer) {
                if (!is_string($answerId) || !preg_match(self::VALID_ID, $answerId) || !is_array($answer)) {
                    throw new BadRequestException('Đáp án chấm lại không hợp lệ');
                }
            }
        }
        $reasonLen = mb_strlen($reason);
        if ($reasonLen < 3 || $reasonLen > 1000) {
            throw new BadRequestException('Lý do chấm/chấm lại phải từ 3 đến 1000 ký tự');
        }

        return [
            'newScore' => $newScore === null ? null : round($newScore, 2),
            'reason' => $reason,
            'questionId' => $questionId,
            'answers' => $answers,
        ];
    }
}
