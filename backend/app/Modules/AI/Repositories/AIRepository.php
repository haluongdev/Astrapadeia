<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Repositories;

use PDO;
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
            "SELECT (
               EXISTS (
                 SELECT 1 FROM dang_ky_pre
                 WHERE ma_tai_khoan = :acc_id AND trang_thai = 'active' AND ngay_het_han > NOW()
               )
               OR EXISTS (
                 SELECT 1 FROM giao_dich gd
                 LEFT JOIN goi_pre gp ON gp.id = gd.goi_id OR gp.ma_goi = gd.ma_goi
                 WHERE gd.ma_tai_khoan = :acc_id AND gd.trang_thai = 'paid' AND gd.paid_at IS NOT NULL
                   AND gd.paid_at + (COALESCE(gp.so_ngay, 30) * INTERVAL '1 day') > NOW()
               )
               OR EXISTS (
                 SELECT 1 FROM giao_dich gd2
                 LEFT JOIN goi_pre gp2 ON gp2.id = gd2.goi_id OR gp2.ma_goi = gd2.ma_goi
                 WHERE gd2.ma_tai_khoan = :acc_id AND gd2.trang_thai = 'simulated' AND gd2.completed_at IS NOT NULL
                   AND gd2.completed_at + (COALESCE(gp2.so_ngay, 30) * INTERVAL '1 day') > NOW()
               )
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
     * Retrieves approved RAG documents (`da_duyet = true AND trang_thai = 'approved'`) matching query or subject.
     * Never returns unapproved, revoked, or archived documents.
     *
     * @return array<int, array{ma_tai_lieu: string, ten_tai_lieu: string, noi_dung: string, ma_mon: string|null, nguon: string|null, giay_phep: string|null}>
     */
    public function retrieveApprovedKnowledgeDocs(string $queryText, ?string $subjectId = null, int $limit = 4): array
    {
        $params = [];
        $subjectClause = '';
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subj'] = $subjectId;
            $subjectClause = 'AND (ma_mon = :subj OR ma_mon IS NULL)';
        }

        $stmt = $this->pdo->prepare(
            "SELECT ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, nguon, giay_phep
             FROM tai_lieu_tri_thuc
             WHERE da_duyet = true AND trang_thai = 'approved'
             {$subjectClause}
             ORDER BY updated_at DESC, ma_tai_lieu ASC
             LIMIT 30"
        );
        $stmt->execute($params);
        $allApproved = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (count($allApproved) === 0) {
            return [];
        }

        $keywords = array_values(array_filter(
            preg_split('/[\s,.;:?!()\[\]"\'-]+/u', mb_strtolower($queryText, 'UTF-8')) ?: [],
            static fn(string $w): bool => mb_strlen($w, 'UTF-8') >= 2
        ));

        $scored = [];
        foreach ($allApproved as $doc) {
            $haystack = mb_strtolower(
                ($doc['ten_tai_lieu'] ?? '') . ' ' . ($doc['noi_dung'] ?? '') . ' ' . ($doc['nguon'] ?? ''),
                'UTF-8'
            );
            $score = 0;
            foreach ($keywords as $kw) {
                if (str_contains($haystack, $kw)) {
                    $score += 2;
                }
            }
            $scored[] = ['doc' => $doc, 'score' => $score];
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
