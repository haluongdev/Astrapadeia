<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Repositories;

use PDO;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * AIRepository — Persistence for AI RAG Knowledge Base (`tai_lieu_tri_thuc`, `tai_lieu_tri_thuc_doan`),
 * Daily Quota (`han_muc_ai_ngay`), Conversation Sessions (`phien_hoi_thoai`), and AI Messages (`tin_nhan_ai`).
 */
final class AIRepository
{
    public const FREE_DAILY_LIMIT = 10;
    public const VIP_DAILY_LIMIT = 50;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function isAiEnabledInSystemSettings(): bool
    {
        try {
            $stmt = $this->pdo->prepare("SELECT value FROM system_settings WHERE key = 'ai_enabled' LIMIT 1");
            $stmt->execute();
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                $val = DatabaseConnection::decodeJson($row['value'], true);
                return $val !== false;
            }
        } catch (\Throwable) {
        }
        return true;
    }

    public function isAiPersonalizationAllowed(string $accountId): bool
    {
        $stmt = $this->pdo->prepare('SELECT ai_personalization FROM student_profiles WHERE account_id = :acc LIMIT 1');
        $stmt->execute([':acc' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return true;
        }
        return (bool)$row['ai_personalization'];
    }

    public function hasActiveVip(string $accountId): bool
    {
        $stmt = $this->pdo->prepare(
            "SELECT EXISTS (
               SELECT 1 FROM dang_ky_pre
               WHERE ma_tai_khoan = :acc_id AND trang_thai = 'active' AND ngay_het_han > NOW()
             ) AS has_vip"
        );
        $stmt->execute([':acc_id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return !empty($row['has_vip']);
    }

    /**
     * @return array{isVip: bool, usedToday: int, dailyLimit: int, remainingToday: int}
     */
    public function getQuota(string $accountId): array
    {
        $isVip = $this->hasActiveVip($accountId);
        $dailyLimit = $isVip ? self::VIP_DAILY_LIMIT : self::FREE_DAILY_LIMIT;

        $stmt = $this->pdo->prepare(
            'SELECT so_luot FROM han_muc_ai_ngay WHERE ma_tai_khoan = :acc AND ngay = CURRENT_DATE'
        );
        $stmt->execute([':acc' => $accountId]);
        $usedToday = (int)($stmt->fetchColumn() ?: 0);

        return [
            'isVip' => $isVip,
            'usedToday' => $usedToday,
            'dailyLimit' => $dailyLimit,
            'remainingToday' => max(0, $dailyLimit - $usedToday),
        ];
    }

    public function incrementDailyUsage(string $accountId): int
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO han_muc_ai_ngay(ma_tai_khoan, ngay, so_luot)
             VALUES (:acc, CURRENT_DATE, 1)
             ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE
               SET so_luot = han_muc_ai_ngay.so_luot + 1
             RETURNING so_luot'
        );
        $stmt->execute([':acc' => $accountId]);
        return (int)$stmt->fetchColumn();
    }

    /**
     * Retrieves approved RAG documents (`tai_lieu_tri_thuc`) and published Grade 12 lessons (`bai_giang`)
     * filtered by the caller's PRE/VIP access tier (`hasActiveVip`).
     * Never returns unapproved/revoked/archived docs or VIP lessons to Free accounts.
     *
     * @return array<int, array{
     *   ma: string,
     *   loai: 'tai_lieu'|'bai_giang',
     *   ma_tai_lieu: string,
     *   ten_tai_lieu: string,
     *   noi_dung: string,
     *   ma_mon: string|null,
     *   ten_mon: string|null,
     *   ma_chu_de: string|null,
     *   ten_chu_de: string|null,
     *   nguon: string|null,
     *   giay_phep: string|null
     * }>
     */
    public function retrieveApprovedKnowledgeDocs(
        string $queryText,
        ?string $subjectId = null,
        int $limit = 4,
        ?string $accountId = null
    ): array {
        $ragParams = [];
        $ragSubjectClause = '';
        $lessonParams = [];
        $lessonSubjectClause = '';
        if ($subjectId !== null && $subjectId !== '') {
            $ragParams[':subj'] = $subjectId;
            $ragSubjectClause = 'AND (t.ma_mon = :subj OR t.ma_mon IS NULL)';
            $lessonParams[':subj'] = $subjectId;
            $lessonSubjectClause = 'AND c.ma_mon = :subj';
        }

        $ragStmt = $this->pdo->prepare(
            "SELECT
               t.ma_tai_lieu,
               t.ten_tai_lieu,
               t.noi_dung,
               t.ma_mon,
               m.ten_mon,
               t.ma_chu_de,
               c.ten_chu_de,
               t.nguon,
               t.giay_phep
             FROM tai_lieu_tri_thuc t
             LEFT JOIN chu_de c ON c.ma_chu_de = t.ma_chu_de
             LEFT JOIN mon_hoc m ON m.ma_mon = COALESCE(t.ma_mon, c.ma_mon)
             WHERE t.da_duyet = true AND t.trang_thai = 'approved'
             {$ragSubjectClause}
             ORDER BY t.updated_at DESC, t.ma_tai_lieu ASC
             LIMIT 60"
        );
        $ragStmt->execute($ragParams);
        $ragRows = $ragStmt->fetchAll(PDO::FETCH_ASSOC);

        // Enforce the exact PRE/VIP access rule using AIRepository::hasActiveVip().
        if ($accountId !== null && $accountId !== '') {
            $allowedTiers = $this->hasActiveVip($accountId) ? ['public', 'free', 'vip'] : ['public', 'free'];
        } else {
            $allowedTiers = ['public'];
        }
        $lessonParams[':tiers'] = DatabaseConnection::toPgTextArray($allowedTiers);

        $lessonStmt = $this->pdo->prepare(
            "SELECT
               b.ma_bai_giang,
               b.tieu_de,
               b.noi_dung,
               b.muc_truy_cap,
               c.ma_mon,
               m.ten_mon,
               b.ma_chu_de,
               c.ten_chu_de
             FROM bai_giang b
             JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
             LEFT JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             WHERE b.trang_thai = 'published'
               AND c.khoi_lop = 12
               AND b.muc_truy_cap = ANY(CAST(:tiers AS text[]))
               {$lessonSubjectClause}
             ORDER BY c.ma_mon ASC, c.thu_tu ASC, b.thu_tu ASC, b.ma_bai_giang ASC
             LIMIT 250"
        );
        $lessonStmt->execute($lessonParams);
        $lessonRows = $lessonStmt->fetchAll(PDO::FETCH_ASSOC);

        $candidates = [];
        foreach ($ragRows as $doc) {
            $candidates[] = [
                'ma' => (string)$doc['ma_tai_lieu'],
                'loai' => 'tai_lieu',
                'ma_tai_lieu' => (string)$doc['ma_tai_lieu'],
                'ten_tai_lieu' => (string)$doc['ten_tai_lieu'],
                'noi_dung' => (string)$doc['noi_dung'],
                'ma_mon' => $doc['ma_mon'] !== null ? (string)$doc['ma_mon'] : null,
                'ten_mon' => $doc['ten_mon'] !== null ? (string)$doc['ten_mon'] : null,
                'ma_chu_de' => $doc['ma_chu_de'] !== null ? (string)$doc['ma_chu_de'] : null,
                'ten_chu_de' => $doc['ten_chu_de'] !== null ? (string)$doc['ten_chu_de'] : null,
                'nguon' => $doc['nguon'] !== null ? (string)$doc['nguon'] : null,
                'giay_phep' => $doc['giay_phep'] !== null ? (string)$doc['giay_phep'] : null,
            ];
        }
        foreach ($lessonRows as $lesson) {
            $subjName = trim((string)($lesson['ten_mon'] ?? $lesson['ma_mon'] ?? ''));
            $chapName = trim((string)($lesson['ten_chu_de'] ?? ''));
            $sourceLabel = trim($subjName . ($subjName !== '' && $chapName !== '' ? ' - ' : '') . $chapName);
            $candidates[] = [
                'ma' => (string)$lesson['ma_bai_giang'],
                'loai' => 'bai_giang',
                'ma_tai_lieu' => (string)$lesson['ma_bai_giang'],
                'ten_tai_lieu' => (string)$lesson['tieu_de'],
                'noi_dung' => (string)$lesson['noi_dung'],
                'ma_mon' => $lesson['ma_mon'] !== null ? (string)$lesson['ma_mon'] : null,
                'ten_mon' => $lesson['ten_mon'] !== null ? (string)$lesson['ten_mon'] : null,
                'ma_chu_de' => $lesson['ma_chu_de'] !== null ? (string)$lesson['ma_chu_de'] : null,
                'ten_chu_de' => $lesson['ten_chu_de'] !== null ? (string)$lesson['ten_chu_de'] : null,
                'nguon' => $sourceLabel !== '' ? $sourceLabel : 'Bài giảng THPT',
                'giay_phep' => null,
            ];
        }

        if (count($candidates) === 0) {
            return [];
        }

        $trimmedQuery = trim($queryText);
        if ($trimmedQuery === '') {
            return array_slice($candidates, 0, $limit);
        }

        $normQuery = LessonRepository::normalizeVietnameseSearch($trimmedQuery);
        $rawTokens = preg_split('/[\s,.;:?!()\[\]"\'|+-]+/u', $normQuery) ?: [];
        $stopwords = [
            'la', 'gi', 'cua', 'va', 'cac', 'nhung', 'nhu', 'the',
            'nao', 'hay', 'de', 'duoc', 've', 'khi', 'cho', 'voi',
        ];
        $allTokens = array_values(array_filter(
            $rawTokens,
            static fn(string $w): bool => mb_strlen($w, 'UTF-8') >= 2
        ));
        $filteredTokens = array_values(array_filter(
            $allTokens,
            static fn(string $w): bool => !in_array($w, $stopwords, true)
        ));
        $keywords = array_values(array_unique(count($filteredTokens) > 0 ? $filteredTokens : $allTokens));

        $bigrams = [];
        for ($i = 0, $n = count($filteredTokens) - 1; $i < $n; $i++) {
            $bigrams[] = $filteredTokens[$i] . ' ' . $filteredTokens[$i + 1];
        }
        $bigrams = array_values(array_unique($bigrams));

        $hintSubject = $subjectId;
        if ($hintSubject === null || $hintSubject === '') {
            $subjectHints = [
                'toan' => 'TOAN',
                'vat li' => 'VAT_LI',
                'vat ly' => 'VAT_LI',
                'hoa hoc' => 'HOA_HOC',
                'sinh hoc' => 'SINH_HOC',
                'lich su' => 'LICH_SU',
                'dia li' => 'DIA_LI',
                'dia ly' => 'DIA_LI',
                'tieng anh' => 'TIENG_ANH',
            ];
            foreach ($subjectHints as $phrase => $code) {
                if (str_contains($normQuery, $phrase)) {
                    $hintSubject = $code;
                    break;
                }
            }
        }

        $preparedDocs = [];
        $docFreq = array_fill_keys($keywords, 0);
        foreach ($candidates as $doc) {
            $normTitle = LessonRepository::normalizeVietnameseSearch($doc['ten_tai_lieu']);
            $normMeta = LessonRepository::normalizeVietnameseSearch(
                ($doc['ten_chu_de'] ?? '') . ' ' . ($doc['ten_mon'] ?? '') . ' ' . ($doc['nguon'] ?? '')
            );
            $normBody = LessonRepository::normalizeVietnameseSearch($doc['noi_dung']);
            $fullHaystack = $normTitle . ' ' . $normMeta . ' ' . $normBody;
            foreach ($keywords as $kw) {
                if (str_contains($fullHaystack, $kw)) {
                    $docFreq[$kw]++;
                }
            }
            $preparedDocs[] = [
                'doc' => $doc,
                'title' => $normTitle,
                'meta' => $normMeta,
                'body' => $normBody,
                'full' => $fullHaystack,
            ];
        }

        $scored = [];
        foreach ($preparedDocs as $item) {
            $score = 0;
            foreach ($keywords as $kw) {
                $df = $docFreq[$kw];
                $rarityBonus = $df === 1 ? 24 : ($df <= 3 ? 12 : ($df <= 8 ? 5 : 1));
                $kwFieldScore = 0;
                if (str_contains($item['title'], $kw)) {
                    $kwFieldScore = 6;
                } elseif (str_contains($item['meta'], $kw)) {
                    $kwFieldScore = 4;
                } elseif (str_contains($item['body'], $kw)) {
                    $kwFieldScore = 2;
                }
                if ($kwFieldScore > 0) {
                    $score += $kwFieldScore + $rarityBonus;
                }
            }
            foreach ($bigrams as $bg) {
                if (str_contains($item['full'], $bg)) {
                    $score += 4;
                }
            }
            if ($hintSubject !== null && $hintSubject !== '' && $item['doc']['ma_mon'] === $hintSubject && $score > 0) {
                $score += 5;
            }

            $scored[] = ['doc' => $item['doc'], 'score' => $score];
        }

        usort($scored, static fn(array $a, array $b): int => $b['score'] <=> $a['score']);

        $matched = array_values(array_filter($scored, static fn(array $item): bool => $item['score'] > 0));
        $chosen = count($matched) > 0 ? array_slice($matched, 0, $limit) : array_slice($scored, 0, min(2, $limit));

        return array_map(static fn(array $item): array => $item['doc'], $chosen);
    }

    public function ensureConversationSession(string $accountId, ?string $sessionId, string $title, ?string $questionId = null): string
    {
        if ($sessionId !== null && trim($sessionId) !== '') {
            $chk = $this->pdo->prepare(
                'SELECT ma_phien FROM phien_hoi_thoai WHERE ma_phien = :id AND ma_tai_khoan = :acc AND xoa_luc IS NULL LIMIT 1'
            );
            $chk->execute([':id' => $sessionId, ':acc' => $accountId]);
            $found = $chk->fetchColumn();
            if (is_string($found) && $found !== '') {
                return $found;
            }
        }

        $newId = 'PHT_' . substr($accountId, 0, 8) . '_' . (int)round(microtime(true) * 1000);
        $validQuestionId = null;
        if ($questionId !== null && trim($questionId) !== '') {
            $qChk = $this->pdo->prepare('SELECT ma_cau_hoi FROM cau_hoi WHERE ma_cau_hoi = :qid LIMIT 1');
            $qChk->execute([':qid' => $questionId]);
            $qFound = $qChk->fetchColumn();
            if (is_string($qFound) && $qFound !== '') {
                $validQuestionId = $qFound;
            }
        }

        $ins = $this->pdo->prepare(
            'INSERT INTO phien_hoi_thoai(ma_phien, ma_tai_khoan, tieu_de, tin_nhan_cuoi_luc, ma_cau_hoi_ngu_canh, so_tin_nhan)
             VALUES (:id, :acc, :title, NOW(), :qid, 0)'
        );
        $ins->execute([
            ':id' => $newId,
            ':acc' => $accountId,
            ':title' => mb_substr(trim($title), 0, 120) ?: 'Hội thoại mới',
            ':qid' => $validQuestionId,
        ]);

        return $newId;
    }

    /**
     * @param string[] $citations
     */
    public function appendMessage(
        string $sessionId,
        string $sender,
        string $content,
        array $citations = [],
        ?int $latencyMs = null
    ): int {
        $stmt = $this->pdo->prepare(
            'INSERT INTO tin_nhan_ai(ma_phien, ben_gui, noi_dung, nguon_trich_dan, do_tre_ms)
             VALUES (:sid, :sender, :content, CAST(:citations AS jsonb), :latency)
             RETURNING ma_tin_nhan'
        );
        $stmt->execute([
            ':sid' => $sessionId,
            ':sender' => $sender,
            ':content' => $content,
            ':citations' => json_encode(array_values($citations), JSON_UNESCAPED_UNICODE) ?: '[]',
            ':latency' => $latencyMs,
        ]);
        $msgId = (int)$stmt->fetchColumn();

        $this->pdo->prepare(
            'UPDATE phien_hoi_thoai SET tin_nhan_cuoi_luc = NOW(), so_tin_nhan = so_tin_nhan + 1 WHERE ma_phien = :sid'
        )->execute([':sid' => $sessionId]);

        return $msgId;
    }

    public function recordFeedback(string $accountId, int $messageId, ?bool $helpful, ?string $reportReason): bool
    {
        $chk = $this->pdo->prepare(
            'SELECT m.ma_tin_nhan
             FROM tin_nhan_ai m
             JOIN phien_hoi_thoai p ON p.ma_phien = m.ma_phien
             WHERE m.ma_tin_nhan = :mid AND p.ma_tai_khoan = :acc'
        );
        $chk->execute([':mid' => $messageId, ':acc' => $accountId]);
        if (!$chk->fetchColumn()) {
            return false;
        }

        if ($helpful !== null) {
            $upd = $this->pdo->prepare('UPDATE tin_nhan_ai SET huu_ich = CAST(:h AS boolean) WHERE ma_tin_nhan = :mid');
            $upd->bindValue(':h', $helpful, PDO::PARAM_BOOL);
            $upd->bindValue(':mid', $messageId, PDO::PARAM_INT);
            $upd->execute();
        }
        if ($reportReason !== null && trim($reportReason) !== '') {
            $upd = $this->pdo->prepare('UPDATE tin_nhan_ai SET bao_cao_sai = :reason, bao_cao_luc = NOW() WHERE ma_tin_nhan = :mid');
            $upd->execute([':reason' => mb_substr(trim($reportReason), 0, 500), ':mid' => $messageId]);
        }

        return true;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listHistory(string $accountId, int $limit = 30): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT m.ma_tin_nhan, m.ma_phien, m.ben_gui, m.noi_dung, m.nguon_trich_dan, m.tao_luc, m.huu_ich, m.bao_cao_sai
             FROM tin_nhan_ai m
             JOIN phien_hoi_thoai p ON p.ma_phien = m.ma_phien
             WHERE p.ma_tai_khoan = :acc AND p.xoa_luc IS NULL
             ORDER BY m.ma_tin_nhan DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':acc', $accountId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = array_reverse($stmt->fetchAll(PDO::FETCH_ASSOC));
        foreach ($rows as &$r) {
            $r['ma_tin_nhan'] = (int)$r['ma_tin_nhan'];
            $r['nguon_trich_dan'] = DatabaseConnection::decodeJson($r['nguon_trich_dan'] ?? '[]', []);
            if ($r['huu_ich'] !== null) {
                $r['huu_ich'] = (bool)$r['huu_ich'];
            }
            $r['tao_luc'] = DatabaseConnection::toIso8601((string)$r['tao_luc']) ?? (string)$r['tao_luc'];
        }
        unset($r);
        return $rows;
    }
}
