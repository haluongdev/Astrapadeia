<?php

declare(strict_types=1);

namespace Scholyx\Modules\Attempt\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

final class AttemptValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    public static function assertAttemptId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã bài làm không hợp lệ');
        }
        return trim($raw);
    }
}
