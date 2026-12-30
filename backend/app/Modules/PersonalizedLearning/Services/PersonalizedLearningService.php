<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Services;

use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Modules\Billing\Services\VipEntitlementService;
use Scholyx\Modules\PersonalizedLearning\Repositories\PersonalizedLearningRepository;
use Scholyx\Modules\PersonalizedLearning\Validators\PersonalizedLearningValidator;
use Scholyx\Modules\Progress\Repositories\ProgressRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;

final class PersonalizedLearningService
{
    /**
     * Optional seam to intercept roadmap LLM analysis in tests without hitting external network.
     *
     * @var (callable(array<string, mixed>): ?string)|null
     */
    private $roadmapAnalyzer;

    /**
     * @param (callable(array<string, mixed>): ?string)|null $roadmapAnalyzer
     */
    public function __construct(?callable $roadmapAnalyzer = null)
    {
        $this->roadmapAnalyzer = $roadmapAnalyzer;
    }

    private static function requireVip(PDO $pdo, string $accountId): void
    {
        if (!VipEntitlementService::hasActiveVip($pdo, $accountId)) {
            throw new ForbiddenException(
                'Tính năng Lộ trình học cá nhân hóa AI chỉ dành cho tài khoản VIP/PRE.',
                'VIP_REQUIRED'
            );
        }
    }

