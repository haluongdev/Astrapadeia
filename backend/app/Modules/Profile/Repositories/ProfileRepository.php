<?php

declare(strict_types=1);

namespace Scholyx\Modules\Profile\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * ProfileRepository — Persistence for `student_profiles`, `accounts`, `deletion_requests`, and personal data export.
 * Exact port of `backend/src/modules/profile/profile.repository.ts`.
 */
final class ProfileRepository
{
    private const PROFILE_SELECT = "account_id, school, province, selected_subjects, target_scores, to_char(target_exam_date, 'YYYY-MM-DD') AS target_exam_date, ai_personalization, avatar_url, class_name";

    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeProfileRow(array $row): array
    {
        $row['selected_subjects'] = DatabaseConnection::parsePgTextArray($row['selected_subjects'] ?? []);
        $decodedScores = DatabaseConnection::decodeJson($row['target_scores'] ?? '{}', []);
        $row['target_scores'] = is_array($decodedScores) && count($decodedScores) > 0 ? $decodedScores : new \stdClass();
        $row['ai_personalization'] = (bool)($row['ai_personalization'] ?? false);
        if (isset($row['updated_at'])) {
            $row['updated_at'] = DatabaseConnection::toIso8601((string)$row['updated_at']) ?? (string)$row['updated_at'];
        }
        return $row;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findByAccount(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ' . self::PROFILE_SELECT . ' FROM student_profiles WHERE account_id = :id'
        );
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizeProfileRow($row) : null;
    }

