<?php

declare(strict_types=1);

namespace Scholyx\Modules\Course\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

/**
 * CourseValidator — Validates courseId, subjectId aliases, and grade filters.
 * Exact port of `backend/src/modules/course/validators/course.validator.ts`.
 */
final class CourseValidator
{
    private const VALID_COURSES = '/^[A-Za-z0-9_-]{1,80}$/';
    private const VALID_SUBJECTS = '/^[A-Za-z0-9_-]{1,60}$/';

    public const SUBJECT_ALIAS = [
        'toan' => 'TOAN',
        'TOAN' => 'TOAN',
        'anh' => 'TIENG_ANH',
        'tieng_anh' => 'TIENG_ANH',
        'TIENG_ANH' => 'TIENG_ANH',
        'ly' => 'VAT_LI',
        'vat_li' => 'VAT_LI',
        'vat_ly' => 'VAT_LI',
        'VAT_LI' => 'VAT_LI',
        'VAT_LY' => 'VAT_LI',
        'hoa' => 'HOA_HOC',
        'hoa_hoc' => 'HOA_HOC',
        'HOA_HOC' => 'HOA_HOC',
        'sinh' => 'SINH_HOC',
        'sinh_hoc' => 'SINH_HOC',
        'SINH_HOC' => 'SINH_HOC',
        'su' => 'LICH_SU',
        'lich_su' => 'LICH_SU',
        'LICH_SU' => 'LICH_SU',
        'dia' => 'DIA_LI',
        'dia_li' => 'DIA_LI',
        'dia_ly' => 'DIA_LI',
        'DIA_LI' => 'DIA_LI',
        'DIA_LY' => 'DIA_LI',
        'van' => 'NGU_VAN',
        'ngu_van' => 'NGU_VAN',
        'NGU_VAN' => 'NGU_VAN',
        'tin' => 'TIN_HOC',
        'tin_hoc' => 'TIN_HOC',
        'TIN_HOC' => 'TIN_HOC',
        'ktpl' => 'GDKTPL',
        'gdktpl' => 'GDKTPL',
        'GDKTPL' => 'GDKTPL',
        'cong_nghe' => 'CONG_NGHE',
        'CONG_NGHE' => 'CONG_NGHE',
    ];

    public static function assertCourseId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_COURSES, trim($raw))) {
            throw new BadRequestException('Mã khóa học không hợp lệ');
        }
        return trim($raw);
    }

    public static function optionalSubjectId(mixed $raw): ?string
    {
        if ($raw === null || $raw === '' || $raw === 'all') {
            return null;
        }
        if (!is_string($raw) || !preg_match(self::VALID_SUBJECTS, trim($raw))) {
            throw new BadRequestException('Mã môn học không hợp lệ');
        }
        $trimmed = trim($raw);
        if (isset(self::SUBJECT_ALIAS[$trimmed])) {
            return self::SUBJECT_ALIAS[$trimmed];
        }
        $lower = strtolower($trimmed);
        if (isset(self::SUBJECT_ALIAS[$lower])) {
            return self::SUBJECT_ALIAS[$lower];
        }
        return strtoupper($trimmed);
    }

    public static function optionalGradeFilter(mixed $raw): ?int
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (!is_numeric($raw) || (int)$raw != $raw || !in_array((int)$raw, [10, 11, 12], true)) {
            throw new BadRequestException('Khối lớp không hợp lệ (chỉ nhận 10, 11, 12)');
        }
        return (int)$raw;
    }
}
