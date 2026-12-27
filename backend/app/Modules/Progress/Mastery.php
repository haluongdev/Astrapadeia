<?php

declare(strict_types=1);

namespace Scholyx\Modules\Progress;

/**
 * Topic mastery classification logic (BR-PERS-01).
 * Exact port of `backend/src/modules/progress/mastery.ts`.
 */
final class Mastery
{
    /**
     * @return array{masteryRatio: float, level: 'yeu'|'trung_binh'|'kha'|'tot'|'chua_du_du_lieu'}
     */
    public static function classifyTopicMastery(int $correctAnswers, int $totalAnswers): array
    {
        $masteryRatio = $totalAnswers > 0 ? round($correctAnswers / $totalAnswers, 2) : 0.0;
        return self::classifyRatio($masteryRatio, $totalAnswers);
    }

    /**
     * Phân loại mức thành thạo theo tỷ lệ điểm đạt thực tế (`earnedScore / maxScore`),
     * bảo đảm công bằng cho câu hỏi có điểm thành phần như Đúng/Sai 4 mệnh đề (`p2_tf4`).
     *
     * @return array{masteryRatio: float, level: 'yeu'|'trung_binh'|'kha'|'tot'|'chua_du_du_lieu'}
     */
    public static function classifyTopicMasteryByScore(
        float $earnedScore,
        float $maxScore,
        int $totalAnswers,
        ?int $fallbackCorrectAnswers = null
    ): array {
        if ($maxScore > 0.0) {
            $clamped = max(0.0, min($maxScore, $earnedScore));
            $masteryRatio = round($clamped / $maxScore, 2);
        } elseif ($fallbackCorrectAnswers !== null && $totalAnswers > 0) {
            $masteryRatio = round($fallbackCorrectAnswers / $totalAnswers, 2);
        } else {
            $masteryRatio = 0.0;
        }
        return self::classifyRatio($masteryRatio, $totalAnswers);
    }

    /**
     * @return array{masteryRatio: float, level: 'yeu'|'trung_binh'|'kha'|'tot'|'chua_du_du_lieu'}
     */
    private static function classifyRatio(float $masteryRatio, int $totalAnswers): array
    {
        if ($totalAnswers < 10) {
            return ['masteryRatio' => $masteryRatio, 'level' => 'chua_du_du_lieu'];
        }
        if ($masteryRatio < 0.5) {
            return ['masteryRatio' => $masteryRatio, 'level' => 'yeu'];
        }
        if ($masteryRatio < 0.7) {
            return ['masteryRatio' => $masteryRatio, 'level' => 'trung_binh'];
        }
        if ($masteryRatio < 0.85) {
            return ['masteryRatio' => $masteryRatio, 'level' => 'kha'];
        }
        return ['masteryRatio' => $masteryRatio, 'level' => 'tot'];
    }
}
