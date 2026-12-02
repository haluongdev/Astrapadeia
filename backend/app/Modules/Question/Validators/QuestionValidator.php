<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

final class QuestionValidator
{
    public const VALID_FORMATS = ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'];
    public const VALID_LEVELS = ['biet', 'hieu', 'van_dung'];

    public static function optionalQuestionFormat(mixed $raw): ?string
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_string($raw) && in_array($raw, self::VALID_FORMATS, true)) {
            return $raw;
        }
        throw new BadRequestException('Định dạng câu hỏi không hợp lệ');
    }

    public static function optionalQuestionLevel(mixed $raw): ?string
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_string($raw) && in_array($raw, self::VALID_LEVELS, true)) {
            return $raw;
        }
        throw new BadRequestException('Mức độ nhận thức không hợp lệ');
    }

    public static function parseQuestionLimit(mixed $raw, int $defaultLimit = 20, int $maxLimit = 100): int
    {
        if ($raw === null || $raw === '') {
            return $defaultLimit;
        }
        if (!is_numeric($raw) || (int)$raw != $raw || (int)$raw < 1 || (int)$raw > $maxLimit) {
            throw new BadRequestException("Số lượng câu hỏi phải từ 1 đến {$maxLimit}");
        }
        return (int)$raw;
    }
}
