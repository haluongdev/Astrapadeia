<?php

declare(strict_types=1);

namespace Scholyx\Modules\Profile\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Validation\Guards;

/**
 * ProfileValidator & AvatarValidator — Exact port of `avatar.validator.ts` and `profile.service.ts` validation.
 */
final class ProfileValidator
{
    private const DATA_URL_RE = '/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+={0,2}$/';
    private const MAX_DATA_URL_LENGTH = 180_000;
    private const MAX_IMAGE_BYTES = 100 * 1024;

    public static function validateAvatarDataUrl(mixed $value): void
    {
        if (!is_string($value) || strlen($value) > self::MAX_DATA_URL_LENGTH || !preg_match(self::DATA_URL_RE, $value)) {
            throw new BadRequestException('Ảnh đại diện phải là PNG, JPEG hoặc WebP tối đa 100 KB');
        }
        $commaPos = strpos($value, ',');
        $base64 = $commaPos !== false ? substr($value, $commaPos + 1) : '';
        $bytes = base64_decode($base64, true);
        if ($bytes === false || strlen($bytes) === 0 || strlen($bytes) > self::MAX_IMAGE_BYTES || self::sniffImageType($bytes) === null) {
            throw new BadRequestException('Ảnh đại diện không hợp lệ hoặc vượt quá 100 KB');
        }
    }

    private static function sniffImageType(string $bytes): ?string
    {
        if (strlen($bytes) >= 8 && substr($bytes, 0, 8) === "\x89PNG\r\n\x1a\n") {
            return 'png';
        }
        if (strlen($bytes) > 3 && ord($bytes[0]) === 0xFF && ord($bytes[1]) === 0xD8 && ord($bytes[2]) === 0xFF) {
            return 'jpeg';
        }
        if (strlen($bytes) >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP') {
            return 'webp';
        }
        return null;
    }

    /**
     * Validates PATCH `/api/profile` input and returns normalized patch array.
     *
     * @return array{
     *   grade: int|null,
     *   fullName: string|null,
     *   touchesAccount: bool,
     *   school: string|null,
     *   province: string|null,
     *   selectedSubjects: string[]|null,
     *   targetScoresJson: string|null,
     *   targetExamDate: string|null,
     *   aiPersonalization: bool|null,
     *   className: string|null,
     *   avatarDataUrl: string|null
     * }
     */
    public static function validateUpdate(mixed $body): array
    {
        if (!is_array($body)) {
            throw new BadRequestException('Dữ liệu hồ sơ không hợp lệ');
        }

        if (array_key_exists('fullName', $body)) {
            $fn = $body['fullName'];
            if (!is_string($fn) || mb_strlen(trim($fn)) < 2 || mb_strlen(trim($fn)) > 120) {
                throw new BadRequestException('Họ tên phải từ 2 đến 120 ký tự');
            }
        }

        if (array_key_exists('className', $body)) {
            $cn = $body['className'];
            if (!is_string($cn) || mb_strlen($cn) > 40) {
                throw new BadRequestException('Lớp học không hợp lệ');
            }
        }

        if (array_key_exists('avatarDataUrl', $body) && $body['avatarDataUrl'] !== null) {
            self::validateAvatarDataUrl($body['avatarDataUrl']);
        }

        if (array_key_exists('grade', $body) && !Guards::isGrade($body['grade'])) {
            throw new BadRequestException('Khối lớp không hợp lệ');
        }

        foreach (['school', 'province'] as $field) {
            if (array_key_exists($field, $body)) {
                $v = $body[$field];
                if (!is_string($v) || mb_strlen($v) > 200) {
                    throw new BadRequestException('Trường học hoặc tỉnh/thành không hợp lệ');
                }
            }
        }

        if (array_key_exists('selectedSubjects', $body)) {
            $ss = $body['selectedSubjects'];
            if (!is_array($ss) || !array_is_list($ss) || count($ss) > 30) {
                throw new BadRequestException('Danh sách môn học không hợp lệ');
            }
            $seen = [];
            foreach ($ss as $subj) {
                if (!is_string($subj) || strlen($subj) === 0 || strlen($subj) > 80) {
                    throw new BadRequestException('Danh sách môn học không hợp lệ');
                }
                if (isset($seen[$subj])) {
                    throw new BadRequestException('Danh sách môn học không hợp lệ');
                }
                $seen[$subj] = true;
            }
        }

        if (array_key_exists('targetScores', $body)) {
            $ts = $body['targetScores'];
            if (!is_array($ts) || (count($ts) > 0 && array_is_list($ts)) || count($ts) > 30) {
                throw new BadRequestException('Điểm mục tiêu không hợp lệ');
            }
            foreach ($ts as $key => $val) {
                $kStr = (string)$key;
                if ($kStr === '' || strlen($kStr) > 80 || (!is_int($val) && !is_float($val)) || !is_finite((float)$val) || $val < 0 || $val > 10) {
                    throw new BadRequestException('Điểm mục tiêu không hợp lệ');
                }
            }
        }

        if (array_key_exists('allowAiPersonalization', $body) && !is_bool($body['allowAiPersonalization'])) {
            throw new BadRequestException('Lựa chọn cá nhân hóa AI không hợp lệ');
        }

        if (array_key_exists('targetExamDate', $body) && $body['targetExamDate'] !== null) {
            $ted = $body['targetExamDate'];
            if (!is_string($ted) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $ted)) {
                throw new BadRequestException('Ngày thi mục tiêu không hợp lệ');
            }
        }

        $hasGrade = array_key_exists('grade', $body);
        $hasFullName = array_key_exists('fullName', $body);

        return [
            'grade' => $hasGrade ? (int)$body['grade'] : null,
            'fullName' => $hasFullName ? trim((string)$body['fullName']) : null,
            'touchesAccount' => $hasGrade || $hasFullName,
            'school' => array_key_exists('school', $body) ? trim((string)$body['school']) : null,
            'province' => array_key_exists('province', $body) ? trim((string)$body['province']) : null,
            'selectedSubjects' => array_key_exists('selectedSubjects', $body) ? array_values(array_map('strval', $body['selectedSubjects'])) : null,
            'targetScoresJson' => array_key_exists('targetScores', $body)
                ? (count($body['targetScores']) === 0 ? '{}' : (json_encode($body['targetScores'], JSON_UNESCAPED_UNICODE) ?: '{}'))
                : null,
            'targetExamDate' => array_key_exists('targetExamDate', $body) ? ($body['targetExamDate'] === null ? null : (string)$body['targetExamDate']) : null,
            'aiPersonalization' => array_key_exists('allowAiPersonalization', $body) ? (bool)$body['allowAiPersonalization'] : null,
            'className' => array_key_exists('className', $body) ? trim((string)$body['className']) : null,
            'avatarDataUrl' => array_key_exists('avatarDataUrl', $body) ? ($body['avatarDataUrl'] === null ? null : (string)$body['avatarDataUrl']) : null,
        ];
    }
}
