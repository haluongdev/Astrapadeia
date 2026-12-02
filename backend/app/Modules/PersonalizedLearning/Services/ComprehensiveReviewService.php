<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Services;

use PDO;
use Scholyx\Modules\Course\Repositories\CourseRepository;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Exam\Services\ExamService;
use Scholyx\Modules\Lesson\Services\LessonService;
use Scholyx\Modules\Practice\Services\PracticeService;
use Scholyx\Modules\Profile\Repositories\ProfileRepository;
use Scholyx\Modules\Question\Services\QuestionService;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * Provides server-side aggregated Comprehensive Review (Ôn Tập Tổng Hợp),
 * subject target filtering, countdown to THPT 2026 exam, and milestones.
 */
final class ComprehensiveReviewService
{
    public const THPT_2026_EXAM_ISO = '2026-06-11T07:30:00+07:00';

    public const SUBJECT_LABELS = [
        'TOAN' => 'Toán Học',
        'VAT_LI' => 'Vật Lý',
        'HOA_HOC' => 'Hóa Học',
        'TIENG_ANH' => 'Tiếng Anh',
        'SINH_HOC' => 'Sinh Học',
        'LICH_SU' => 'Lịch Sử',
        'DIA_LI' => 'Địa Lý',
    ];

    public const CORE_SUBJECT_CODES = ['TOAN', 'VAT_LI', 'HOA_HOC', 'TIENG_ANH'];

    private PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo ?? DatabaseConnection::getInstance();
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function getComprehensiveReviewOverview(string $accountId, array $query = []): array
    {
        $profileRepo = new ProfileRepository($this->pdo);
        $profile = $profileRepo->findByAccount($accountId);

        $selectedSubjectsRaw = $profile['selected_subjects'] ?? [];
        if (!is_array($selectedSubjectsRaw)) {
            $selectedSubjectsRaw = [];
        }
        $targetScoresRaw = $profile['target_scores'] ?? [];
        if ($targetScoresRaw instanceof \stdClass) {
            $targetScoresRaw = (array)$targetScoresRaw;
        }
        if (!is_array($targetScoresRaw)) {
            $targetScoresRaw = [];
        }

        // Normalize targetScores keys to uppercase DB subject codes
        $normalizedScores = [];
        foreach ($targetScoresRaw as $k => $v) {
            $normKey = self::normalizeSubjectCode((string)$k);
            if ($normKey !== null && is_numeric($v)) {
                $normalizedScores[$normKey] = (float)$v;
            }
        }

        $activeSubjectCodes = [];
        foreach ($selectedSubjectsRaw as $raw) {
            $norm = self::normalizeSubjectCode((string)$raw);
            if ($norm !== null && !in_array($norm, $activeSubjectCodes, true)) {
                $activeSubjectCodes[] = $norm;
            }
        }
        if (empty($activeSubjectCodes)) {
            $activeSubjectCodes = self::CORE_SUBJECT_CODES;
        }

        $requestedSubject = isset($query['subject']) ? self::normalizeSubjectCode((string)$query['subject']) : null;
        $filteredCodes = $requestedSubject !== null ? [$requestedSubject] : $activeSubjectCodes;

        $courseRepo = new CourseRepository($this->pdo);
        $allSubjects = $courseRepo->listSubjects();
        $allTopics = $courseRepo->listTopics(null, 12);

        $lessonService = new LessonService();
        $practiceService = new PracticeService();
        $questionService = new QuestionService();
        $examService = new ExamService();

        $allLessons = $lessonService->listLessons(['grade' => 12], $accountId)['items'] ?? [];
        $allExercises = $practiceService->listExercises([])['items'] ?? [];
        $allQuestions = $questionService->listQuestions(['limit' => 100])['items'] ?? [];
        $allExams = $examService->listExams([])['items'] ?? [];

        $coreTopics = array_values(array_filter($allTopics, static function (array $t) use ($filteredCodes): bool {
            return in_array((string)($t['ma_mon'] ?? ''), $filteredCodes, true) && !empty($t['la_trong_tam']);
        }));

        $lessons = array_values(array_filter($allLessons, static function (array $l) use ($filteredCodes): bool {
            return in_array((string)($l['ma_mon'] ?? ''), $filteredCodes, true);
        }));

        $exercises = array_values(array_filter($allExercises, static function (array $ex) use ($filteredCodes): bool {
            return in_array((string)($ex['ma_mon'] ?? ''), $filteredCodes, true);
        }));

        $questions = array_values(array_filter($allQuestions, static function (array $q) use ($filteredCodes): bool {
            return in_array((string)($q['ma_mon'] ?? ''), $filteredCodes, true);
        }));

        $exams = array_values(array_filter($allExams, static function (array $e) use ($filteredCodes): bool {
            return in_array((string)($e['ma_mon'] ?? ''), $filteredCodes, true);
        }));

        $countdown = $this->buildExamCountdown();

        return [
            'targetSubjects' => array_map(static fn(string $code): array => [
                'code' => $code,
                'name' => self::SUBJECT_LABELS[$code] ?? $code,
                'targetScore' => $normalizedScores[$code] ?? null,
            ], $activeSubjectCodes),
            'selectedSubjectFilter' => $requestedSubject ?? 'all',
            'subjectsCatalog' => $allSubjects,
            'coreTopics' => $coreTopics,
            'lessons' => $lessons,
            'exercises' => $exercises,
            'questions' => $questions,
            'exams' => $exams,
            'countdown' => $countdown,
            'milestones' => $countdown['milestones'],
        ];
    }

