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
