<?php

declare(strict_types=1);

namespace Scholyx\Modules\Lesson\Validators;

use Illuminate\Support\Facades\Validator;
use Scholyx\Shared\Exceptions\BadRequestException;

final class LessonValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    public static function assertLessonId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã bài giảng không hợp lệ');
        }
        return trim($raw);
    }

    /**
     * @return array{completed?: bool, progressPercent?: int, favorite?: bool, note?: string|null, hasNoteKey: bool}
     */
    public static function validateLessonProgressInput(mixed $body): array
    {
        if (!is_array($body)) {
            throw new BadRequestException('Dữ liệu tiến độ bài học không hợp lệ');
        }

        $result = ['hasNoteKey' => array_key_exists('note', $body)];

        if (array_key_exists('completed', $body)) {
            if (Validator::make($body, ['completed' => ['required', 'boolean:strict']])->fails()) {
                throw new BadRequestException('Trạng thái hoàn thành không hợp lệ');
            }
            $result['completed'] = $body['completed'];
        }
        if (array_key_exists('progressPercent', $body)) {
            $rawP = $body['progressPercent'];
            if (!is_int($rawP) && !(is_numeric($rawP) && (int)$rawP == $rawP)) {
                throw new BadRequestException('Tiến độ đọc phải là số nguyên từ 0 đến 100');
            }
            $p = (int)$rawP;
            if ($p < 0 || $p > 100) {
                throw new BadRequestException('Tiến độ đọc phải là số nguyên từ 0 đến 100');
            }
            $result['progressPercent'] = $p;
        }
        if (array_key_exists('favorite', $body)) {
            if (Validator::make($body, ['favorite' => ['required', 'boolean:strict']])->fails()) {
                throw new BadRequestException('Trạng thái yêu thích không hợp lệ');
            }
            $result['favorite'] = $body['favorite'];
        }
        if (array_key_exists('note', $body)) {
            $note = $body['note'];
            if ($note !== null && (!is_string($note) || mb_strlen($note) > 5000)) {
                throw new BadRequestException('Ghi chú tối đa 5000 ký tự');
            }
            $result['note'] = $note === null ? null : trim($note);
        }

        return $result;
    }
}