    private static function refundReservedAiTurn(string $accountId): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $txPdo) use ($accountId): void {
                (new AIRepository($txPdo))->decrementDailyUsage($accountId);
            }, [UnitOfWork::LOCK_AI_QUOTA_NAMESPACE, UnitOfWork::hashUuidToInt($accountId)]);
        } catch (\Throwable) {
            // Fail-safe refund
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function getMyRoadmap(string $accountId): array
    {
        $pdo = DatabaseConnection::getInstance();
        self::requireVip($pdo, $accountId);
        $repo = new PersonalizedLearningRepository($pdo);
        $profile = $repo->findProfileByAccount($accountId);
        if ($profile === null) {
            return ['profile' => null, 'roadmap' => null, 'stages' => [], 'tasks' => []];
        }

        $roadmap = $repo->findActiveRoadmap((string)$profile['ma_ho_so']);
        if ($roadmap === null) {
            return ['profile' => $profile, 'roadmap' => null, 'stages' => [], 'tasks' => []];
        }

        $stages = $repo->listStages((string)$roadmap['ma_lo_trinh']);
        $tasks = $repo->listTasks((string)$roadmap['ma_lo_trinh']);

        return [
            'profile' => $profile,
            'roadmap' => $roadmap,
            'stages' => $stages,
            'tasks' => $tasks,
        ];
    }

    /**
     * Tạo hoặc làm mới lộ trình học cá nhân hóa theo mô hình 3 pha an toàn DB:
     * - Pha 1 (Tx1 ngắn): kiểm tra VIP, cập nhật hồ sơ + tiến độ chủ đề, giữ chỗ nguyên tử 1 lượt AI quota (nếu đủ điều kiện).
     * - Pha 2 (NGOÀI DB transaction & advisory lock): gọi LLM phân tích tổng quan; hoàn lượt nếu AI không trả kết quả/lỗi.
     * - Pha 3 (Tx2 ngắn): tắt lộ trình cũ và ghi lộ trình, 3 chặng, nhiệm vụ mới.
     *
     * @return array<string, mixed>
     */
    public function generateOrRefreshRoadmap(string $accountId, mixed $rawBody): array
    {
        $input = PersonalizedLearningValidator::validateGenerateRoadmapInput($rawBody);
        self::requireVip(DatabaseConnection::getInstance(), $accountId);

        // Pha 1 (Tx1 ngắn): cập nhật hồ sơ, tính thành thạo chủ đề và giữ chỗ nguyên tử 1 lượt AI quota (nếu bật).
        $phase1 = UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $input): array {
            self::requireVip($pdo, $accountId);
            $repo = new PersonalizedLearningRepository($pdo);
            $progressRepo = new ProgressRepository($pdo);

            $profile = $repo->upsertLearningProfile($accountId, $input);
            $topicMastery = $progressRepo->computeTopicMastery($accountId);

            foreach ($topicMastery as $tm) {
                $totalLessons = (int)($tm['total_lessons'] ?? 0);
                $completedLessons = (int)($tm['completed_lessons'] ?? 0);
                $lessonRatio = $totalLessons > 0 ? round($completedLessons / $totalLessons, 2) : 0.0;

                $upStmt = $pdo->prepare(
                    "INSERT INTO tien_do_chu_de (
                       ma_ho_so, ma_chu_de, muc_thanh_thao, cap_do, so_cau_gan_nhat, ty_le_bai_da_hoc, cap_nhat_luc
                     )
                     VALUES (:hs, :cd, :ratio, :cap_do, :total_q, :les_ratio, NOW())
                     ON CONFLICT (ma_ho_so, ma_chu_de) DO UPDATE SET
                       muc_thanh_thao = EXCLUDED.muc_thanh_thao,
                       cap_do = EXCLUDED.cap_do,
                       so_cau_gan_nhat = EXCLUDED.so_cau_gan_nhat,
                       ty_le_bai_da_hoc = EXCLUDED.ty_le_bai_da_hoc,
                       cap_nhat_luc = NOW()"
                );
                $upStmt->execute([
                    ':hs' => $profile['ma_ho_so'],
                    ':cd' => $tm['ma_chu_de'],
                    ':ratio' => $tm['mastery_ratio'],
                    ':cap_do' => $tm['cap_do'],
                    ':total_q' => $tm['total_questions_answered'],
                    ':les_ratio' => $lessonRatio,
                ]);
            }

            $prioritizedTopics = $topicMastery;
            usort($prioritizedTopics, static function (array $a, array $b): int {
                if ((bool)$a['la_trong_tam'] !== (bool)$b['la_trong_tam']) {
                    return $a['la_trong_tam'] ? -1 : 1;
                }
                return ((float)$a['mastery_ratio']) <=> ((float)$b['mastery_ratio']);
            });

            $sumMastery = array_reduce(
                $prioritizedTopics,
                static fn(float $acc, array $t): float => $acc + (float)$t['mastery_ratio'],
                0.0
            );
            $avgMastery = count($prioritizedTopics) > 0 ? round($sumMastery / count($prioritizedTopics), 2) : 0.0;

            $daysUntilExam = 90;
            if ($input['targetExamDate'] !== null) {
                $targetTs = strtotime($input['targetExamDate']);
                if ($targetTs !== false) {
                    $daysUntilExam = max(7, (int)ceil(($targetTs - time()) / 86400));
                }
            }
            $timeWarning = ($daysUntilExam * $input['dailyStudyMinutes']) < (count($prioritizedTopics) * 90);

            $aiQuotaReserved = false;
            $aiRepo = new AIRepository($pdo);
            if (
                $aiRepo->isAiEnabledInSystemSettings()
                && $aiRepo->isAiPersonalizationAllowed($accountId)
            ) {
                UnitOfWork::acquireAdvisoryLock($pdo, UnitOfWork::LOCK_AI_QUOTA_NAMESPACE, UnitOfWork::hashUuidToInt($accountId));
                $aiQuota = $aiRepo->getQuota($accountId);
                if ($aiQuota['remainingToday'] > 0) {
                    $aiRepo->incrementDailyUsage($accountId);
                    $aiQuotaReserved = true;
                }
            }

            return [
                'profile' => $profile,
                'prioritizedTopics' => $prioritizedTopics,
                'avgMastery' => $avgMastery,
                'daysUntilExam' => $daysUntilExam,
                'timeWarning' => $timeWarning,
                'aiQuotaReserved' => $aiQuotaReserved,
            ];
        });

        $profile = $phase1['profile'];
        $prioritizedTopics = $phase1['prioritizedTopics'];
        $avgMastery = (float)$phase1['avgMastery'];
        $daysUntilExam = (int)$phase1['daysUntilExam'];
        $timeWarning = (bool)$phase1['timeWarning'];
        $aiQuotaReserved = (bool)$phase1['aiQuotaReserved'];

        // Pha 2 (NGOÀI DB Transaction & Advisory Lock): gọi Python AI / LLM để không giữ kết nối hoặc khóa DB khi chờ mạng.
        $aiNote = 'Lộ trình cá nhân hóa được tạo tự động bởi hệ thống dựa trên kết quả làm bài và mục tiêu môn học.';
        $aiSummaryUsed = false;
        if ($aiQuotaReserved) {
            $analyzer = $this->roadmapAnalyzer ?? static fn(array $payload): ?string => AIService::analyzeRoadmapSummary($payload);
            $aiSummary = null;
            try {
                $aiSummary = $analyzer([
                    'lop_dang_hoc' => (int)($profile['lop_dang_hoc'] ?? 12),
                    'so_phut_hoc_moi_ngay' => $input['dailyStudyMinutes'],
                    'days_until_exam' => $daysUntilExam,
                    'average_mastery' => $avgMastery,
                    'weak_topics' => array_slice($prioritizedTopics, 0, 6),
                ]);
            } catch (\Throwable) {
                $aiSummary = null;
            }

            if (is_string($aiSummary) && trim($aiSummary) !== '') {
                $aiNote = trim($aiSummary);
                $aiSummaryUsed = true;
            } else {
                self::refundReservedAiTurn($accountId);
            }
        }

        // Pha 3 (Tx2 ngắn): lưu lộ trình mới, 3 chặng và danh sách nhiệm vụ.
        try {
            return UnitOfWork::withTransaction(static function (PDO $pdo) use (
                $profile,
                $prioritizedTopics,
                $avgMastery,
                $timeWarning,
                $input,
                $aiNote,
                $aiSummaryUsed
            ): array {
                $repo = new PersonalizedLearningRepository($pdo);

                $weakAssessment = [
                    'evaluatedAt' => gmdate('Y-m-d\TH:i:s.v\Z'),
                    'weakTopicIds' => array_map(
                        static fn(array $t): string => (string)$t['ma_chu_de'],
                        array_slice($prioritizedTopics, 0, 6)
                    ),
                    'averageMastery' => $avgMastery,
                ];
                if ($aiSummaryUsed) {
                    $weakAssessment['aiSummary'] = $aiNote;
                }

                $deactStmt = $pdo->prepare(
                    "UPDATE lo_trinh_hoc_tap SET dang_ap_dung = false WHERE ma_ho_so = :hs AND dang_ap_dung = true"
                );
                $deactStmt->execute([':hs' => $profile['ma_ho_so']]);

                $verStmt = $pdo->prepare(
                    "SELECT COALESCE(MAX(phien_ban), 0)::int + 1 AS next_ver FROM lo_trinh_hoc_tap WHERE ma_ho_so = :hs"
                );
                $verStmt->execute([':hs' => $profile['ma_ho_so']]);
                $verRow = $verStmt->fetch(PDO::FETCH_ASSOC);
                $nextVer = (int)($verRow['next_ver'] ?? 1);
                $maLoTrinh = sprintf('LT_%s_V%d', $profile['ma_ho_so'], $nextVer);

                $vnToday = AIRepository::VN_TODAY_SQL;
                $insRoadmap = $pdo->prepare(
                    "INSERT INTO lo_trinh_hoc_tap (
                       ma_lo_trinh, ma_ho_so, phien_ban, danh_gia_diem_yeu,
                       dang_ap_dung, ngay_bat_dau, ngay_ket_thuc, canh_bao_thieu_thoi_gian, ghi_chu
                     )
                     VALUES (
                       :lt, :hs, :ver, CAST(:weak AS jsonb),
                       true, {$vnToday}, GREATEST(COALESCE(CAST(:end_date AS date), ({$vnToday} + INTERVAL '90 days')::date), {$vnToday}), :warn, :note
                     )
                     RETURNING
                       ma_lo_trinh, ma_ho_so, phien_ban, danh_gia_diem_yeu,
                       dang_ap_dung, ngay_bat_dau, ngay_ket_thuc, canh_bao_thieu_thoi_gian, ghi_chu"
                );
                $insRoadmap->bindValue(':lt', $maLoTrinh);
                $insRoadmap->bindValue(':hs', $profile['ma_ho_so']);
                $insRoadmap->bindValue(':ver', $nextVer, PDO::PARAM_INT);
                $insRoadmap->bindValue(':weak', json_encode($weakAssessment, JSON_UNESCAPED_UNICODE));
                $insRoadmap->bindValue(':end_date', $input['targetExamDate']);
                $insRoadmap->bindValue(':warn', $timeWarning, PDO::PARAM_BOOL);
                $insRoadmap->bindValue(':note', $aiNote);
                $insRoadmap->execute();
                $roadmap = $insRoadmap->fetch(PDO::FETCH_ASSOC) ?: [];
                $roadmap['danh_gia_diem_yeu'] = DatabaseConnection::decodeJson($roadmap['danh_gia_diem_yeu'] ?? '{}', []);

                $stageDefinitions = [
                    [
                        'thu_tu' => 1,
                        'loai_chang' => 'lay_goc_nhan_biet',
                        'muc_tieu' => 'Nắm vững kiến thức nền tảng và câu hỏi mức Nhận biết',
                        'trang_thai' => 'dang_hoc',
                        'nguong_dat' => 0.7,
                    ],
                    [
                        'thu_tu' => 2,
                        'loai_chang' => 'ren_thong_hieu',
                        'muc_tieu' => 'Rèn kỹ năng giải nhanh câu hỏi Thông hiểu và Đúng/Sai 4 mệnh đề',
                        'trang_thai' => 'chua_hoc',
                        'nguong_dat' => 0.75,
                    ],
                    [
                        'thu_tu' => 3,
                        'loai_chang' => 'luyen_van_dung',
                        'muc_tieu' => 'Chinh phục câu trả lời ngắn Vận dụng và luyện đề tổng hợp',
                        'trang_thai' => 'chua_hoc',
                        'nguong_dat' => 0.8,
                    ],
                ];

                $createdStageIds = [];
                foreach ($stageDefinitions as $st) {
                    $maChang = sprintf('CH_%s_%d', $maLoTrinh, $st['thu_tu']);
                    $createdStageIds[] = $maChang;
                    $stStmt = $pdo->prepare(
                        "INSERT INTO chang_hoc_tap (
                           ma_chang, ma_lo_trinh, thu_tu, loai_chang, muc_tieu_can_dat, trang_thai, nguong_dat, ngay_bat_dau
                         )
                         VALUES (:ch, :lt, :ord, :loai, :muc_tieu, :status, :nguong, ({$vnToday} + ((CAST(:ord_offset AS int) - 1) * INTERVAL '14 days'))::date)"
                    );
                    $stStmt->execute([
                        ':ch' => $maChang,
                        ':lt' => $maLoTrinh,
                        ':ord' => $st['thu_tu'],
                        ':ord_offset' => $st['thu_tu'],
                        ':loai' => $st['loai_chang'],
                        ':muc_tieu' => $st['muc_tieu'],
                        ':status' => $st['trang_thai'],
                        ':nguong' => $st['nguong_dat'],
                    ]);
                }

                $selectedTopics = array_slice($prioritizedTopics, 0, 7);
                foreach ($selectedTopics as $i => $topic) {
                    $maNhiemVu = sprintf('NV_%s_D%d', $maLoTrinh, $i + 1);
                    $weekNum = intdiv($i, 7) + 1;
                    if ($topic['cap_do'] === 'yeu') {
                        $reason = sprintf(
                            'Chủ đề đang ở mức Yếu (%d%%) — ưu tiên củng cố ngay',
                            (int)round(((float)$topic['mastery_ratio']) * 100)
                        );
                    } elseif (!empty($topic['la_trong_tam'])) {
                        $reason = 'Chủ đề trọng tâm trong cấu trúc đề thi THPT 2026';
                    } else {
                        $reason = 'Ôn tập theo tiến độ tiêu chuẩn';
                    }

                    $nvStmt = $pdo->prepare(
                        "INSERT INTO nhiem_vu_hoc_tap (
                           ma_nhiem_vu, ma_chang, ma_chu_de, tuan,
                           ngay_hoc, ly_do_de_xuat, thu_tu_trong_ngay, so_phut_du_kien, trang_thai
                         )
                         VALUES (
                           :nv, :ch, :cd, :tuan,
                           ({$vnToday} + (CAST(:day_offset AS int) * INTERVAL '1 day'))::date,
                           :reason, 1, :mins, 'chua_lam'
                         )"
                    );
                    $nvStmt->execute([
                        ':nv' => $maNhiemVu,
                        ':ch' => $createdStageIds[0],
                        ':cd' => $topic['ma_chu_de'],
                        ':tuan' => $weekNum,
                        ':day_offset' => $i,
                        ':reason' => $reason,
                        ':mins' => min($input['dailyStudyMinutes'], 60),
                    ]);
                }

                $stages = $repo->listStages($maLoTrinh);
                $tasks = $repo->listTasks($maLoTrinh);

                return [
                    'profile' => $profile,
                    'roadmap' => $roadmap,
                    'stages' => $stages,
                    'tasks' => $tasks,
                ];
            });
        } catch (\Throwable $e) {
            if ($aiSummaryUsed) {
                self::refundReservedAiTurn($accountId);
            }
            throw $e;
        }
    }

    /**
     * @return array{ok: bool, task: array<string, mixed>}
     */
    public function updateTaskStatus(string $accountId, mixed $rawTaskId, mixed $rawStatus): array
    {
        $taskId = PersonalizedLearningValidator::assertTaskId($rawTaskId);
        $validStatuses = ['chua_lam', 'hoan_thanh', 'bo_qua'];
        if (!is_string($rawStatus) || !in_array($rawStatus, $validStatuses, true)) {
            throw new BadRequestException('Trạng thái nhiệm vụ không hợp lệ');
        }

        $pdo = DatabaseConnection::getInstance();
        self::requireVip($pdo, $accountId);
        $repo = new PersonalizedLearningRepository($pdo);
        $updated = $repo->updateTaskStatus($accountId, $taskId, $rawStatus);
        if ($updated === null) {
            throw new NotFoundException('Không tìm thấy nhiệm vụ học tập thuộc lộ trình của bạn');
        }

        return ['ok' => true, 'task' => $updated];
    }
}