    public static function normalizeSubjectCode(string $raw): ?string
    {
        $s = trim($raw);
        if ($s === '' || strtolower($s) === 'all') {
            return null;
        }
        $lower = strtolower($s);
        $vietMap = [
            'math' => 'TOAN',
            'toan' => 'TOAN',
            'toán' => 'TOAN',
            'toán học' => 'TOAN',
            'physics' => 'VAT_LI',
            'vat_ly' => 'VAT_LI',
            'vat_li' => 'VAT_LI',
            'vật lý' => 'VAT_LI',
            'vật lí' => 'VAT_LI',
            'chemistry' => 'HOA_HOC',
            'hoa_hoc' => 'HOA_HOC',
            'hóa học' => 'HOA_HOC',
            'english' => 'TIENG_ANH',
            'tieng_anh' => 'TIENG_ANH',
            'tiếng anh' => 'TIENG_ANH',
            'biology' => 'SINH_HOC',
            'sinh_hoc' => 'SINH_HOC',
            'sinh học' => 'SINH_HOC',
            'history' => 'LICH_SU',
            'lich_su' => 'LICH_SU',
            'lịch sử' => 'LICH_SU',
            'geography' => 'DIA_LI',
            'dia_ly' => 'DIA_LI',
            'dia_li' => 'DIA_LI',
            'địa lý' => 'DIA_LI',
            'địa lí' => 'DIA_LI',
        ];
        if (isset($vietMap[$lower])) {
            return $vietMap[$lower];
        }
        try {
            return CourseValidator::optionalSubjectId($s);
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function buildExamCountdown(?\DateTimeImmutable $now = null): array
    {
        $tz = new \DateTimeZone('+07:00');
        $currentTime = $now ?? new \DateTimeImmutable('now', $tz);
        $examDate = new \DateTimeImmutable(self::THPT_2026_EXAM_ISO);

        $diffSeconds = max(0, $examDate->getTimestamp() - $currentTime->getTimestamp());
        $days = intdiv($diffSeconds, 86400);
        $hours = intdiv($diffSeconds % 86400, 3600);
        $minutes = intdiv($diffSeconds % 3600, 60);
        $seconds = $diffSeconds % 60;

        $milestones = [
            [
                'date' => 'Tháng 3/2026',
                'isoDate' => '2026-03-01',
                'event' => 'Hoàn thành chương trình lớp 12 & Bắt đầu luyện đề tổng hợp',
                'status' => $currentTime >= new \DateTimeImmutable('2026-03-01T00:00:00+07:00') ? 'done' : 'upcoming',
            ],
            [
                'date' => 'Tháng 4/2026',
                'isoDate' => '2026-04-15',
                'event' => 'Đăng ký dự thi Tốt nghiệp THPT trực tuyến trên hệ thống Bộ GD&ĐT',
                'status' => $currentTime >= new \DateTimeImmutable('2026-05-01T00:00:00+07:00')
                    ? 'done'
                    : ($currentTime >= new \DateTimeImmutable('2026-03-01T00:00:00+07:00') ? 'active' : 'upcoming'),
            ],
            [
                'date' => 'Tháng 5/2026',
                'isoDate' => '2026-05-15',
                'event' => 'Giai đoạn nước rút: Luyện đề chuẩn cấu trúc 2025-2026 & Rà soát lỗ hổng kiến thức',
                'status' => $currentTime >= new \DateTimeImmutable('2026-06-01T00:00:00+07:00')
                    ? 'done'
                    : ($currentTime >= new \DateTimeImmutable('2026-05-01T00:00:00+07:00') ? 'active' : 'upcoming'),
            ],
            [
                'date' => '11-12/06/2026',
                'isoDate' => '2026-06-11',
                'event' => 'Kỳ thi Tốt nghiệp THPT 2026 (Dự kiến)',
                'status' => $currentTime >= $examDate ? 'done' : 'upcoming',
            ],
        ];

        return [
            'examTitle' => 'Kỳ thi Tốt nghiệp THPT 2026',
            'examDateIso' => self::THPT_2026_EXAM_ISO,
            'serverTimeIso' => $currentTime->format(\DateTimeInterface::ATOM),
            'remainingSeconds' => $diffSeconds,
            'days' => $days,
            'hours' => $hours,
            'minutes' => $minutes,
            'seconds' => $seconds,
            'milestones' => $milestones,
        ];
    }
}
