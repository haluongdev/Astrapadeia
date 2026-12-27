<?php

declare(strict_types=1);

namespace Scholyx\Modules\Practice\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;

/**
 * PracticeValidator — Validates practice session creation, answer payloads, and subject/level/format aliases.
 * Supports both Frontend React payload keys and Vietnamese domain aliases while strictly preserving API Contract.
 */
final class PracticeValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    public const SUBJECT_ID_ALIAS = [
        'toan' => 'TOAN',
        'TOAN' => 'TOAN',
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
        'anh' => 'TIENG_ANH',
        'tieng_anh' => 'TIENG_ANH',
        'TIENG_ANH' => 'TIENG_ANH',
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

    public const LEVEL_ALIAS = [
        'biet' => 'biet',
        'nhan_biet' => 'biet',
        'NHAN_BIET' => 'biet',
        'BIET' => 'biet',
        'hieu' => 'hieu',
        'thong_hieu' => 'hieu',
        'THONG_HIEU' => 'hieu',
        'HIEU' => 'hieu',
        'van_dung' => 'van_dung',
        'van_dung_cao' => 'van_dung',
        'VAN_DUNG' => 'van_dung',
        'VAN_DUNG_CAO' => 'van_dung',
        'hon_hop' => 'hon_hop',
        'HON_HOP' => 'hon_hop',
        'all' => 'hon_hop',
    ];

    public const FORMAT_ALIAS = [
        'nhieu_lua_chon' => 'nhieu_lua_chon',
        'NHIEU_LUA_CHON' => 'nhieu_lua_chon',
        'trac_nghiem_4_dap_an' => 'nhieu_lua_chon',
        'TRAC_NGHIEM_4_DAP_AN' => 'nhieu_lua_chon',
        'choice' => 'nhieu_lua_chon',
        'dung_sai' => 'dung_sai',
        'DUNG_SAI' => 'dung_sai',
        'true_false' => 'dung_sai',
        'tra_loi_ngan' => 'tra_loi_ngan',
        'TRA_LOI_NGAN' => 'tra_loi_ngan',
        'short_answer' => 'tra_loi_ngan',
        'hon_hop' => 'hon_hop',
        'HON_HOP' => 'hon_hop',
        'all' => 'hon_hop',
    ];

    public static function normalizeSubjectCode(string $raw): string
    {
        $trimmed = trim($raw);
        if (isset(self::SUBJECT_ID_ALIAS[$trimmed])) {
            return self::SUBJECT_ID_ALIAS[$trimmed];
        }
        $lower = strtolower($trimmed);
        if (isset(self::SUBJECT_ID_ALIAS[$lower])) {
            return self::SUBJECT_ID_ALIAS[$lower];
        }
        return strtoupper($trimmed);
    }

    public static function assertPracticeId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã bài luyện tập không hợp lệ');
        }
        return trim($raw);
    }

    /**
     * @return array{
     *   attemptId: string|null,
     *   practiceId: string|null,
     *   topicId: string|null,
     *   subjectId: string|null,
     *   level: string,
     *   levels: string[]|null,
     *   format: string,
     *   formats: string[]|null,
     *   questionCount: int,
     *   studyMode: bool,
     *   questionIds: string[]|null,
     *   retryMistakes: bool,
     *   forceNew: bool,
     *   allowPartial: bool
     * }
     */
    public static function validateCreatePracticeInput(mixed $body): array
    {
        if (!is_array($body)) {
            throw new BadRequestException('Dữ liệu tạo phiên luyện tập không hợp lệ');
        }

        $attemptIdRaw = $body['attemptId'] ?? $body['maBaiLam'] ?? null;
        $attemptId = is_string($attemptIdRaw) && trim($attemptIdRaw) !== ''
            ? self::assertPracticeId($attemptIdRaw)
            : null;

        $practiceIdRaw = $body['practiceId'] ?? $body['maBai'] ?? null;
        $practiceId = is_string($practiceIdRaw) && trim($practiceIdRaw) !== ''
            ? self::assertPracticeId($practiceIdRaw)
            : null;

        $rawTopicId = $body['topicId'] ?? $body['maChuDe'] ?? null;
        $rawTopicStr = is_string($rawTopicId) && trim($rawTopicId) !== '' ? trim($rawTopicId) : null;
        $topicId = ($rawTopicStr !== null && strtolower($rawTopicStr) !== 'all')
            ? self::assertPracticeId($rawTopicStr)
            : null;

        $rawSubjectId = $body['subjectId'] ?? $body['maMonHoc'] ?? $body['subject'] ?? null;
        $rawSubjectStr = is_string($rawSubjectId) && trim($rawSubjectId) !== ''
            ? self::assertPracticeId($rawSubjectId)
            : null;
        $subjectId = $rawSubjectStr !== null ? self::normalizeSubjectCode($rawSubjectStr) : null;

        $retryMistakes = ($body['retryMistakes'] ?? false) === true;
        $forceNew = ($body['forceNew'] ?? false) === true;
        $allowPartial = ($body['allowPartial'] ?? true) !== false;

        $questionIds = null;
        if (isset($body['questionIds']) && is_array($body['questionIds'])) {
            $filtered = [];
            foreach ($body['questionIds'] as $id) {
                if (is_string($id) && preg_match(self::VALID_ID, trim($id))) {
                    $filtered[] = trim($id);
                }
            }
            if (count($filtered) > 0) {
                $questionIds = array_slice(array_values(array_unique($filtered)), 0, 50);
            }
        }

        if (
            $attemptId === null
            && $practiceId === null
            && $topicId === null
            && $subjectId === null
            && !$retryMistakes
            && ($questionIds === null || count($questionIds) === 0)
        ) {
            throw new BadRequestException('Cần chọn bài luyện tập, chủ đề, môn học hoặc danh sách câu sai cần luyện lại');
        }

        $rawCountKey = array_key_exists('questionCount', $body)
            ? $body['questionCount']
            : ($body['soLuong'] ?? null);

        if ($rawCountKey === null) {
            $questionCount = $questionIds !== null ? count($questionIds) : 10;
        } else {
            if (!is_int($rawCountKey) && !(is_numeric($rawCountKey) && (int)$rawCountKey == $rawCountKey)) {
                throw new BadRequestException('Số câu luyện tập phải từ 1 đến 50');
            }
            $questionCount = (int)$rawCountKey;
        }

        if ($questionCount < 1 || $questionCount > 50) {
            throw new BadRequestException('Số câu luyện tập phải từ 1 đến 50');
        }

        $levels = null;
        if (isset($body['levels']) && is_array($body['levels'])) {
            $parsed = [];
            foreach ($body['levels'] as $x) {
                if (is_string($x)) {
                    $trimmed = trim($x);
                    $mapped = self::LEVEL_ALIAS[$trimmed] ?? self::LEVEL_ALIAS[strtolower($trimmed)] ?? null;
                    if (in_array($mapped, ['biet', 'hieu', 'van_dung'], true)) {
                        $parsed[] = $mapped;
                    } else {
                        throw new BadRequestException('Mức độ khó không hợp lệ');
                    }
                }
            }
            if (count($parsed) > 0) {
                $levels = array_values(array_unique($parsed));
            }
        }

        $rawLevel = $body['level'] ?? $body['mucDo'] ?? $body['difficulty'] ?? null;
        $mappedLevel = 'hon_hop';
        if (is_string($rawLevel) && trim($rawLevel) !== '') {
            $trimmed = trim($rawLevel);
            $alias = self::LEVEL_ALIAS[$trimmed] ?? self::LEVEL_ALIAS[strtolower($trimmed)] ?? null;
            if ($alias === null) {
                throw new BadRequestException('Mức độ khó không hợp lệ');
            }
            $mappedLevel = $alias;
        } elseif ($levels !== null && count($levels) === 1) {
            $mappedLevel = $levels[0];
        }

        $formats = null;
        if (isset($body['formats']) && is_array($body['formats'])) {
            $parsed = [];
            foreach ($body['formats'] as $x) {
                if (is_string($x)) {
                    $trimmed = trim($x);
                    $mapped = self::FORMAT_ALIAS[$trimmed] ?? self::FORMAT_ALIAS[strtolower($trimmed)] ?? null;
                    if (in_array($mapped, ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'], true)) {
                        $parsed[] = $mapped;
                    } else {
                        throw new BadRequestException('Dạng câu hỏi không hợp lệ');
                    }
                }
            }
            if (count($parsed) > 0) {
                $formats = array_values(array_unique($parsed));
            }
        }

        $rawFormat = $body['format'] ?? $body['dangCauHoi'] ?? $body['type'] ?? null;
        $mappedFormat = 'hon_hop';
        if (is_string($rawFormat) && trim($rawFormat) !== '') {
            $trimmed = trim($rawFormat);
            $alias = self::FORMAT_ALIAS[$trimmed] ?? self::FORMAT_ALIAS[strtolower($trimmed)] ?? null;
            if ($alias === null) {
                throw new BadRequestException('Dạng câu hỏi không hợp lệ');
            }
            $mappedFormat = $alias;
        } elseif ($formats !== null && count($formats) === 1) {
            $mappedFormat = $formats[0];
        }

        $studyMode = ($body['studyMode'] ?? false) === true;

        return [
            'attemptId' => $attemptId,
            'practiceId' => $practiceId,
            'topicId' => $topicId,
            'subjectId' => $subjectId,
            'level' => $mappedLevel,
            'levels' => $levels,
            'format' => $mappedFormat,
            'formats' => $formats,
            'questionCount' => $questionCount,
            'studyMode' => $studyMode,
            'questionIds' => $questionIds,
            'retryMistakes' => $retryMistakes,
            'forceNew' => $forceNew,
            'allowPartial' => $allowPartial,
        ];
    }

    /**
     * Validates a map of `{ [questionId]: SubmittedAnswerPayload }`.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function validateAnswerMap(mixed $rawAnswers): array
    {
        if (!is_array($rawAnswers)) {
            throw new BadRequestException('Danh sách câu trả lời không hợp lệ');
        }
        $map = [];
        foreach ($rawAnswers as $questionId => $val) {
            $qId = (string)$questionId;
            if (!preg_match(self::VALID_ID, $qId) || !is_array($val)) {
                continue;
            }

            $entry = [];
            if (array_key_exists('selectedOptionIndex', $val) && is_int($val['selectedOptionIndex'])) {
                $entry['selectedOptionIndex'] = $val['selectedOptionIndex'];
            }
            if (isset($val['selectedOption']) && is_string($val['selectedOption'])) {
                $entry['selectedOption'] = mb_substr($val['selectedOption'], 0, 10);
            }
            if (isset($val['selectedPropositions']) && is_array($val['selectedPropositions']) && !array_is_list($val['selectedPropositions'])) {
                $props = [];
                foreach ($val['selectedPropositions'] as $pk => $pv) {
                    if (is_bool($pv)) {
                        $props[(string)$pk] = $pv;
                    }
                }
                $entry['selectedPropositions'] = $props;
            }
            if (isset($val['shortAnswerText']) && is_string($val['shortAnswerText'])) {
                $entry['shortAnswerText'] = mb_substr($val['shortAnswerText'], 0, 200);
            }
            if (isset($val['essayText']) && is_string($val['essayText'])) {
                $entry['essayText'] = mb_substr($val['essayText'], 0, 20000);
            }
            if (array_key_exists('isFlagged', $val) && is_bool($val['isFlagged'])) {
                $entry['isFlagged'] = $val['isFlagged'];
            }

            $map[$qId] = $entry;
        }
        return $map;
    }
}
