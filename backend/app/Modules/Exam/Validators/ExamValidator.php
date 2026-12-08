<?php

declare(strict_types=1);

namespace Scholyx\Modules\Exam\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

final class ExamValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    public static function assertExamId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã đề thi không hợp lệ');
        }
        return trim($raw);
    }

    public static function optionalExamType(mixed $raw): ?string
    {
        if ($raw === null || $raw === '' || $raw === 'all') {
            return null;
        }
        $valid = ['kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de'];
        if (is_string($raw) && in_array(trim($raw), $valid, true)) {
            return trim($raw);
        }
        throw new BadRequestException('Loại đề thi không hợp lệ');
    }

    public static function optionalExamYear(mixed $raw): ?int
    {
        if ($raw === null || $raw === '' || $raw === 'all') {
            return null;
        }
        if (!is_numeric($raw) || (int)$raw != $raw || (int)$raw < 2015 || (int)$raw > 2035) {
            throw new BadRequestException('Năm thi không hợp lệ');
        }
        return (int)$raw;
    }

    public static function optionalExamDifficulty(mixed $raw): ?string
    {
        if ($raw === null || $raw === '' || $raw === 'all') {
            return null;
        }
        if (!is_string($raw)) {
            throw new BadRequestException('Mức độ khó không hợp lệ');
        }
        $normalized = strtolower(trim($raw));
        $aliasMap = [
            'biet' => 'biet',
            'nhan_biet' => 'biet',
            'hieu' => 'hieu',
            'thong_hieu' => 'hieu',
            'van_dung' => 'van_dung',
            'hon_hop' => 'hon_hop',
            'tong_hop' => 'hon_hop',
        ];
        if (!isset($aliasMap[$normalized])) {
            throw new BadRequestException('Mức độ khó không hợp lệ');
        }
        return $aliasMap[$normalized];
    }

    public static function optionalSearchQuery(mixed $raw): ?string
    {
        if (!is_string($raw)) {
            return null;
        }
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }
        return mb_substr($trimmed, 0, 120);
    }
}