    public function updateAccountBasics(string $accountId, ?int $grade, ?string $fullName): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE accounts SET grade = COALESCE(:grade, grade), full_name = COALESCE(:full_name, full_name) WHERE id = :id'
        );
        $stmt->bindValue(':id', $accountId);
        if ($grade !== null) {
            $stmt->bindValue(':grade', $grade, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':grade', null, PDO::PARAM_NULL);
        }
        if ($fullName !== null) {
            $stmt->bindValue(':full_name', $fullName);
        } else {
            $stmt->bindValue(':full_name', null, PDO::PARAM_NULL);
        }
        $stmt->execute();
    }

    /**
     * Upserts the student profile. Only accounts holding the `student` role may own a profile.
     * Also synchronizes `ho_so_hoc_tap` and `muc_tieu_mon_hoc` when selectedSubjects / targetScores / targetExamDate are updated
     * so Personalized Learning & Comprehensive Review stay in sync.
     *
     * @param array<string, mixed> $patch
     * @return array<string, mixed>|null
     */
    public function upsertStudentProfile(array $patch): ?array
    {
        $accountId = (string)$patch['accountId'];
        $selectedPgArray = $patch['selectedSubjects'] !== null
            ? DatabaseConnection::toPgTextArray($patch['selectedSubjects'])
            : null;

        $stmt = $this->pdo->prepare(
            'INSERT INTO student_profiles
                (account_id, school, province, selected_subjects, target_scores, target_exam_date, ai_personalization, class_name, avatar_url)
              SELECT :account_id, :school, :province,
                     COALESCE(CAST(:selected_subjects AS text[]), ARRAY[]::text[]),
                     COALESCE(CAST(:target_scores AS jsonb), \'{}\'::jsonb),
                     CAST(:target_exam_date AS date), COALESCE(CAST(:ai_pers AS boolean), false), :class_name, :avatar_url
              WHERE EXISTS (SELECT 1 FROM account_roles WHERE account_id = :account_id AND role_id = \'student\')
              ON CONFLICT (account_id) DO UPDATE SET
                school = COALESCE(EXCLUDED.school, student_profiles.school),
                province = COALESCE(EXCLUDED.province, student_profiles.province),
                selected_subjects = CASE WHEN CAST(:selected_subjects AS text[]) IS NULL THEN student_profiles.selected_subjects ELSE EXCLUDED.selected_subjects END,
                target_scores = COALESCE(CAST(:target_scores AS jsonb), student_profiles.target_scores),
                target_exam_date = COALESCE(CAST(:target_exam_date AS date), student_profiles.target_exam_date),
                ai_personalization = COALESCE(CAST(:ai_pers AS boolean), student_profiles.ai_personalization),
                class_name = COALESCE(:class_name, student_profiles.class_name),
                avatar_url = COALESCE(:avatar_url, student_profiles.avatar_url)
              RETURNING ' . self::PROFILE_SELECT
        );

        $stmt->bindValue(':account_id', $accountId);
        $stmt->bindValue(':school', $patch['school']);
        $stmt->bindValue(':province', $patch['province']);
        $stmt->bindValue(':selected_subjects', $selectedPgArray);
        $stmt->bindValue(':target_scores', $patch['targetScoresJson']);
        $stmt->bindValue(':target_exam_date', $patch['targetExamDate']);
        if ($patch['aiPersonalization'] !== null) {
            $stmt->bindValue(':ai_pers', $patch['aiPersonalization'], PDO::PARAM_BOOL);
        } else {
            $stmt->bindValue(':ai_pers', null, PDO::PARAM_NULL);
        }
        $stmt->bindValue(':class_name', $patch['className']);
        $stmt->bindValue(':avatar_url', $patch['avatarDataUrl']);
        $stmt->execute();

        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }

        return self::normalizeProfileRow($row);
    }

    public function hasOpenDeletionRequest(string $accountId): bool
    {
        return $this->findOpenDeletionRequest($accountId) !== null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findOpenDeletionRequest(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT id, status, reason, review_note, created_at, handled_at
             FROM deletion_requests
             WHERE account_id = :id AND status IN ('new', 'in_review')
             ORDER BY created_at DESC, id DESC
             LIMIT 1"
        );
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizeDeletionRequestRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listDeletionRequestsForAccount(string $accountId, int $limit = 10): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, status, reason, review_note, created_at, handled_at
             FROM deletion_requests
             WHERE account_id = :id
             ORDER BY created_at DESC, id DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':id', $accountId);
        $stmt->bindValue(':lim', max(1, min(50, $limit)), PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizeDeletionRequestRow'], $rows);
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function normalizeDeletionRequestRow(array $row): array
    {
        if (isset($row['created_at']) && $row['created_at'] !== null) {
            $row['created_at'] = DatabaseConnection::toIso8601((string)$row['created_at']) ?? (string)$row['created_at'];
        }
        if (isset($row['handled_at']) && $row['handled_at'] !== null) {
            $row['handled_at'] = DatabaseConnection::toIso8601((string)$row['handled_at']) ?? (string)$row['handled_at'];
        }
        return $row;
    }

    public function createDeletionRequest(string $accountId): void
    {
        $stmt = $this->pdo->prepare('INSERT INTO deletion_requests(account_id) VALUES (:id)');
        $stmt->execute([':id' => $accountId]);
    }

    /**
     * @return array<string, mixed>
     */
    public function exportOwnedData(string $accountId): array
    {
        $accStmt = $this->pdo->prepare(
            'SELECT id, full_name, email, phone, grade, status, created_at, last_login_at,
                    consent_terms_version, consent_privacy_version, consent_at
             FROM accounts WHERE id = :id'
        );
        $accStmt->execute([':id' => $accountId]);
        $account = $accStmt->fetch(PDO::FETCH_ASSOC) ?: null;

        $profStmt = $this->pdo->prepare(
            "SELECT school, province, class_name, avatar_url, selected_subjects, target_scores,
                    to_char(target_exam_date, 'YYYY-MM-DD') AS target_exam_date, ai_personalization
             FROM student_profiles WHERE account_id = :id"
        );
        $profStmt->execute([':id' => $accountId]);
        $profRow = $profStmt->fetch(PDO::FETCH_ASSOC);
        $profile = $profRow ? self::normalizeProfileRow($profRow) : null;

        $reqStmt = $this->pdo->prepare(
            'SELECT id, status, reason, review_note, created_at, handled_at FROM deletion_requests WHERE account_id = :id ORDER BY created_at DESC, id DESC'
        );
        $reqStmt->execute([':id' => $accountId]);
        $requests = $reqStmt->fetchAll(PDO::FETCH_ASSOC);

        $lesStmt = $this->pdo->prepare(
            'SELECT ma_bai_giang, da_hoan_thanh, tien_do_doc, la_yeu_thich, ghi_chu, lan_hoc_cuoi
             FROM tien_do_bai_giang WHERE ma_tai_khoan = :id ORDER BY lan_hoc_cuoi DESC'
        );
        $lesStmt->execute([':id' => $accountId]);
        $lessonProgress = $lesStmt->fetchAll(PDO::FETCH_ASSOC);

        $attStmt = $this->pdo->prepare(
            'SELECT ma_bai_lam, ma_de, ma_bai_luyen_tap, che_do, tong_diem, trang_thai, thoi_gian_bat_dau, thoi_gian_nop
             FROM bai_lam WHERE ma_tai_khoan = :id ORDER BY thoi_gian_bat_dau DESC'
        );
        $attStmt->execute([':id' => $accountId]);
        $attempts = $attStmt->fetchAll(PDO::FETCH_ASSOC);

        $misStmt = $this->pdo->prepare(
            'SELECT ma_cau_hoi, so_lan_sai, da_khac_phuc, lan_sai_cuoi
             FROM so_cau_sai WHERE ma_tai_khoan = :id ORDER BY lan_sai_cuoi DESC'
        );
        $misStmt->execute([':id' => $accountId]);
        $mistakes = $misStmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'account' => $account,
            'profile' => $profile,
            'deletionRequests' => $requests,
            'lessonProgress' => $lessonProgress,
            'attempts' => $attempts,
            'mistakes' => $mistakes,
        ];
    }
}
