<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Repositories;

use PDO;
use Scholyx\Modules\Progress\Mastery;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * AIRepository — Persistence for AI RAG Knowledge Base (`tai_lieu_tri_thuc`, `tai_lieu_tri_thuc_doan`),
 * Daily Quota (`han_muc_ai_ngay`), Conversation Sessions (`phien_hoi_thoai`), and AI Messages (`tin_nhan_ai`).
 */
final class AIRepository
{
    public const FREE_DAILY_LIMIT = 10;
    public const VIP_DAILY_LIMIT = 50;
    public const VN_TODAY_SQL = "(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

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
        return \Scholyx\Modules\Billing\Services\VipEntitlementService::hasActiveVip($this->pdo, $accountId);
    }

    /**
     * @return array{isVip: bool, usedToday: int, dailyLimit: int, remainingToday: int}
     */
    public function getQuota(string $accountId): array
    {
        $isVip = $this->hasActiveVip($accountId);
        $limits = SystemRepository::getDynamicLimits($this->pdo);
        $dailyLimit = $isVip ? $limits['vipAiDailyLimit'] : $limits['freeAiDailyLimit'];

        $stmt = $this->pdo->prepare(
            'SELECT so_luot FROM han_muc_ai_ngay WHERE ma_tai_khoan = :acc AND ngay = ' . self::VN_TODAY_SQL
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
             VALUES (:acc, ' . self::VN_TODAY_SQL . ', 1)
             ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE
               SET so_luot = han_muc_ai_ngay.so_luot + 1
             RETURNING so_luot'
        );
        $stmt->execute([':acc' => $accountId]);
        return (int)$stmt->fetchColumn();
    }

    public function decrementDailyUsage(string $accountId): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE han_muc_ai_ngay
             SET so_luot = GREATEST(0, so_luot - 1)
             WHERE ma_tai_khoan = :acc AND ngay = ' . self::VN_TODAY_SQL
        );
        $stmt->execute([':acc' => $accountId]);
    }

    public function countApprovedKnowledgeDocs(): int
    {
        $stmt = $this->pdo->query(
            "SELECT COUNT(*)::int FROM tai_lieu_tri_thuc WHERE da_duyet = true AND trang_thai = 'approved'"
        );
        return $stmt ? (int)$stmt->fetchColumn() : 0;
    }

    /**
     * Retrieves approved RAG chunks/documents (`da_duyet = true AND trang_thai = 'approved'`) matching query, subject, and access tier.
     * Uses `public.scholyx_unaccent` on `tai_lieu_tri_thuc_doan.ts_vector` (version-matched) for Vietnamese accent-insensitive FTS,
     * then falls back to accent-insensitive keyword matching on `tai_lieu_tri_thuc`.
     * Never returns unapproved, revoked, archived, VIP-restricted (for Free users), or unrelated zero-score documents.
     *
     * @param string[] $allowedTiers
     * @return array<int, array{ma_tai_lieu: string, ten_tai_lieu: string, noi_dung: string, ma_mon: string|null, nguon: string|null, giay_phep: string|null, muc_truy_cap?: string, thu_tu_doan?: int|null, page_start?: int|null, page_end?: int|null, section_heading?: string|null}>
     */
    public function retrieveApprovedKnowledgeDocs(
        string $queryText,
        ?string $subjectId = null,
        int $limit = 4,
        array $allowedTiers = ['public', 'free']
    ): array {
        $trimmedQuery = trim($queryText);
        if ($trimmedQuery === '') {
            return [];
        }

        $safeLimit = max(1, min(10, $limit));
        $cleanTiers = array_values(array_unique(array_filter(
            array_map(static fn($t): string => strtolower(trim((string)$t)), $allowedTiers),
            static fn(string $t): bool => in_array($t, ['public', 'free', 'vip'], true)
        )));
        if ($cleanTiers === []) {
            $cleanTiers = ['public', 'free'];
        }

        $tierPlaceholders = [];
        $tierParams = [];
        foreach ($cleanTiers as $idx => $tier) {
            $ph = ':tier' . $idx;
            $tierPlaceholders[] = $ph;
            $tierParams[$ph] = $tier;
        }
        $tierInSql = implode(', ', $tierPlaceholders);

        $subjectClause = '';
        $baseParams = $tierParams;
        if ($subjectId !== null && $subjectId !== '') {
            $baseParams[':subj'] = $subjectId;
            $subjectClause = 'AND (t.ma_mon = :subj OR t.ma_mon IS NULL)';
        }

        // 1. Ưu tiên tìm trên bảng đoạn đã lập chỉ mục (`tai_lieu_tri_thuc_doan.ts_vector` không dấu + khớp đúng `rag_version` + lọc `muc_truy_cap`)
        try {
            $ftsSql = "SELECT d.ma_tai_lieu, t.ten_tai_lieu, d.noi_dung_doan AS noi_dung,
                              t.ma_mon, t.nguon, t.giay_phep, d.thu_tu_doan,
                              d.page_start, d.page_end, d.section_heading,
                              COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap
                       FROM tai_lieu_tri_thuc_doan d
                       JOIN tai_lieu_tri_thuc t ON t.ma_tai_lieu = d.ma_tai_lieu AND d.rag_version = t.rag_version
                       WHERE t.da_duyet = true
                         AND t.trang_thai = 'approved'
                         AND COALESCE(t.muc_truy_cap, 'free') IN ({$tierInSql})
                         AND d.ts_vector @@ plainto_tsquery('simple', public.scholyx_unaccent(:q))
                         {$subjectClause}
                       ORDER BY ts_rank(d.ts_vector, plainto_tsquery('simple', public.scholyx_unaccent(:q))) DESC, d.id ASC
                       LIMIT :lim";
            $stmt = $this->pdo->prepare($ftsSql);
            foreach ($baseParams as $k => $v) {
                $stmt->bindValue($k, $v);
            }
            $stmt->bindValue(':q', $trimmedQuery);
            $stmt->bindValue(':lim', $safeLimit, PDO::PARAM_INT);
            $stmt->execute();
            $ftsRows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            if (count($ftsRows) > 0) {
                return $ftsRows;
            }

            // Fallback OR query trên ts_vector (tối đa 8 token chữ/số không dấu an toàn)
            preg_match_all('/[\p{L}\p{N}]{2,}/u', self::stripVietnameseAccents(mb_strtolower($trimmedQuery, 'UTF-8')), $matches);
            $tokens = array_slice(array_values(array_unique($matches[0] ?? [])), 0, 8);
            if (count($tokens) > 0) {
                $orQuery = implode(' | ', $tokens);
                $orSql = "SELECT d.ma_tai_lieu, t.ten_tai_lieu, d.noi_dung_doan AS noi_dung,
                                 t.ma_mon, t.nguon, t.giay_phep, d.thu_tu_doan,
                                 d.page_start, d.page_end, d.section_heading,
                                 COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap
                          FROM tai_lieu_tri_thuc_doan d
                          JOIN tai_lieu_tri_thuc t ON t.ma_tai_lieu = d.ma_tai_lieu AND d.rag_version = t.rag_version
                          WHERE t.da_duyet = true
                            AND t.trang_thai = 'approved'
                            AND COALESCE(t.muc_truy_cap, 'free') IN ({$tierInSql})
                            AND d.ts_vector @@ to_tsquery('simple', public.scholyx_unaccent(:q))
                            {$subjectClause}
                          ORDER BY ts_rank(d.ts_vector, to_tsquery('simple', public.scholyx_unaccent(:q))) DESC, d.id ASC
                          LIMIT :lim";
                $orStmt = $this->pdo->prepare($orSql);
                foreach ($baseParams as $k => $v) {
                    $orStmt->bindValue($k, $v);
                }
                $orStmt->bindValue(':q', $orQuery);
                $orStmt->bindValue(':lim', $safeLimit, PDO::PARAM_INT);
                $orStmt->execute();
                $orRows = $orStmt->fetchAll(PDO::FETCH_ASSOC);
                if (count($orRows) > 0) {
                    return $orRows;
                }
            }
        } catch (\Throwable) {
            // Tiếp tục fallback từ khóa nếu ts_vector chưa sẵn sàng
        }

        // 2. Fallback tìm từ khóa không dấu trên bảng tài liệu chính (lọc chặt muc_truy_cap, KHÔNG trả rác khi score = 0)
        $docSubjectClause = '';
        $docParams = $tierParams;
        if ($subjectId !== null && $subjectId !== '') {
            $docParams[':subj'] = $subjectId;
            $docSubjectClause = 'AND (ma_mon = :subj OR ma_mon IS NULL)';
        }

        $stmt = $this->pdo->prepare(
            "SELECT ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, nguon, giay_phep,
                    COALESCE(muc_truy_cap, 'free') AS muc_truy_cap
             FROM tai_lieu_tri_thuc
             WHERE da_duyet = true
               AND trang_thai = 'approved'
               AND COALESCE(muc_truy_cap, 'free') IN ({$tierInSql})
             {$docSubjectClause}
             ORDER BY updated_at DESC, ma_tai_lieu ASC
             LIMIT 30"
        );
        $stmt->execute($docParams);
        $allApproved = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (count($allApproved) === 0) {
            return [];
        }

        $foldedQuery = self::stripVietnameseAccents(mb_strtolower($trimmedQuery, 'UTF-8'));
        $keywords = array_values(array_filter(
            preg_split('/[\s,.;:?!()\[\]"\'-]+/u', $foldedQuery) ?: [],
            static fn(string $w): bool => mb_strlen($w, 'UTF-8') >= 2
        ));
        if (count($keywords) === 0) {
            return [];
        }

        $scored = [];
        foreach ($allApproved as $doc) {
            $haystack = self::stripVietnameseAccents(mb_strtolower(
                ($doc['ten_tai_lieu'] ?? '') . ' ' . ($doc['noi_dung'] ?? '') . ' ' . ($doc['nguon'] ?? ''),
                'UTF-8'
            ));
            $score = 0;
            foreach ($keywords as $kw) {
                if (str_contains($haystack, $kw)) {
                    $score += 2;
                }
            }
            if ($score > 0) {
                $scored[] = ['doc' => $doc, 'score' => $score];
            }
        }

        if (count($scored) === 0) {
            return [];
        }

        usort($scored, static fn(array $a, array $b): int => $b['score'] <=> $a['score']);

        return array_map(
            static fn(array $item): array => $item['doc'],
            array_slice($scored, 0, $safeLimit)
        );
    }

    private static function stripVietnameseAccents(string $text): string
    {
        static $map = [
            'à' => 'a', 'á' => 'a', 'ạ' => 'a', 'ả' => 'a', 'ã' => 'a',
            'â' => 'a', 'ầ' => 'a', 'ấ' => 'a', 'ậ' => 'a', 'ẩ' => 'a', 'ẫ' => 'a',
            'ă' => 'a', 'ằ' => 'a', 'ắ' => 'a', 'ặ' => 'a', 'ẳ' => 'a', 'ẵ' => 'a',
            'è' => 'e', 'é' => 'e', 'ẹ' => 'e', 'ẻ' => 'e', 'ẽ' => 'e',
            'ê' => 'e', 'ề' => 'e', 'ế' => 'e', 'ệ' => 'e', 'ể' => 'e', 'ễ' => 'e',
            'ì' => 'i', 'í' => 'i', 'ị' => 'i', 'ỉ' => 'i', 'ĩ' => 'i',
            'ò' => 'o', 'ó' => 'o', 'ọ' => 'o', 'ỏ' => 'o', 'õ' => 'o',
            'ô' => 'o', 'ồ' => 'o', 'ố' => 'o', 'ộ' => 'o', 'ổ' => 'o', 'ỗ' => 'o',
            'ơ' => 'o', 'ờ' => 'o', 'ớ' => 'o', 'ợ' => 'o', 'ở' => 'o', 'ỡ' => 'o',
            'ù' => 'u', 'ú' => 'u', 'ụ' => 'u', 'ủ' => 'u', 'ũ' => 'u',
            'ư' => 'u', 'ừ' => 'u', 'ứ' => 'u', 'ự' => 'u', 'ử' => 'u', 'ữ' => 'u',
            'ỳ' => 'y', 'ý' => 'y', 'ỵ' => 'y', 'ỷ' => 'y', 'ỹ' => 'y',
            'đ' => 'd',
            'À' => 'A', 'Á' => 'A', 'Ạ' => 'A', 'Ả' => 'A', 'Ã' => 'A',
            'Â' => 'A', 'Ầ' => 'A', 'Ấ' => 'A', 'Ậ' => 'A', 'Ẩ' => 'A', 'Ẫ' => 'A',
            'Ă' => 'A', 'Ằ' => 'A', 'Ắ' => 'A', 'Ặ' => 'A', 'Ẳ' => 'A', 'Ẵ' => 'A',
            'È' => 'E', 'É' => 'E', 'Ẹ' => 'E', 'Ẻ' => 'E', 'Ẽ' => 'E',
            'Ê' => 'E', 'Ề' => 'E', 'Ế' => 'E', 'Ệ' => 'E', 'Ể' => 'E', 'Ễ' => 'E',
            'Ì' => 'I', 'Í' => 'I', 'Ị' => 'I', 'Ỉ' => 'I', 'Ĩ' => 'I',
            'Ò' => 'O', 'Ó' => 'O', 'Ọ' => 'O', 'Ỏ' => 'O', 'Õ' => 'O',
            'Ô' => 'O', 'Ồ' => 'O', 'Ố' => 'O', 'Ộ' => 'O', 'Ổ' => 'O', 'Ỗ' => 'O',
            'Ơ' => 'O', 'Ờ' => 'O', 'Ớ' => 'O', 'Ợ' => 'O', 'Ở' => 'O', 'Ỡ' => 'O',
            'Ù' => 'U', 'Ú' => 'U', 'Ụ' => 'U', 'Ủ' => 'U', 'Ũ' => 'U',
            'Ư' => 'U', 'Ừ' => 'U', 'Ứ' => 'U', 'Ự' => 'U', 'Ử' => 'U', 'Ữ' => 'U',
            'Ỳ' => 'Y', 'Ý' => 'Y', 'Ỵ' => 'Y', 'Ỷ' => 'Y', 'Ỹ' => 'Y',
            'Đ' => 'D',
        ];
        return strtr($text, $map);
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
        ?int $latencyMs = null,
        ?int $totalTokens = null
    ): int {
        $stmt = $this->pdo->prepare(
            'INSERT INTO tin_nhan_ai(ma_phien, ben_gui, noi_dung, nguon_trich_dan, do_tre_ms, so_token)
             VALUES (:sid, :sender, :content, CAST(:citations AS jsonb), :latency, :tokens)
             RETURNING ma_tin_nhan'
        );
        $stmt->bindValue(':sid', $sessionId);
        $stmt->bindValue(':sender', $sender);
        $stmt->bindValue(':content', $content);
        $stmt->bindValue(':citations', json_encode(array_values($citations), JSON_UNESCAPED_UNICODE) ?: '[]');
        if ($latencyMs !== null && $latencyMs >= 0) {
            $stmt->bindValue(':latency', $latencyMs, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':latency', null, PDO::PARAM_NULL);
        }
        if ($totalTokens !== null && $totalTokens >= 0) {
            $stmt->bindValue(':tokens', $totalTokens, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':tokens', null, PDO::PARAM_NULL);
        }
        $stmt->execute();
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
            if ($helpful === false) {
                $upd = $this->pdo->prepare(
                    "UPDATE tin_nhan_ai
                     SET huu_ich = false,
                         xu_ly_trang_thai = 'open'
                     WHERE ma_tin_nhan = :mid"
                );
                $upd->bindValue(':mid', $messageId, PDO::PARAM_INT);
                $upd->execute();
            } else {
                $upd = $this->pdo->prepare('UPDATE tin_nhan_ai SET huu_ich = true WHERE ma_tin_nhan = :mid');
                $upd->bindValue(':mid', $messageId, PDO::PARAM_INT);
                $upd->execute();
            }
        }
        if ($reportReason !== null && trim($reportReason) !== '') {
            $upd = $this->pdo->prepare(
                "UPDATE tin_nhan_ai
                 SET bao_cao_sai = :reason,
                     bao_cao_luc = NOW(),
                     xu_ly_trang_thai = 'open'
                 WHERE ma_tin_nhan = :mid"
            );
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

    /**
     * Fetches the most recent conversation turns for Python stateless `/chat` history.
     *
     * @return array<int, array{role: string, content: string}>
     */
    public function getRecentSessionHistory(string $sessionId, int $limit = 10): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ben_gui, noi_dung
             FROM tin_nhan_ai
             WHERE ma_phien = :sid
             ORDER BY ma_tin_nhan DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':sid', $sessionId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = array_reverse($stmt->fetchAll(PDO::FETCH_ASSOC));
        $history = [];
        foreach ($rows as $r) {
            $history[] = [
                'role' => ($r['ben_gui'] ?? '') === 'hoc_sinh' ? 'user' : 'assistant',
                'content' => mb_substr((string)($r['noi_dung'] ?? ''), 0, 1200, 'UTF-8'),
            ];
        }
        return $history;
    }

    /**
     * @return array{noi_dung: string, ma_mon: string|null, ma_chu_de: string|null, ten_chu_de: string|null, khoi_lop: int|null}|null
     */
    public function getQuestionContext(string $questionId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT q.noi_dung, q.ma_chu_de, c.ma_mon, c.ten_chu_de, c.khoi_lop
             FROM cau_hoi q
             LEFT JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE q.ma_cau_hoi = :qid
             LIMIT 1'
        );
        $stmt->execute([':qid' => $questionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        return [
            'noi_dung' => (string)($row['noi_dung'] ?? ''),
            'ma_mon' => $row['ma_mon'] !== null ? (string)$row['ma_mon'] : null,
            'ma_chu_de' => $row['ma_chu_de'] !== null ? (string)$row['ma_chu_de'] : null,
            'ten_chu_de' => $row['ten_chu_de'] !== null ? (string)$row['ten_chu_de'] : null,
            'khoi_lop' => $row['khoi_lop'] !== null ? (int)$row['khoi_lop'] : null,
        ];
    }

    public function hasActiveAttemptForQuestion(string $accountId, string $questionId): bool
    {
        $stmt = $this->pdo->prepare(
            "SELECT 1
             FROM bai_lam bl
             LEFT JOIN cau_hoi_trong_de ctd ON ctd.ma_de = bl.ma_de AND ctd.ma_cau_hoi = :qid
             LEFT JOIN bai_luyen_tap_cau_hoi blt ON blt.ma_bai_lam = bl.ma_bai_lam AND blt.ma_cau_hoi = :qid
             WHERE bl.ma_tai_khoan = :acc
               AND bl.trang_thai = 'dang_lam'
               AND (ctd.ma_cau_hoi IS NOT NULL OR blt.ma_cau_hoi IS NOT NULL)
             LIMIT 1"
        );
        $stmt->execute([':acc' => $accountId, ':qid' => $questionId]);
        return (bool)$stmt->fetchColumn();
    }

    /**
     * @param array<string, mixed> $filters
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, hasMore: bool}
     */
    public function listRagDocumentsPaginated(array $filters = []): array
    {
        $where = [];
        $params = [];

        $subjectId = trim((string)($filters['subjectId'] ?? ''));
        if ($subjectId !== '') {
            $where[] = 'ma_mon = :subject_id';
            $params[':subject_id'] = $subjectId;
        }
        $status = trim((string)($filters['status'] ?? ''));
        if (in_array($status, ['draft', 'processing', 'approved', 'revoked', 'archived'], true)) {
            $where[] = 'trang_thai = :status';
            $params[':status'] = $status;
        }
        $sourceKind = trim((string)($filters['sourceKind'] ?? ''));
        if (in_array($sourceKind, ['manual', 'lesson_sync'], true)) {
            $where[] = "COALESCE(nguon_loai, 'manual') = :source_kind";
            $params[':source_kind'] = $sourceKind;
        }
        $search = trim((string)($filters['q'] ?? $filters['search'] ?? ''));
        if ($search !== '') {
            $escaped = addcslashes(mb_substr($search, 0, 120), '\\%_');
            $where[] = '(ten_tai_lieu ILIKE :q OR ma_tai_lieu ILIKE :q)';
            $params[':q'] = '%' . $escaped . '%';
        }

        $whereSql = $where !== [] ? ('WHERE ' . implode(' AND ', $where)) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*)::int FROM tai_lieu_tri_thuc {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $page = max(1, (int)($filters['page'] ?? 1));
        $limit = max(1, min(100, (int)($filters['limit'] ?? 50)));
        $offset = ($page - 1) * $limit;

        $includeContent = filter_var($filters['includeContent'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $contentCol = $includeContent
            ? "noi_dung, LEFT(COALESCE(noi_dung, ''), 300) AS noi_dung_excerpt, CHAR_LENGTH(COALESCE(noi_dung, ''))::int AS content_length"
            : "LEFT(COALESCE(noi_dung, ''), 300) AS noi_dung_excerpt, CHAR_LENGTH(COALESCE(noi_dung, ''))::int AS content_length";

        $sql = "SELECT ma_tai_lieu, ten_tai_lieu, {$contentCol}, ma_chu_de, ma_mon, khoi_lop,
                       nguon, giay_phep, loai_tep, duong_dan_tep, ten_tep_goc,
                       COALESCE(storage_disk, 'cms_private') AS storage_disk,
                       trang_thai, da_duyet,
                       COALESCE(muc_truy_cap, 'free') AS muc_truy_cap,
                       COALESCE(nguon_loai, 'manual') AS nguon_loai,
                       ma_bai_giang_nguon,
                       so_doan, lan_lap_chi_muc_cuoi, created_at, updated_at, rag_version, rag_job_state, rag_job_at, rag_checksum
                FROM tai_lieu_tri_thuc
                {$whereSql}
                ORDER BY updated_at DESC, ma_tai_lieu ASC
                LIMIT :lim OFFSET :off";

        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['da_duyet'] = (bool)($r['da_duyet'] ?? false);
            $r['so_doan'] = (int)($r['so_doan'] ?? 0);
            $r['content_length'] = (int)($r['content_length'] ?? 0);
            $r['khoi_lop'] = $r['khoi_lop'] !== null ? (int)$r['khoi_lop'] : null;
            $r['muc_truy_cap'] = (string)($r['muc_truy_cap'] ?? 'free');
            $r['nguon_loai'] = (string)($r['nguon_loai'] ?? 'manual');
            $r['rag_version'] = (int)($r['rag_version'] ?? 1);
        }
        unset($r);

        return [
            'items' => $rows,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'hasMore' => ($offset + count($rows)) < $total,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listRagDocuments(): array
    {
        return $this->listRagDocumentsPaginated(['limit' => 100, 'includeContent' => true])['items'];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findRagDocument(string $docId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                    nguon, giay_phep, loai_tep, duong_dan_tep, ten_tep_goc,
                    COALESCE(storage_disk, 'cms_private') AS storage_disk,
                    trang_thai, da_duyet,
                    COALESCE(muc_truy_cap, 'free') AS muc_truy_cap,
                    COALESCE(nguon_loai, 'manual') AS nguon_loai,
                    ma_bai_giang_nguon,
                    so_doan, lan_lap_chi_muc_cuoi, rag_version, rag_job_state, rag_job_at, rag_checksum
             FROM tai_lieu_tri_thuc
             WHERE ma_tai_lieu = :id
             LIMIT 1"
        );
        $stmt->execute([':id' => $docId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['da_duyet'] = (bool)($row['da_duyet'] ?? false);
        $row['so_doan'] = (int)($row['so_doan'] ?? 0);
        $row['rag_version'] = (int)($row['rag_version'] ?? 1);
        return $row;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function upsertRagDocument(string $docId, array $data, ?string $actorId = null): array
    {
        $status = (string)($data['trang_thai'] ?? 'draft');
        $approved = $status === 'approved';
        $rawTier = strtolower(trim((string)($data['muc_truy_cap'] ?? 'free')));
        $accessTier = in_array($rawTier, ['public', 'free', 'vip'], true) ? $rawTier : 'free';
        $stmt = $this->pdo->prepare(
            "INSERT INTO tai_lieu_tri_thuc (
               ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
               nguon, giay_phep, loai_tep, duong_dan_tep, trang_thai, da_duyet, muc_truy_cap,
               nguoi_duyet, duyet_luc, created_by, updated_at
             )
             VALUES (
               :id, :title, :content, :topic, :subj, :grade,
               :src, :lic, :ftype, :fpath, :status, :approved, :tier,
               CASE WHEN :approved THEN CAST(:actor AS uuid) ELSE NULL END,
               CASE WHEN :approved THEN NOW() ELSE NULL END,
               :actor, NOW()
             )
             ON CONFLICT (ma_tai_lieu) DO UPDATE SET
               ten_tai_lieu = EXCLUDED.ten_tai_lieu,
               noi_dung = EXCLUDED.noi_dung,
               ma_chu_de = EXCLUDED.ma_chu_de,
               ma_mon = EXCLUDED.ma_mon,
               khoi_lop = EXCLUDED.khoi_lop,
               nguon = EXCLUDED.nguon,
               giay_phep = EXCLUDED.giay_phep,
               loai_tep = EXCLUDED.loai_tep,
               duong_dan_tep = COALESCE(EXCLUDED.duong_dan_tep, tai_lieu_tri_thuc.duong_dan_tep),
               trang_thai = EXCLUDED.trang_thai,
               da_duyet = EXCLUDED.da_duyet,
               muc_truy_cap = EXCLUDED.muc_truy_cap,
               nguoi_duyet = CASE WHEN EXCLUDED.da_duyet THEN CAST(:actor AS uuid) ELSE tai_lieu_tri_thuc.nguoi_duyet END,
               duyet_luc = CASE WHEN EXCLUDED.da_duyet THEN COALESCE(tai_lieu_tri_thuc.duyet_luc, NOW()) ELSE tai_lieu_tri_thuc.duyet_luc END,
               thu_hoi_luc = CASE WHEN EXCLUDED.trang_thai = 'revoked' THEN NOW() ELSE NULL END,
               updated_at = NOW()
             RETURNING ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                       nguon, giay_phep, loai_tep, duong_dan_tep, ten_tep_goc, storage_disk,
                       trang_thai, da_duyet, muc_truy_cap, nguon_loai, ma_bai_giang_nguon,
                       so_doan, lan_lap_chi_muc_cuoi, rag_version, rag_job_state, rag_job_at"
        );
        $stmt->bindValue(':id', $docId);
        $stmt->bindValue(':title', (string)$data['ten_tai_lieu']);
        $stmt->bindValue(':content', (string)($data['noi_dung'] ?? ''));
        $stmt->bindValue(':topic', $data['ma_chu_de'] ?? null);
        $stmt->bindValue(':subj', $data['ma_mon'] ?? null);
        if (isset($data['khoi_lop']) && $data['khoi_lop'] !== null) {
            $stmt->bindValue(':grade', (int)$data['khoi_lop'], PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':grade', null, PDO::PARAM_NULL);
        }
        $stmt->bindValue(':src', $data['nguon'] ?? null);
        $stmt->bindValue(':lic', $data['giay_phep'] ?? null);
        $stmt->bindValue(':ftype', (string)($data['loai_tep'] ?? 'txt'));
        $stmt->bindValue(':fpath', $data['duong_dan_tep'] ?? null);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':approved', $approved, PDO::PARAM_BOOL);
        $stmt->bindValue(':tier', $accessTier);
        $stmt->bindValue(':actor', $actorId);
        $stmt->execute();
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    }

    public function updateRagDocumentStatus(string $docId, string $status, ?string $actorId = null): ?array
    {
        $approved = $status === 'approved';
        $stmt = $this->pdo->prepare(
            "UPDATE tai_lieu_tri_thuc
             SET trang_thai = :status,
                 da_duyet = :approved,
                 nguoi_duyet = CASE WHEN :approved THEN CAST(:actor AS uuid) ELSE nguoi_duyet END,
                 duyet_luc = CASE WHEN :approved THEN NOW() ELSE duyet_luc END,
                 thu_hoi_luc = CASE WHEN :status = 'revoked' THEN NOW() ELSE NULL END,
                 updated_at = NOW()
             WHERE ma_tai_lieu = :id
             RETURNING ma_tai_lieu, ten_tai_lieu, trang_thai, da_duyet, so_doan, lan_lap_chi_muc_cuoi"
        );
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':approved', $approved, PDO::PARAM_BOOL);
        $stmt->bindValue(':actor', $actorId);
        $stmt->bindValue(':id', $docId);
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        if (in_array($status, ['revoked', 'archived'], true)) {
            $del = $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id');
            $del->execute([':id' => $docId]);
        }
        return $row;
    }

    public function updateRagIndexStats(string $docId, int $chunkCount): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE tai_lieu_tri_thuc
             SET so_doan = :cnt, lan_lap_chi_muc_cuoi = NOW(), updated_at = NOW()
             WHERE ma_tai_lieu = :id'
        );
        $stmt->bindValue(':cnt', max(0, $chunkCount), PDO::PARAM_INT);
        $stmt->bindValue(':id', $docId);
        $stmt->execute();
    }

    /**
     * Attaches a validated physical file key from `CmsStorage` onto a RAG document.
     *
     * @return array<string, mixed>|null
     */
    public function attachRagDocumentFile(
        string $docId,
        string $filePath,
        string $originalName,
        string $fileType,
        string $storageDisk
    ): ?array {
        $stmt = $this->pdo->prepare(
            "UPDATE tai_lieu_tri_thuc
             SET duong_dan_tep = :fpath,
                 ten_tep_goc = :orig,
                 loai_tep = :ftype,
                 storage_disk = :disk,
                 updated_at = NOW()
             WHERE ma_tai_lieu = :id
               AND COALESCE(nguon_loai, 'manual') <> 'lesson_sync'
             RETURNING ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                       nguon, giay_phep, loai_tep, duong_dan_tep, ten_tep_goc, storage_disk,
                       trang_thai, da_duyet, muc_truy_cap, nguon_loai, ma_bai_giang_nguon,
                       so_doan, lan_lap_chi_muc_cuoi, rag_version, rag_job_state, rag_job_at"
        );
        $stmt->execute([
            ':fpath' => $filePath,
            ':orig' => $originalName,
            ':ftype' => $fileType,
            ':disk' => $storageDisk,
            ':id' => $docId,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['da_duyet'] = (bool)($row['da_duyet'] ?? false);
        $row['so_doan'] = (int)($row['so_doan'] ?? 0);
        $row['rag_version'] = (int)($row['rag_version'] ?? 1);
        return $row;
    }

    /**
     * Safely updates `rag_job_state` only when `rag_version` still matches and the document is not revoked/archived.
     */
    public function markRagJobState(string $docId, string $state, ?int $expectedVersion = null): int
    {
        if (!in_array($state, ['idle', 'running', 'ready', 'failed', 'stale'], true)) {
            return 0;
        }
        $sql = "UPDATE tai_lieu_tri_thuc
                SET rag_job_state = :st,
                    rag_job_at = NOW()
                WHERE ma_tai_lieu = :id
                  AND trang_thai NOT IN ('revoked', 'archived')";
        $params = [':st' => $state, ':id' => $docId];
        if ($expectedVersion !== null) {
            $sql .= ' AND rag_version = :ver';
            $params[':ver'] = $expectedVersion;
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->rowCount();
    }

    /**
     * Fallback chunking in PostgreSQL when Python AI Service is unavailable.
     *
     * @param string[] $chunks
     */
    public function replaceFallbackChunks(string $docId, array $chunks, int $version, string $checksum): int
    {
        $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')
            ->execute([':id' => $docId]);

        $ins = $this->pdo->prepare(
            "INSERT INTO tai_lieu_tri_thuc_doan
               (ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding_model, ts_vector, rag_version)
             VALUES (:id, :idx, :txt, :len, 'pg-tsvector-fallback', to_tsvector('simple', public.scholyx_unaccent(:txt)), :version)"
        );

        $count = 0;
        foreach ($chunks as $i => $chunkText) {
            $clean = trim($chunkText);
            if ($clean === '') {
                continue;
            }
            $ins->execute([
                ':id' => $docId,
                ':idx' => $i,
                ':txt' => $clean,
                ':len' => mb_strlen($clean, 'UTF-8'), ':version' => $version,
            ]);
            $count++;
        }

        $this->pdo->prepare("UPDATE tai_lieu_tri_thuc SET so_doan=?, lan_lap_chi_muc_cuoi=now(), rag_checksum=?,
            rag_job_id=NULL, rag_job_state='ready', rag_job_at=now() WHERE ma_tai_lieu=?")->execute([$count,$checksum,$docId]);
        return $count;
    }

    public function resolveDefaultTopicId(?string $preferredTopicId, ?string $subjectId): ?string
    {
        if ($preferredTopicId !== null && trim($preferredTopicId) !== '') {
            $chk = $this->pdo->prepare('SELECT ma_chu_de, ma_mon FROM chu_de WHERE ma_chu_de = :id LIMIT 1');
            $chk->execute([':id' => trim($preferredTopicId)]);
            $found = $chk->fetch(PDO::FETCH_ASSOC);
            if (is_array($found) && !empty($found['ma_chu_de'])) {
                if ($subjectId === null || trim($subjectId) === '' || (string)$found['ma_mon'] === trim($subjectId)) {
                    return (string)$found['ma_chu_de'];
                }
            }
        }
        if ($subjectId !== null && trim($subjectId) !== '') {
            $chk = $this->pdo->prepare('SELECT ma_chu_de FROM chu_de WHERE ma_mon = :mon ORDER BY ma_chu_de ASC LIMIT 1');
            $chk->execute([':mon' => trim($subjectId)]);
            $found = $chk->fetchColumn();
            if (is_string($found) && $found !== '') {
                return $found;
            }
        }
        $any = $this->pdo->query('SELECT ma_chu_de FROM chu_de ORDER BY ma_chu_de ASC LIMIT 1')->fetchColumn();
        return is_string($any) && $any !== '' ? $any : null;
    }

    /**
     * @return array{ma_chu_de: string, ma_mon: string, ten_chu_de: string, trang_thai: string}|null
     */
    public function findTopicById(string $topicId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_chu_de, ma_mon, ten_chu_de, trang_thai FROM chu_de WHERE ma_chu_de = :id LIMIT 1'
        );
        $stmt->execute([':id' => $topicId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $row : null;
    }

    /**
     * @return array{ma_ngan_hang: string, ma_mon: ?string, ma_chu_de: ?string, muc_truy_cap: string, trang_thai: string}|null
     */
    public function findQuestionBankById(string $bankId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_ngan_hang, ma_mon, ma_chu_de, muc_truy_cap, trang_thai
             FROM ngan_hang_cau_hoi
             WHERE ma_ngan_hang = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $bankId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $row : null;
    }

    /**
     * Resolves an ACTIVE question bank matching subject (and optionally topic scope).
     * Never selects an archived bank or a bank belonging to a different subject.
     *
     * @return array{ma_ngan_hang: string, muc_truy_cap: string}|null
     */
    public function resolveDefaultQuestionBank(?string $subjectId, ?string $topicId = null): ?array
    {
        if ($subjectId === null || trim($subjectId) === '') {
            return null;
        }
        $stmt = $this->pdo->prepare(
            "SELECT ma_ngan_hang, muc_truy_cap
             FROM ngan_hang_cau_hoi
             WHERE trang_thai = 'active'
               AND ma_mon = :mon
               AND (ma_chu_de IS NULL OR ma_chu_de = :topic)
             ORDER BY
               CASE WHEN ma_chu_de IS NULL THEN 0 ELSE 1 END,
               CASE muc_truy_cap WHEN 'public' THEN 0 WHEN 'free' THEN 1 ELSE 2 END,
               ma_ngan_hang ASC
             LIMIT 1"
        );
        $stmt->execute([
            ':mon' => trim($subjectId),
            ':topic' => $topicId !== null ? trim($topicId) : '',
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!is_array($row) || empty($row['ma_ngan_hang'])) {
            return null;
        }
        return [
            'ma_ngan_hang' => (string)$row['ma_ngan_hang'],
            'muc_truy_cap' => (string)($row['muc_truy_cap'] ?? 'free'),
        ];
    }

    /**
     * @return array<int, array{thu_tu_doan: int, noi_dung_doan: string}>
     */
    public function listRagDocumentChunks(string $docId, int $limit = 8): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT d.thu_tu_doan, d.noi_dung_doan
             FROM tai_lieu_tri_thuc_doan d
             JOIN tai_lieu_tri_thuc t ON t.ma_tai_lieu = d.ma_tai_lieu AND t.rag_version = d.rag_version
             WHERE d.ma_tai_lieu = :id
               AND t.trang_thai = \'approved\'
               AND t.da_duyet = true
             ORDER BY d.thu_tu_doan ASC
             LIMIT :lim'
        );
        $stmt->bindValue(':id', $docId);
        $stmt->bindValue(':lim', max(1, $limit), PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Inserts an AI-generated question ALWAYS as unapproved draft (`sinh_boi_ai = true`, `da_duyet = false`, `trang_thai = 'draft'`).
     *
     * @param array<string, mixed> $q
     * @return array<string, mixed>
     */
    public function insertAiDraftQuestion(
        array $q,
        string $topicId,
        ?string $bankId,
        ?string $actorId,
        ?string $sourceDocId = null,
        string $tier = 'free'
    ): array {
        $id = 'CH_AI_' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));
        $format = in_array($q['dinh_dang_cau'] ?? '', ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'], true)
            ? (string)$q['dinh_dang_cau']
            : 'nhieu_lua_chon';
        $level = in_array($q['muc_do'] ?? '', ['biet', 'hieu', 'van_dung'], true)
            ? (string)$q['muc_do']
            : 'hieu';
        $safeTier = in_array($tier, ['public', 'free', 'vip'], true) ? $tier : 'free';
        $sourceDoc = $sourceDocId ?: (isset($q['ma_tai_lieu']) ? (string)$q['ma_tai_lieu'] : null);
        $sourceChunk = isset($q['nguon_chunk']) && trim((string)$q['nguon_chunk']) !== ''
            ? trim((string)$q['nguon_chunk'])
            : ($sourceDoc ? "{$sourceDoc}#0" : null);

        $stmt = $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep,
               muc_truy_cap, trang_thai, sinh_boi_ai, nguon_tai_lieu, nguon_chunk, created_by
             )
             VALUES (
               :id, :bank, :topic, :content, :fmt, :lvl,
               CAST(:data AS jsonb), CAST(:ans AS jsonb), :exp, false, :tol,
               :tier, 'draft', true, :srcDoc, :srcChunk, :actor
             )
             RETURNING ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                       du_lieu_cau_hoi, dap_an_dung, loi_giai, sai_so_cho_phep,
                       muc_truy_cap, da_duyet, trang_thai, phien_ban,
                       sinh_boi_ai, nguon_tai_lieu, nguon_chunk, created_at"
        );
        $stmt->execute([
            ':id' => $id,
            ':bank' => $bankId,
            ':topic' => $topicId,
            ':content' => trim((string)($q['noi_dung'] ?? '')),
            ':fmt' => $format,
            ':lvl' => $level,
            ':data' => json_encode($q['du_lieu_cau_hoi'] ?? new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
            ':ans' => json_encode($q['dap_an_dung'] ?? new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
            ':exp' => trim((string)($q['loi_giai'] ?? '')),
            ':tol' => isset($q['sai_so_cho_phep']) && is_numeric($q['sai_so_cho_phep']) ? (float)$q['sai_so_cho_phep'] : null,
            ':tier' => $safeTier,
            ':srcDoc' => $sourceDoc,
            ':srcChunk' => $sourceChunk,
            ':actor' => $actorId,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $row['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($row['du_lieu_cau_hoi'] ?? '{}', []);
        $row['dap_an_dung'] = DatabaseConnection::decodeJson($row['dap_an_dung'] ?? '{}', []);
        $row['da_duyet'] = (bool)($row['da_duyet'] ?? false);
        $row['sinh_boi_ai'] = (bool)($row['sinh_boi_ai'] ?? true);
        $row['ma_tai_lieu'] = $row['nguon_tai_lieu'] ?? $sourceDoc;
        return $row;
    }

    /**
     * Lists ONLY AI-generated draft questions (`sinh_boi_ai = true`), never touching manual teacher drafts.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listDraftQuestions(int $limit = 50): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT q.ma_cau_hoi, q.ma_ngan_hang, b.ten_ngan_hang, b.trang_thai AS bank_trang_thai,
                    b.muc_truy_cap AS bank_muc_truy_cap,
                    q.ma_chu_de, c.ten_chu_de, c.ma_mon, q.noi_dung,
                    q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
                    q.loi_giai, q.sai_so_cho_phep, q.muc_truy_cap, q.phien_ban,
                    q.da_duyet, q.trang_thai, q.sinh_boi_ai,
                    q.nguon_tai_lieu, tl.ten_tai_lieu, q.nguon_chunk, q.created_at
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             LEFT JOIN tai_lieu_tri_thuc tl ON tl.ma_tai_lieu = q.nguon_tai_lieu
             WHERE q.sinh_boi_ai = true
               AND q.da_duyet = false
               AND q.trang_thai = 'draft'
             ORDER BY q.created_at DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($r['du_lieu_cau_hoi'] ?? '{}', []);
            $r['dap_an_dung'] = DatabaseConnection::decodeJson($r['dap_an_dung'] ?? '{}', []);
            $r['da_duyet'] = (bool)($r['da_duyet'] ?? false);
            $r['sinh_boi_ai'] = (bool)($r['sinh_boi_ai'] ?? false);
            $r['ma_tai_lieu'] = $r['nguon_tai_lieu'] ?? null;
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAiDraftQuestionForUpdate(string $questionId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, q.noi_dung, q.dinh_dang_cau, q.muc_do,
                    q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai, q.sai_so_cho_phep, q.muc_truy_cap,
                    q.phien_ban, q.da_duyet, q.trang_thai, q.sinh_boi_ai, q.nguon_tai_lieu, q.nguon_chunk
             FROM cau_hoi q
             WHERE q.ma_cau_hoi = :id
               AND q.sinh_boi_ai = true
               AND q.da_duyet = false
               AND q.trang_thai = 'draft'
             FOR UPDATE"
        );
        $stmt->execute([':id' => $questionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $row : null;
    }

    /**
     * @param array<string, mixed> $fields
     * @return array<string, mixed>|null
     */
    public function updateAiDraftQuestion(string $questionId, array $fields): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cau_hoi
             SET ma_ngan_hang = :bank,
                 ma_chu_de = :topic,
                 noi_dung = :content,
                 dinh_dang_cau = :fmt,
                 muc_do = :lvl,
                 du_lieu_cau_hoi = CAST(:data AS jsonb),
                 dap_an_dung = CAST(:ans AS jsonb),
                 loi_giai = :exp,
                 sai_so_cho_phep = :tol,
                 muc_truy_cap = :tier,
                 phien_ban = phien_ban + 1,
                 updated_at = NOW()
             WHERE ma_cau_hoi = :id
               AND sinh_boi_ai = true
               AND da_duyet = false
               AND trang_thai = 'draft'
             RETURNING ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                       du_lieu_cau_hoi, dap_an_dung, loi_giai, sai_so_cho_phep,
                       muc_truy_cap, phien_ban, da_duyet, trang_thai,
                       sinh_boi_ai, nguon_tai_lieu, nguon_chunk, created_at"
        );
        $stmt->execute([
            ':id' => $questionId,
            ':bank' => $fields['ma_ngan_hang'],
            ':topic' => $fields['ma_chu_de'],
            ':content' => $fields['noi_dung'],
            ':fmt' => $fields['dinh_dang_cau'],
            ':lvl' => $fields['muc_do'],
            ':data' => json_encode($fields['du_lieu_cau_hoi'], JSON_UNESCAPED_UNICODE) ?: '{}',
            ':ans' => json_encode($fields['dap_an_dung'], JSON_UNESCAPED_UNICODE) ?: '{}',
            ':exp' => $fields['loi_giai'],
            ':tol' => $fields['sai_so_cho_phep'],
            ':tier' => $fields['muc_truy_cap'],
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!is_array($row)) {
            return null;
        }
        $row['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($row['du_lieu_cau_hoi'] ?? '{}', []);
        $row['dap_an_dung'] = DatabaseConnection::decodeJson($row['dap_an_dung'] ?? '{}', []);
        $row['da_duyet'] = (bool)($row['da_duyet'] ?? false);
        $row['sinh_boi_ai'] = (bool)($row['sinh_boi_ai'] ?? true);
        $row['ma_tai_lieu'] = $row['nguon_tai_lieu'] ?? null;
        return $row;
    }

    public function publishAiDraftQuestion(string $questionId): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cau_hoi q
             SET da_duyet = true,
                 trang_thai = 'published',
                 phien_ban = q.phien_ban + 1,
                 updated_at = NOW()
             WHERE q.ma_cau_hoi = :id
               AND q.sinh_boi_ai = true
               AND q.da_duyet = false
               AND q.trang_thai = 'draft'
             RETURNING q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, q.dinh_dang_cau, q.muc_do,
                       q.muc_truy_cap, q.phien_ban, q.da_duyet, q.trang_thai, q.sinh_boi_ai"
        );
        $stmt->execute([':id' => $questionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['da_duyet'] = (bool)$row['da_duyet'];
        $row['sinh_boi_ai'] = (bool)$row['sinh_boi_ai'];
        return $row;
    }

    public function isQuestionReferenced(string $questionId): bool
    {
        foreach (['cau_hoi_trong_de', 'cau_tra_loi', 'bai_luyen_tap_cau_hoi'] as $table) {
            $stmt = $this->pdo->prepare("SELECT 1 FROM {$table} WHERE ma_cau_hoi = :id LIMIT 1");
            $stmt->execute([':id' => $questionId]);
            if ($stmt->fetchColumn() !== false) {
                return true;
            }
        }
        return false;
    }

    public function deleteDraftQuestion(string $questionId): bool
    {
        $stmt = $this->pdo->prepare(
            "DELETE FROM cau_hoi
             WHERE ma_cau_hoi = :id
               AND sinh_boi_ai = true
               AND da_duyet = false
               AND trang_thai = 'draft'"
        );
        $stmt->execute([':id' => $questionId]);
        return $stmt->rowCount() > 0;
    }

    public function getSystemSettingValue(string $key): mixed
    {
        try {
            $stmt = $this->pdo->prepare('SELECT value FROM system_settings WHERE key = :k LIMIT 1');
            $stmt->execute([':k' => $key]);
            $raw = $stmt->fetchColumn();
            if ($raw === false || $raw === null) {
                return null;
            }
            return DatabaseConnection::decodeJson((string)$raw, null);
        } catch (\Throwable) {
            return null;
        }
    }

    public function upsertSystemSettingValue(string $key, mixed $value, ?string $actorId = null): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO system_settings (key, value, updated_by, updated_at)
             VALUES (:k, CAST(:v AS jsonb), :actor, NOW())
             ON CONFLICT (key) DO UPDATE SET
               value = EXCLUDED.value,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()'
        );
        $stmt->execute([
            ':k' => $key,
            ':v' => json_encode($value, JSON_UNESCAPED_UNICODE) ?: 'null',
            ':actor' => $actorId,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getQuestionDetailForExplain(string $questionId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT q.ma_cau_hoi, q.noi_dung, q.dinh_dang_cau, q.muc_do,
                    q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai,
                    q.trang_thai, q.da_duyet, q.muc_truy_cap,
                    b.muc_truy_cap AS bank_muc_truy_cap,
                    b.trang_thai AS bank_trang_thai,
                    c.ma_chu_de, c.ten_chu_de, c.ma_mon, m.ten_mon,
                    c.trang_thai AS topic_status,
                    m.trang_thai AS subject_status,
                    k.trang_thai AS course_status
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE q.ma_cau_hoi = :qid
             LIMIT 1'
        );
        $stmt->execute([':qid' => $questionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($row['du_lieu_cau_hoi'] ?? '{}', []);
        $row['dap_an_dung'] = DatabaseConnection::decodeJson($row['dap_an_dung'] ?? '{}', []);
        return $row;
    }

    /**
     * Kiểm tra xem câu hỏi có đang thuộc đề thi mà tài khoản đã nộp nhưng chính sách đề đang ẩn đáp án hay không
     * (`hien_dap_an = 'khong_hien'` hoặc `'sau_khi_dong'` khi chưa qua `dong_luc`).
     */
    public function hasHiddenSolutionExamForQuestion(string $accountId, string $questionId): bool
    {
        $stmt = $this->pdo->prepare(
            "SELECT 1
             FROM bai_lam bl
             JOIN de_thi d ON d.ma_de = bl.ma_de
             WHERE bl.ma_tai_khoan = CAST(:acc_id AS uuid)
               AND bl.che_do = 'thi_thu'
               AND bl.trang_thai IN ('dang_lam', 'da_nop', 'da_cham', 'cho_cham')
               AND (
                 d.hien_dap_an = 'khong_hien'
                 OR (d.hien_dap_an = 'sau_khi_dong' AND d.dong_luc IS NOT NULL AND d.dong_luc > NOW())
               )
               AND (
                 EXISTS (
                   SELECT 1 FROM cau_tra_loi ct
                   WHERE ct.ma_bai_lam = bl.ma_bai_lam AND ct.ma_cau_hoi = :qid1
                 )
                 OR EXISTS (
                   SELECT 1 FROM cau_hoi_trong_de ctd
                   WHERE ctd.ma_de = bl.ma_de AND ctd.ma_cau_hoi = :qid2
                 )
               )
             LIMIT 1"
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':qid1' => $questionId,
            ':qid2' => $questionId,
        ]);
        return (bool) $stmt->fetchColumn();
    }

    /**
     * Counts available approved, published, active-bank questions per format & level for a given subject + tier.
     *
     * @param string[] $allowedTiers
     * @return array<string, mixed>
     */
    public function countAvailableQuestionsForQuickMatrix(string $subjectId, array $allowedTiers): array
    {
        $tierPlaceholders = [];
        $params = [':subj' => $subjectId];
        foreach (array_values($allowedTiers) as $idx => $t) {
            $ph = ":t{$idx}";
            $tierPlaceholders[] = $ph;
            $params[$ph] = $t;
        }
        $tierSql = implode(', ', $tierPlaceholders);

        $stmt = $this->pdo->prepare(
            "SELECT q.dinh_dang_cau, q.muc_do, COUNT(*)::int AS cnt
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE q.da_duyet = true
               AND q.trang_thai = 'published'
               AND c.trang_thai = 'published'
               AND c.ma_mon = :subj
               AND q.muc_truy_cap IN ({$tierSql})
               AND (q.ma_ngan_hang IS NULL OR (b.trang_thai = 'active' AND b.muc_truy_cap IN ({$tierSql})))
             GROUP BY q.dinh_dang_cau, q.muc_do"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $byFormat = [
            'nhieu_lua_chon' => ['total' => 0, 'biet' => 0, 'hieu' => 0, 'van_dung' => 0],
            'dung_sai' => ['total' => 0, 'biet' => 0, 'hieu' => 0, 'van_dung' => 0],
            'tra_loi_ngan' => ['total' => 0, 'biet' => 0, 'hieu' => 0, 'van_dung' => 0],
        ];
        $grandTotal = 0;
        foreach ($rows as $row) {
            $fmt = (string)$row['dinh_dang_cau'];
            $lvl = (string)$row['muc_do'];
            $cnt = (int)$row['cnt'];
            if (isset($byFormat[$fmt])) {
                $byFormat[$fmt]['total'] += $cnt;
                if (isset($byFormat[$fmt][$lvl])) {
                    $byFormat[$fmt][$lvl] += $cnt;
                }
                $grandTotal += $cnt;
            }
        }

        return [
            'byFormat' => $byFormat,
            'phan_I' => $byFormat['nhieu_lua_chon']['total'],
            'phan_II' => $byFormat['dung_sai']['total'],
            'phan_III' => $byFormat['tra_loi_ngan']['total'],
            'total' => $grandTotal,
        ];
    }

    /**
     * @param string[] $allowedTiers
     * @param string[] $excludeIds
     * @return array<int, array<string, mixed>>
     */
    public function selectApprovedQuestionsForMatrix(
        string $subjectId,
        string $format,
        ?string $level,
        int $limit,
        array $excludeIds = [],
        array $allowedTiers = ['public', 'free']
    ): array {
        $params = [':subj' => $subjectId, ':fmt' => $format];
        $tierPlaceholders = [];
        foreach (array_values($allowedTiers) as $idx => $t) {
            $ph = ":tier{$idx}";
            $tierPlaceholders[] = $ph;
            $params[$ph] = $t;
        }
        $tierSql = implode(', ', $tierPlaceholders);

        $clauses = [
            'q.da_duyet = true',
            "q.trang_thai = 'published'",
            "c.trang_thai = 'published'",
            "(q.ma_ngan_hang IS NULL OR (b.trang_thai = 'active' AND b.muc_truy_cap IN ({$tierSql})))",
            "q.muc_truy_cap IN ({$tierSql})",
            'c.ma_mon = :subj',
            'q.dinh_dang_cau = :fmt',
        ];
        if ($level !== null && $level !== '') {
            $clauses[] = 'q.muc_do = :lvl';
            $params[':lvl'] = $level;
        }
        if (count($excludeIds) > 0) {
            $placeholders = [];
            foreach ($excludeIds as $i => $eid) {
                $k = ":ex{$i}";
                $placeholders[] = $k;
                $params[$k] = $eid;
            }
            $clauses[] = 'q.ma_cau_hoi NOT IN (' . implode(', ', $placeholders) . ')';
        }
        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT q.ma_cau_hoi, q.ma_chu_de, q.dinh_dang_cau, q.muc_do, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE {$whereSql}
             ORDER BY RANDOM()
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', max(1, $limit), PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @param array<int, array<string, mixed>> $pickedQuestions
     * @return array<string, mixed>
     */
    public function insertMatrixDraftExam(
        string $subjectId,
        string $title,
        string $examType,
        int $durationMinutes,
        array $pickedQuestions,
        ?string $actorId,
        string $tier = 'free',
        int $totalScaleCents = 1000
    ): array {
        $examId = 'DE_QD764_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $safeTier = in_array($tier, ['public', 'free', 'vip'], true) ? $tier : 'free';
        $scaleStr = sprintf('%d.%02d', intdiv($totalScaleCents, 100), $totalScaleCents % 100);
        $passCents = min(500, $totalScaleCents);
        $passStr = sprintf('%d.%02d', intdiv($passCents, 100), $passCents % 100);

        $scoringRules = [
            'phan_I' => 0.25,
            'phan_II' => ['1' => 0.1, '2' => 0.25, '3' => 0.5, '4' => 1.0],
            'phan_III' => $subjectId === 'TOAN' ? 0.5 : 0.25,
        ];

        $insExam = $this->pdo->prepare(
            "INSERT INTO de_thi (
               ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut,
               thang_diem, nguong_dat, trang_thai, muc_truy_cap, quy_tac_cham_diem, created_by
             )
             VALUES (
               :id, :subj, :title, :title, :type, :mins,
               :scale, :pass, 'draft', :tier, CAST(:rules AS jsonb), :actor
             )
             RETURNING ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, thang_diem, nguong_dat, trang_thai, muc_truy_cap, phien_ban, created_at"
        );
        $insExam->execute([
            ':id' => $examId,
            ':subj' => $subjectId,
            ':title' => $title,
            ':type' => $examType,
            ':mins' => $durationMinutes,
            ':scale' => $scaleStr,
            ':pass' => $passStr,
            ':tier' => $safeTier,
            ':rules' => json_encode($scoringRules, JSON_UNESCAPED_UNICODE) ?: '{}',
            ':actor' => $actorId,
        ]);
        $exam = $insExam->fetch(PDO::FETCH_ASSOC) ?: [];

        $insItem = $this->pdo->prepare(
            'INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
             VALUES (:de, :qid, :part, :ord, :max_pts, :ver)'
        );

        foreach ($pickedQuestions as $idx => $q) {
            $fmt = (string)($q['dinh_dang_cau'] ?? 'nhieu_lua_chon');
            $part = match ($fmt) {
                'dung_sai' => 'phan_II',
                'tra_loi_ngan' => 'phan_III',
                default => 'phan_I',
            };
            $maxPts = match ($part) {
                'phan_II' => 1.00,
                'phan_III' => $subjectId === 'TOAN' ? 0.50 : 0.25,
                default => 0.25,
            };
            $insItem->execute([
                ':de' => $examId,
                ':qid' => $q['ma_cau_hoi'],
                ':part' => $part,
                ':ord' => $idx + 1,
                ':max_pts' => $maxPts,
                ':ver' => (int)($q['phien_ban'] ?? 1),
            ]);
        }

        $exam['questionCount'] = count($pickedQuestions);
        return $exam;
    }

    // -------------------------------------------------------------------------
    // Phase 3.2 — RAG Observability, Token Accounting & Feedback Loop
    // -------------------------------------------------------------------------

    /**
     * Ghi 1 dòng telemetry vào `rag_query_logs` (idempotent theo `ma_tin_nhan_ai`).
     *
     * @param array<string, mixed> $entry
     */
    public function insertRagQueryLog(array $entry): void
    {
        $tier = strtolower(trim((string)($entry['access_tier'] ?? 'free')));
        if (!in_array($tier, ['public', 'free', 'vip'], true)) {
            $tier = 'free';
        }
        $sourceTier = trim((string)($entry['source_tier'] ?? 'internal_rag'));
        if (!in_array($sourceTier, ['internal_rag', 'official_edu', 'external_general'], true)) {
            $sourceTier = 'internal_rag';
        }

        $topScores = is_array($entry['top_scores'] ?? null)
            ? array_values(array_map(static fn($v): float => round((float)$v, 4), array_filter($entry['top_scores'], static fn($v): bool => is_numeric($v))))
            : [];
        $docIds = is_array($entry['retrieved_doc_ids'] ?? null)
            ? array_values(array_unique(array_filter(array_map(static fn($v): string => trim((string)$v), $entry['retrieved_doc_ids']), static fn(string $s): bool => $s !== '')))
            : [];
        $breakdown = is_array($entry['latency_breakdown'] ?? null) ? $entry['latency_breakdown'] : [];

        $stmt = $this->pdo->prepare(
            'INSERT INTO rag_query_logs (
                ma_phien, ma_tin_nhan_user, ma_tin_nhan_ai, ma_tai_khoan,
                query, rewritten_query, ma_mon, ma_chu_de, access_tier,
                is_exam_mode, top_scores, retrieved_doc_ids, source_tier,
                grounded, is_idk, cache_hit, mode, model_used,
                prompt_tokens, completion_tokens, total_tokens,
                latency_ms, latency_breakdown
             )
             VALUES (
                :sid, :user_mid, :ai_mid, CAST(:acc AS uuid),
                :query, :rewritten, :subj, :topic, :tier,
                :exam_mode, CAST(:top_scores AS jsonb), CAST(:doc_ids AS jsonb), :source_tier,
                :grounded, :is_idk, :cache_hit, :mode, :model_used,
                :prompt_tokens, :completion_tokens, :total_tokens,
                :latency_ms, CAST(:breakdown AS jsonb)
             )
             ON CONFLICT (ma_tin_nhan_ai) WHERE ma_tin_nhan_ai IS NOT NULL DO NOTHING'
        );

        $bindNullableInt = static function (\PDOStatement $st, string $param, mixed $val): void {
            if ($val !== null && is_numeric($val) && (int)$val >= 0) {
                $st->bindValue($param, (int)$val, PDO::PARAM_INT);
            } else {
                $st->bindValue($param, null, PDO::PARAM_NULL);
            }
        };

        $stmt->bindValue(':sid', $entry['ma_phien'] ?? null);
        $bindNullableInt($stmt, ':user_mid', $entry['ma_tin_nhan_user'] ?? null);
        $bindNullableInt($stmt, ':ai_mid', $entry['ma_tin_nhan_ai'] ?? null);
        $stmt->bindValue(':acc', $entry['ma_tai_khoan'] ?? null);
        $stmt->bindValue(':query', mb_substr((string)($entry['query'] ?? ''), 0, 2000, 'UTF-8'));
        $rewritten = isset($entry['rewritten_query']) && is_string($entry['rewritten_query']) && trim($entry['rewritten_query']) !== ''
            ? mb_substr(trim($entry['rewritten_query']), 0, 2000, 'UTF-8')
            : null;
        $stmt->bindValue(':rewritten', $rewritten);
        $stmt->bindValue(':subj', isset($entry['ma_mon']) && trim((string)$entry['ma_mon']) !== '' ? trim((string)$entry['ma_mon']) : null);
        $stmt->bindValue(':topic', isset($entry['ma_chu_de']) && trim((string)$entry['ma_chu_de']) !== '' ? trim((string)$entry['ma_chu_de']) : null);
        $stmt->bindValue(':tier', $tier);
        $stmt->bindValue(':exam_mode', !empty($entry['is_exam_mode']), PDO::PARAM_BOOL);
        $stmt->bindValue(':top_scores', json_encode($topScores, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]');
        $stmt->bindValue(':doc_ids', json_encode($docIds, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]');
        $stmt->bindValue(':source_tier', $sourceTier);
        $stmt->bindValue(':grounded', !empty($entry['grounded']), PDO::PARAM_BOOL);
        $stmt->bindValue(':is_idk', !empty($entry['is_idk']), PDO::PARAM_BOOL);
        $stmt->bindValue(':cache_hit', !empty($entry['cache_hit']), PDO::PARAM_BOOL);
        $stmt->bindValue(':mode', mb_substr((string)($entry['mode'] ?? 'live_python_rag'), 0, 64, 'UTF-8'));
        $modelUsed = isset($entry['model_used']) && is_string($entry['model_used']) && trim($entry['model_used']) !== ''
            ? mb_substr(trim($entry['model_used']), 0, 120, 'UTF-8')
            : null;
        $stmt->bindValue(':model_used', $modelUsed);
        $bindNullableInt($stmt, ':prompt_tokens', $entry['prompt_tokens'] ?? null);
        $bindNullableInt($stmt, ':completion_tokens', $entry['completion_tokens'] ?? null);
        $bindNullableInt($stmt, ':total_tokens', $entry['total_tokens'] ?? null);
        $bindNullableInt($stmt, ':latency_ms', $entry['latency_ms'] ?? null);
        $stmt->bindValue(':breakdown', json_encode($breakdown, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}');
        $stmt->execute();
    }

    /**
     * Tổng hợp KPI Observability (tokens, chi phí ước tính, tỷ lệ grounded / Tier 2-3 / IDK, latency breakdown, feedback).
     *
     * @return array<string, mixed>
     */
    public function getObservabilitySummary(
        int $days = 7,
        ?string $subjectId = null,
        float $priceInputPer1M = 0.10,
        float $priceOutputPer1M = 0.40
    ): array {
        $safeDays = max(1, min(365, $days));
        $params = [':days' => (string)$safeDays];
        $subjClause = '';
        if ($subjectId !== null && trim($subjectId) !== '') {
            $params[':subj'] = trim($subjectId);
            $subjClause = 'AND ma_mon = :subj';
        }

        $aggSql = "SELECT
                COUNT(*)::int AS total_queries,
                COUNT(*) FILTER (WHERE grounded = true)::int AS grounded_count,
                COUNT(*) FILTER (WHERE source_tier = 'internal_rag')::int AS tier1_count,
                COUNT(*) FILTER (WHERE source_tier = 'official_edu')::int AS tier2_count,
                COUNT(*) FILTER (WHERE source_tier = 'external_general')::int AS tier3_count,
                COUNT(*) FILTER (WHERE source_tier IN ('official_edu', 'external_general'))::int AS external_fallback_count,
                COUNT(*) FILTER (WHERE is_idk = true)::int AS idk_count,
                COUNT(*) FILTER (WHERE cache_hit = true)::int AS cache_hit_count,
                COUNT(*) FILTER (WHERE is_exam_mode = true)::int AS exam_mode_count,
                COUNT(*) FILTER (WHERE total_tokens IS NOT NULL)::int AS token_tracked_queries,
                COALESCE(SUM(prompt_tokens), 0)::bigint AS total_prompt_tokens,
                COALESCE(SUM(completion_tokens), 0)::bigint AS total_completion_tokens,
                COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
                ROUND(COALESCE(AVG(latency_ms), 0)::numeric, 1) AS avg_latency_ms,
                ROUND(COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE latency_ms IS NOT NULL), 0)::numeric, 1) AS p95_latency_ms,
                ROUND(COALESCE(AVG(CASE WHEN (latency_breakdown->>'rewrite_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (latency_breakdown->>'rewrite_ms')::numeric END), 0), 1) AS avg_rewrite_ms,
                ROUND(COALESCE(AVG(CASE WHEN (latency_breakdown->>'extract_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (latency_breakdown->>'extract_ms')::numeric END), 0), 1) AS avg_extract_ms,
                ROUND(COALESCE(AVG(CASE WHEN (latency_breakdown->>'retrieve_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (latency_breakdown->>'retrieve_ms')::numeric END), 0), 1) AS avg_retrieve_ms,
                ROUND(COALESCE(AVG(CASE WHEN (latency_breakdown->>'rerank_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (latency_breakdown->>'rerank_ms')::numeric END), 0), 1) AS avg_rerank_ms,
                ROUND(COALESCE(AVG(CASE WHEN (latency_breakdown->>'llm_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (latency_breakdown->>'llm_ms')::numeric END), 0), 1) AS avg_llm_ms
            FROM rag_query_logs
            WHERE created_at >= NOW() - (:days || ' days')::interval
              {$subjClause}";
        $aggStmt = $this->pdo->prepare($aggSql);
        $aggStmt->execute($params);
        $agg = $aggStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $totalQueries = (int)($agg['total_queries'] ?? 0);
        $groundedCount = (int)($agg['grounded_count'] ?? 0);
        $tier1Count = (int)($agg['tier1_count'] ?? 0);
        $tier2Count = (int)($agg['tier2_count'] ?? 0);
        $tier3Count = (int)($agg['tier3_count'] ?? 0);
        $externalCount = (int)($agg['external_fallback_count'] ?? 0);
        $idkCount = (int)($agg['idk_count'] ?? 0);
        $cacheHitCount = (int)($agg['cache_hit_count'] ?? 0);
        $examModeCount = (int)($agg['exam_mode_count'] ?? 0);
        $promptTokens = (int)($agg['total_prompt_tokens'] ?? 0);
        $completionTokens = (int)($agg['total_completion_tokens'] ?? 0);
        $totalTokens = (int)($agg['total_tokens'] ?? 0);

        $rate = static fn(int $num): float => $totalQueries > 0 ? round($num / $totalQueries, 4) : 0.0;
        $estimatedCostUsd = round(
            ($promptTokens / 1_000_000.0) * $priceInputPer1M + ($completionTokens / 1_000_000.0) * $priceOutputPer1M,
            6
        );

        // Feedback summary trong cùng khoảng thời gian (kèm tổng issue đang mở toàn hệ thống để QTND không bỏ sót)
        $fbJoin = '';
        $fbParams = [':days' => (string)$safeDays];
        $fbSubjWhere = '';
        if ($subjectId !== null && trim($subjectId) !== '') {
            $fbJoin = 'LEFT JOIN rag_query_logs l ON l.ma_tin_nhan_ai = m.ma_tin_nhan';
            $fbParams[':subj'] = trim($subjectId);
            $fbSubjWhere = 'AND l.ma_mon = :subj';
        }
        $fbStmt = $this->pdo->prepare(
            "SELECT
                COUNT(*) FILTER (WHERE m.tao_luc >= NOW() - (:days || ' days')::interval AND m.huu_ich = true)::int AS helpful_count,
                COUNT(*) FILTER (WHERE m.tao_luc >= NOW() - (:days || ' days')::interval AND m.huu_ich = false)::int AS not_helpful_count,
                COUNT(*) FILTER (WHERE m.tao_luc >= NOW() - (:days || ' days')::interval AND m.bao_cao_sai IS NOT NULL)::int AS reported_count,
                COUNT(*) FILTER (WHERE (m.huu_ich = false OR m.bao_cao_sai IS NOT NULL))::int AS total_issues,
                COUNT(*) FILTER (WHERE (m.huu_ich = false OR m.bao_cao_sai IS NOT NULL) AND COALESCE(m.xu_ly_trang_thai, 'open') = 'open')::int AS open_issues,
                COUNT(*) FILTER (WHERE (m.huu_ich = false OR m.bao_cao_sai IS NOT NULL) AND m.xu_ly_trang_thai = 'resolved')::int AS resolved_issues
             FROM tin_nhan_ai m
             {$fbJoin}
             WHERE m.ben_gui = 'ai'
               {$fbSubjWhere}"
        );
        $fbStmt->execute($fbParams);
        $fb = $fbStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        // Breakdown theo môn
        $bySubjStmt = $this->pdo->prepare(
            "SELECT
                COALESCE(ma_mon, 'CHUNG') AS subject_id,
                COUNT(*)::int AS queries,
                COUNT(*) FILTER (WHERE grounded = true)::int AS grounded_count,
                COUNT(*) FILTER (WHERE is_idk = true)::int AS idk_count,
                COUNT(*) FILTER (WHERE source_tier IN ('official_edu', 'external_general'))::int AS external_count,
                COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
                ROUND(COALESCE(AVG(latency_ms), 0)::numeric, 1) AS avg_latency_ms
             FROM rag_query_logs
             WHERE created_at >= NOW() - (:days || ' days')::interval
               {$subjClause}
             GROUP BY COALESCE(ma_mon, 'CHUNG')
             ORDER BY queries DESC, subject_id ASC"
        );
        $bySubjStmt->execute($params);
        $bySubject = [];
        foreach ($bySubjStmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $q = (int)$row['queries'];
            $g = (int)$row['grounded_count'];
            $bySubject[] = [
                'subjectId' => (string)$row['subject_id'],
                'queries' => $q,
                'groundedCount' => $g,
                'groundedRate' => $q > 0 ? round($g / $q, 4) : 0.0,
                'idkCount' => (int)$row['idk_count'],
                'externalCount' => (int)$row['external_count'],
                'totalTokens' => (int)$row['total_tokens'],
                'avgLatencyMs' => (float)$row['avg_latency_ms'],
            ];
        }

        // Xu hướng theo ngày
        $trendStmt = $this->pdo->prepare(
            "SELECT
                TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day_key,
                COUNT(*)::int AS queries,
                COUNT(*) FILTER (WHERE grounded = true)::int AS grounded_count,
                COUNT(*) FILTER (WHERE source_tier IN ('official_edu', 'external_general'))::int AS external_count,
                COUNT(*) FILTER (WHERE is_idk = true)::int AS idk_count,
                COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
                ROUND(COALESCE(AVG(latency_ms), 0)::numeric, 1) AS avg_latency_ms
             FROM rag_query_logs
             WHERE created_at >= NOW() - (:days || ' days')::interval
               {$subjClause}
             GROUP BY day_key
             ORDER BY day_key ASC"
        );
        $trendStmt->execute($params);
        $dailyTrend = [];
        foreach ($trendStmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $dailyTrend[] = [
                'date' => (string)$row['day_key'],
                'queries' => (int)$row['queries'],
                'groundedCount' => (int)$row['grounded_count'],
                'externalCount' => (int)$row['external_count'],
                'idkCount' => (int)$row['idk_count'],
                'totalTokens' => (int)$row['total_tokens'],
                'avgLatencyMs' => (float)$row['avg_latency_ms'],
            ];
        }

        return [
            'periodDays' => $safeDays,
            'subjectId' => $subjectId !== null && trim($subjectId) !== '' ? trim($subjectId) : null,
            'totals' => [
                'queries' => $totalQueries,
                'groundedCount' => $groundedCount,
                'groundedRate' => $rate($groundedCount),
                'tier1Count' => $tier1Count,
                'tier2Count' => $tier2Count,
                'tier3Count' => $tier3Count,
                'externalFallbackCount' => $externalCount,
                'externalFallbackRate' => $rate($externalCount),
                'idkCount' => $idkCount,
                'idkRate' => $rate($idkCount),
                'fallbackOrIdkRate' => $rate($externalCount + $idkCount),
                'cacheHitCount' => $cacheHitCount,
                'cacheHitRate' => $rate($cacheHitCount),
                'examModeCount' => $examModeCount,
            ],
            'tokens' => [
                'promptTokens' => $promptTokens,
                'completionTokens' => $completionTokens,
                'totalTokens' => $totalTokens,
                'trackedQueries' => (int)($agg['token_tracked_queries'] ?? 0),
                'avgTokensPerTrackedQuery' => (int)($agg['token_tracked_queries'] ?? 0) > 0
                    ? (int)round($totalTokens / (int)$agg['token_tracked_queries'])
                    : 0,
                'estimatedCostUsd' => $estimatedCostUsd,
                'pricingPer1MUsd' => [
                    'input' => $priceInputPer1M,
                    'output' => $priceOutputPer1M,
                ],
            ],
            'latency' => [
                'avgMs' => (float)($agg['avg_latency_ms'] ?? 0),
                'p95Ms' => (float)($agg['p95_latency_ms'] ?? 0),
                'breakdownAvgMs' => [
                    'rewrite_ms' => (float)($agg['avg_rewrite_ms'] ?? 0),
                    'extract_ms' => (float)($agg['avg_extract_ms'] ?? 0),
                    'retrieve_ms' => (float)($agg['avg_retrieve_ms'] ?? 0),
                    'rerank_ms' => (float)($agg['avg_rerank_ms'] ?? 0),
                    'llm_ms' => (float)($agg['avg_llm_ms'] ?? 0),
                ],
            ],
            'feedback' => [
                'helpfulCount' => (int)($fb['helpful_count'] ?? 0),
                'notHelpfulCount' => (int)($fb['not_helpful_count'] ?? 0),
                'reportedCount' => (int)($fb['reported_count'] ?? 0),
                'totalIssues' => (int)($fb['total_issues'] ?? 0),
                'openIssues' => (int)($fb['open_issues'] ?? 0),
                'resolvedIssues' => (int)($fb['resolved_issues'] ?? 0),
            ],
            'bySubject' => $bySubject,
            'dailyTrend' => $dailyTrend,
        ];
    }

    /**
     * Danh sách nhật ký truy vấn RAG (`rag_query_logs`) có phân trang & bộ lọc.
     *
     * @param array<string, mixed> $filters
     * @return array{items: array<int, array<string, mixed>>, pagination: array<string, int>}
     */
    public function listRagQueryLogs(array $filters, int $page = 1, int $limit = 20): array
    {
        $safePage = max(1, $page);
        $safeLimit = max(1, min(100, $limit));
        $offset = ($safePage - 1) * $safeLimit;

        $where = ['1=1'];
        $params = [];

        $days = isset($filters['days']) && is_numeric($filters['days']) ? max(1, min(365, (int)$filters['days'])) : 30;
        $where[] = "l.created_at >= NOW() - (:days || ' days')::interval";
        $params[':days'] = (string)$days;

        if (!empty($filters['subjectId']) && is_string($filters['subjectId'])) {
            $where[] = 'l.ma_mon = :subj';
            $params[':subj'] = trim($filters['subjectId']);
        }
        if (!empty($filters['sourceTier']) && in_array($filters['sourceTier'], ['internal_rag', 'official_edu', 'external_general'], true)) {
            $where[] = 'l.source_tier = :tier';
            $params[':tier'] = $filters['sourceTier'];
        }
        if (isset($filters['grounded']) && $filters['grounded'] !== '' && $filters['grounded'] !== null) {
            $where[] = 'l.grounded = ' . (filter_var($filters['grounded'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false');
        }
        if (isset($filters['isIdk']) && $filters['isIdk'] !== '' && $filters['isIdk'] !== null) {
            $where[] = 'l.is_idk = ' . (filter_var($filters['isIdk'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false');
        }
        if (isset($filters['isExamMode']) && $filters['isExamMode'] !== '' && $filters['isExamMode'] !== null) {
            $where[] = 'l.is_exam_mode = ' . (filter_var($filters['isExamMode'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false');
        }
        if (isset($filters['cacheHit']) && $filters['cacheHit'] !== '' && $filters['cacheHit'] !== null) {
            $where[] = 'l.cache_hit = ' . (filter_var($filters['cacheHit'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false');
        }
        if (!empty($filters['search']) && is_string($filters['search'])) {
            $where[] = '(l.query ILIKE :q OR COALESCE(l.rewritten_query, \'\') ILIKE :q)';
            $params[':q'] = '%' . trim($filters['search']) . '%';
        }

        $whereSql = implode(' AND ', $where);

        $cntStmt = $this->pdo->prepare("SELECT COUNT(*)::int FROM rag_query_logs l WHERE {$whereSql}");
        $cntStmt->execute($params);
        $total = (int)$cntStmt->fetchColumn();

        $sql = "SELECT
                    l.id, l.ma_phien, l.ma_tin_nhan_user, l.ma_tin_nhan_ai, l.ma_tai_khoan,
                    l.query, l.rewritten_query, l.ma_mon, l.ma_chu_de, l.access_tier,
                    l.is_exam_mode, l.top_scores, l.retrieved_doc_ids, l.source_tier,
                    l.grounded, l.is_idk, l.cache_hit, l.mode, l.model_used,
                    l.prompt_tokens, l.completion_tokens, l.total_tokens,
                    l.latency_ms, l.latency_breakdown, l.created_at,
                    a.full_name AS student_name, a.email AS student_email,
                    m.huu_ich, m.bao_cao_sai, m.xu_ly_trang_thai
                FROM rag_query_logs l
                LEFT JOIN accounts a ON a.id = l.ma_tai_khoan
                LEFT JOIN tin_nhan_ai m ON m.ma_tin_nhan = l.ma_tin_nhan_ai
                WHERE {$whereSql}
                ORDER BY l.created_at DESC, l.id DESC
                LIMIT :lim OFFSET :off";
        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $safeLimit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $items[] = [
                'id' => (int)$r['id'],
                'sessionId' => $r['ma_phien'],
                'userMessageId' => $r['ma_tin_nhan_user'] !== null ? (int)$r['ma_tin_nhan_user'] : null,
                'aiMessageId' => $r['ma_tin_nhan_ai'] !== null ? (int)$r['ma_tin_nhan_ai'] : null,
                'studentName' => $r['student_name'] ?? null,
                'studentEmail' => $r['student_email'] ?? null,
                'query' => (string)$r['query'],
                'rewrittenQuery' => $r['rewritten_query'],
                'subjectId' => $r['ma_mon'],
                'topicId' => $r['ma_chu_de'],
                'accessTier' => (string)$r['access_tier'],
                'isExamMode' => (bool)$r['is_exam_mode'],
                'topScores' => DatabaseConnection::decodeJson($r['top_scores'] ?? '[]', []),
                'retrievedDocIds' => DatabaseConnection::decodeJson($r['retrieved_doc_ids'] ?? '[]', []),
                'sourceTier' => (string)$r['source_tier'],
                'grounded' => (bool)$r['grounded'],
                'isIdk' => (bool)$r['is_idk'],
                'cacheHit' => (bool)$r['cache_hit'],
                'mode' => (string)$r['mode'],
                'modelUsed' => $r['model_used'],
                'promptTokens' => $r['prompt_tokens'] !== null ? (int)$r['prompt_tokens'] : null,
                'completionTokens' => $r['completion_tokens'] !== null ? (int)$r['completion_tokens'] : null,
                'totalTokens' => $r['total_tokens'] !== null ? (int)$r['total_tokens'] : null,
                'latencyMs' => $r['latency_ms'] !== null ? (int)$r['latency_ms'] : null,
                'latencyBreakdown' => DatabaseConnection::decodeJson($r['latency_breakdown'] ?? '{}', []),
                'helpful' => $r['huu_ich'] !== null ? (bool)$r['huu_ich'] : null,
                'reportReason' => $r['bao_cao_sai'] ?? null,
                'triageStatus' => $r['xu_ly_trang_thai'] ?? null,
                'createdAt' => DatabaseConnection::toIso8601((string)$r['created_at']) ?? (string)$r['created_at'],
            ];
        }

        return [
            'items' => $items,
            'pagination' => [
                'page' => $safePage,
                'limit' => $safeLimit,
                'total' => $total,
                'totalPages' => max(1, (int)ceil($total / $safeLimit)),
            ],
        ];
    }

    /**
     * Xây điều kiện lọc chung cho danh sách feedback AI bị báo sai / chưa hữu ích.
     *
     * @param array<string, mixed> $filters
     * @return array{whereSql: string, params: array<string, mixed>}
     */
    private static function buildAiFeedbackFilterSql(array $filters, bool $includeStatus = true): array
    {
        $where = ["m.ben_gui = 'ai'", '(m.huu_ich = false OR m.bao_cao_sai IS NOT NULL)'];
        $params = [];

        if (!empty($filters['messageId']) && is_numeric($filters['messageId'])) {
            $where[] = 'm.ma_tin_nhan = :mid';
            $params[':mid'] = (int)$filters['messageId'];
        }
        if ($includeStatus) {
            $status = strtolower(trim((string)($filters['status'] ?? 'open')));
            if ($status === 'open') {
                $where[] = "COALESCE(m.xu_ly_trang_thai, 'open') = 'open'";
            } elseif ($status === 'resolved') {
                $where[] = "m.xu_ly_trang_thai = 'resolved'";
            }
        }
        $type = strtolower(trim((string)($filters['type'] ?? 'all')));
        if ($type === 'reported') {
            $where[] = 'm.bao_cao_sai IS NOT NULL';
        } elseif ($type === 'not_helpful') {
            $where[] = 'm.huu_ich = false';
        }
        if (!empty($filters['subjectId']) && is_string($filters['subjectId'])) {
            $where[] = 'l.ma_mon = :subj';
            $params[':subj'] = trim($filters['subjectId']);
        }
        if (!empty($filters['search']) && is_string($filters['search'])) {
            $where[] = "(m.noi_dung ILIKE :q OR COALESCE(m.bao_cao_sai, '') ILIKE :q OR COALESCE(l.query, '') ILIKE :q OR COALESCE(prev_u.noi_dung, '') ILIKE :q)";
            $params[':q'] = '%' . trim($filters['search']) . '%';
        }

        return ['whereSql' => implode(' AND ', $where), 'params' => $params];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function formatAiFeedbackRow(array $row): array
    {
        $question = trim((string)($row['log_query'] ?? ''));
        if ($question === '') {
            $question = trim((string)($row['prev_user_question'] ?? ''));
        }
        return [
            'messageId' => (int)$row['ma_tin_nhan'],
            'sessionId' => (string)$row['ma_phien'],
            'studentName' => $row['student_name'] ?? null,
            'studentEmail' => $row['student_email'] ?? null,
            'question' => $question,
            'rewrittenQuery' => $row['rewritten_query'] ?? null,
            'aiAnswer' => (string)$row['noi_dung'],
            'citations' => DatabaseConnection::decodeJson($row['nguon_trich_dan'] ?? '[]', []),
            'helpful' => $row['huu_ich'] !== null ? (bool)$row['huu_ich'] : null,
            'reportReason' => $row['bao_cao_sai'] ?? null,
            'reportedAt' => $row['bao_cao_luc'] !== null
                ? (DatabaseConnection::toIso8601((string)$row['bao_cao_luc']) ?? (string)$row['bao_cao_luc'])
                : null,
            'createdAt' => DatabaseConnection::toIso8601((string)$row['tao_luc']) ?? (string)$row['tao_luc'],
            'triageStatus' => (string)($row['xu_ly_trang_thai'] ?: 'open'),
            'resolutionNote' => $row['ghi_chu_xu_ly'] ?? null,
            'resolvedByName' => $row['resolver_name'] ?? null,
            'resolvedAt' => $row['xu_ly_luc'] !== null
                ? (DatabaseConnection::toIso8601((string)$row['xu_ly_luc']) ?? (string)$row['xu_ly_luc'])
                : null,
            'linkedDocId' => $row['ma_tai_lieu_bo_sung'] ?? null,
            'linkedDocTitle' => $row['linked_doc_title'] ?? null,
            'subjectId' => $row['ma_mon'] ?? null,
            'topicId' => $row['ma_chu_de'] ?? null,
            'accessTier' => (string)($row['access_tier'] ?? 'free'),
            'isExamMode' => (bool)($row['is_exam_mode'] ?? false),
            'sourceTier' => (string)($row['source_tier'] ?? 'internal_rag'),
            'grounded' => (bool)($row['grounded'] ?? false),
            'isIdk' => (bool)($row['is_idk'] ?? false),
            'topScores' => DatabaseConnection::decodeJson($row['top_scores'] ?? '[]', []),
            'retrievedDocIds' => DatabaseConnection::decodeJson($row['retrieved_doc_ids'] ?? '[]', []),
            'modelUsed' => $row['model_used'] ?? null,
            'totalTokens' => $row['log_total_tokens'] !== null
                ? (int)$row['log_total_tokens']
                : ($row['so_token'] !== null ? (int)$row['so_token'] : null),
            'latencyMs' => $row['log_latency_ms'] !== null
                ? (int)$row['log_latency_ms']
                : ($row['do_tre_ms'] !== null ? (int)$row['do_tre_ms'] : null),
        ];
    }

    /**
     * Danh sách câu trả lời AI bị học sinh đánh giá chưa hữu ích / báo cáo sai cho Feedback Loop QTND/QTV.
     *
     * @param array<string, mixed> $filters
     * @return array{items: array<int, array<string, mixed>>, counts: array{open: int, resolved: int, total: int}, pagination: array<string, int>}
     */
    public function listAiFeedbackIssues(array $filters, int $page = 1, int $limit = 20): array
    {
        $safePage = max(1, $page);
        $safeLimit = max(1, min(100, $limit));
        $offset = ($safePage - 1) * $safeLimit;

        $baseJoin = "FROM tin_nhan_ai m
            JOIN phien_hoi_thoai p ON p.ma_phien = m.ma_phien
            LEFT JOIN accounts a ON a.id = p.ma_tai_khoan
            LEFT JOIN accounts resolver ON resolver.id = m.xu_ly_boi
            LEFT JOIN rag_query_logs l ON l.ma_tin_nhan_ai = m.ma_tin_nhan
            LEFT JOIN LATERAL (
                SELECT u.noi_dung
                FROM tin_nhan_ai u
                WHERE u.ma_phien = m.ma_phien
                  AND u.ben_gui = 'hoc_sinh'
                  AND u.ma_tin_nhan < m.ma_tin_nhan
                ORDER BY u.ma_tin_nhan DESC
                LIMIT 1
            ) prev_u ON true
            LEFT JOIN tai_lieu_tri_thuc linked_doc ON linked_doc.ma_tai_lieu = m.ma_tai_lieu_bo_sung";

        // Counts (bỏ qua filter status để hiển thị đúng badge Open / Resolved / Total)
        $cntFilter = self::buildAiFeedbackFilterSql($filters, false);
        $countsStmt = $this->pdo->prepare(
            "SELECT
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE COALESCE(m.xu_ly_trang_thai, 'open') = 'open')::int AS open_cnt,
                COUNT(*) FILTER (WHERE m.xu_ly_trang_thai = 'resolved')::int AS resolved_cnt
             {$baseJoin}
             WHERE {$cntFilter['whereSql']}"
        );
        $countsStmt->execute($cntFilter['params']);
        $cntRow = $countsStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $listFilter = self::buildAiFeedbackFilterSql($filters, true);
        $totalStmt = $this->pdo->prepare("SELECT COUNT(*)::int {$baseJoin} WHERE {$listFilter['whereSql']}");
        $totalStmt->execute($listFilter['params']);
        $total = (int)$totalStmt->fetchColumn();

        $sql = "SELECT
                    m.ma_tin_nhan, m.ma_phien, m.noi_dung, m.nguon_trich_dan,
                    m.do_tre_ms, m.so_token, m.huu_ich, m.bao_cao_sai, m.bao_cao_luc, m.tao_luc,
                    m.xu_ly_trang_thai, m.ghi_chu_xu_ly, m.xu_ly_luc, m.ma_tai_lieu_bo_sung,
                    a.full_name AS student_name, a.email AS student_email,
                    resolver.full_name AS resolver_name,
                    linked_doc.ten_tai_lieu AS linked_doc_title,
                    prev_u.noi_dung AS prev_user_question,
                    l.query AS log_query, l.rewritten_query, l.ma_mon, l.ma_chu_de,
                    l.access_tier, l.is_exam_mode, l.source_tier, l.grounded, l.is_idk,
                    l.top_scores, l.retrieved_doc_ids, l.model_used,
                    l.total_tokens AS log_total_tokens, l.latency_ms AS log_latency_ms
                {$baseJoin}
                WHERE {$listFilter['whereSql']}
                ORDER BY COALESCE(m.bao_cao_luc, m.tao_luc) DESC, m.ma_tin_nhan DESC
                LIMIT :lim OFFSET :off";
        $stmt = $this->pdo->prepare($sql);
        foreach ($listFilter['params'] as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $safeLimit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = array_map(
            static fn(array $r): array => self::formatAiFeedbackRow($r),
            $stmt->fetchAll(PDO::FETCH_ASSOC)
        );

        return [
            'items' => $items,
            'counts' => [
                'open' => (int)($cntRow['open_cnt'] ?? 0),
                'resolved' => (int)($cntRow['resolved_cnt'] ?? 0),
                'total' => (int)($cntRow['total'] ?? 0),
            ],
            'pagination' => [
                'page' => $safePage,
                'limit' => $safeLimit,
                'total' => $total,
                'totalPages' => max(1, (int)ceil($total / $safeLimit)),
            ],
        ];
    }

    /**
     * Cập nhật trạng thái xử lý (`open`/`resolved`), ghi chú xử lý và tài liệu RAG bổ sung cho 1 feedback AI.
     *
     * @return array<string, mixed>|null
     */
    public function updateAiFeedbackTriage(
        int $messageId,
        string $status,
        ?string $note,
        ?string $linkedDocId,
        string $actorId
    ): ?array {
        $stmt = $this->pdo->prepare(
            "UPDATE tin_nhan_ai
             SET xu_ly_trang_thai = :status,
                 ghi_chu_xu_ly = :note,
                 ma_tai_lieu_bo_sung = :doc_id,
                 xu_ly_boi = CAST(:actor AS uuid),
                 xu_ly_luc = CASE WHEN :status_chk = 'resolved' THEN NOW() ELSE NULL END
             WHERE ma_tin_nhan = :mid
               AND ben_gui = 'ai'
             RETURNING ma_tin_nhan, xu_ly_trang_thai, ghi_chu_xu_ly, xu_ly_luc, ma_tai_lieu_bo_sung"
        );
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':status_chk', $status);
        $stmt->bindValue(':note', $note !== null && trim($note) !== '' ? mb_substr(trim($note), 0, 1000, 'UTF-8') : null);
        $stmt->bindValue(':doc_id', $linkedDocId !== null && trim($linkedDocId) !== '' ? trim($linkedDocId) : null);
        $stmt->bindValue(':actor', $actorId);
        $stmt->bindValue(':mid', $messageId, PDO::PARAM_INT);
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        return [
            'messageId' => (int)$row['ma_tin_nhan'],
            'triageStatus' => (string)$row['xu_ly_trang_thai'],
            'resolutionNote' => $row['ghi_chu_xu_ly'] ?? null,
            'resolvedAt' => $row['xu_ly_luc'] !== null
                ? (DatabaseConnection::toIso8601((string)$row['xu_ly_luc']) ?? (string)$row['xu_ly_luc'])
                : null,
            'linkedDocId' => $row['ma_tai_lieu_bo_sung'] ?? null,
        ];
    }

    /**
     * Lấy danh sách feedback AI phục vụ xuất file Golden QA JSONL nối sang Mục 3.1.
     *
     * @param array<string, mixed> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listAiFeedbackForJsonlExport(array $filters, int $limit = 500): array
    {
        $safeLimit = max(1, min(500, $limit));
        $list = $this->listAiFeedbackIssues($filters, 1, $safeLimit);
        return $list['items'];
    }

    // -------------------------------------------------------------------------
    // Phase 3.3 — Adaptive Student Profile (`tien_do_chu_de`) & Grounded Recommendations
    // -------------------------------------------------------------------------

    /**
     * Đọc hồ sơ điểm yếu / mức thành thạo gọn nhẹ từ `tien_do_chu_de` (kèm fallback sang `cau_tra_loi`/`so_cau_sai`
     * nếu học sinh đã làm bài nhưng chưa bấm tạo lộ trình). Fail-safe trả `null` khi chưa có dữ liệu hoặc tắt cá nhân hóa.
     *
     * @return array<string, mixed>|null
     */
    public function getStudentLearningProfileForAi(
        string $accountId,
        ?string $subjectId = null,
        ?string $topicId = null
    ): ?array {
        try {
            $profStmt = $this->pdo->prepare(
                'SELECT ma_ho_so, lop_dang_hoc, cho_phep_ca_nhan_hoa_ai
                 FROM ho_so_hoc_tap
                 WHERE ma_tai_khoan = :acc
                 LIMIT 1'
            );
            $profStmt->execute([':acc' => $accountId]);
            $profileRow = $profStmt->fetch(PDO::FETCH_ASSOC);

            if ($profileRow && array_key_exists('cho_phep_ca_nhan_hoa_ai', $profileRow) && !(bool)$profileRow['cho_phep_ca_nhan_hoa_ai']) {
                return null;
            }

            $grade = $profileRow && isset($profileRow['lop_dang_hoc']) ? (int)$profileRow['lop_dang_hoc'] : 12;
            $cleanSubject = $subjectId !== null && trim($subjectId) !== '' ? trim($subjectId) : null;
            $cleanTopic = $topicId !== null && trim($topicId) !== '' ? trim($topicId) : null;

            $rows = [];
            $source = 'tien_do_chu_de';

            // 1. Nguồn chính: bảng `tien_do_chu_de` (có sẵn partial index `tien_do_chu_de_yeu_idx`)
            if ($profileRow && !empty($profileRow['ma_ho_so'])) {
                $tdParams = [':hs' => (string)$profileRow['ma_ho_so']];
                $tdOrderParts = [];
                if ($cleanTopic !== null) {
                    $tdOrderParts[] = 'CASE WHEN td.ma_chu_de = :topic_ord THEN 0 ELSE 1 END';
                    $tdParams[':topic_ord'] = $cleanTopic;
                }
                if ($cleanSubject !== null) {
                    $tdOrderParts[] = 'CASE WHEN c.ma_mon = :subj_ord THEN 0 ELSE 1 END';
                    $tdParams[':subj_ord'] = $cleanSubject;
                }
                $tdOrderParts[] = "CASE td.cap_do WHEN 'yeu' THEN 0 WHEN 'trung_binh' THEN 1 WHEN 'kha' THEN 2 WHEN 'tot' THEN 3 ELSE 4 END";
                $tdOrderParts[] = 'td.muc_thanh_thao ASC';
                $tdOrderSql = implode(",\n                       ", $tdOrderParts);

                $tdStmt = $this->pdo->prepare(
                    "SELECT
                        td.ma_chu_de,
                        c.ten_chu_de,
                        c.ma_mon,
                        m.ten_mon,
                        td.ti_le_dung_biet,
                        td.ti_le_dung_hieu,
                        td.ti_le_dung_van_dung,
                        td.muc_thanh_thao,
                        td.cap_do,
                        td.so_cau_gan_nhat,
                        td.ty_le_bai_da_hoc
                     FROM tien_do_chu_de td
                     JOIN chu_de c ON c.ma_chu_de = td.ma_chu_de
                     JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                     LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                     WHERE td.ma_ho_so = :hs
                       AND c.trang_thai = 'published'
                       AND m.trang_thai = 'published'
                       AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
                     ORDER BY
                       {$tdOrderSql}
                     LIMIT 25"
                );
                $tdStmt->execute($tdParams);
                $rawTd = $tdStmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
                foreach ($rawTd as $r) {
                    $capDo = (string)($r['cap_do'] ?? 'chua_du_du_lieu');
                    $sample = (int)($r['so_cau_gan_nhat'] ?? 0);
                    if ($capDo === 'chua_du_du_lieu' && $sample < 3) {
                        continue;
                    }
                    $rows[] = [
                        'ma_chu_de' => (string)$r['ma_chu_de'],
                        'ten_chu_de' => (string)$r['ten_chu_de'],
                        'ma_mon' => (string)$r['ma_mon'],
                        'ten_mon' => (string)$r['ten_mon'],
                        'cap_do' => $capDo,
                        'muc_thanh_thao' => round((float)($r['muc_thanh_thao'] ?? 0), 2),
                        'ti_le_dung_biet' => round((float)($r['ti_le_dung_biet'] ?? 0), 2),
                        'ti_le_dung_hieu' => round((float)($r['ti_le_dung_hieu'] ?? 0), 2),
                        'ti_le_dung_van_dung' => round((float)($r['ti_le_dung_van_dung'] ?? 0), 2),
                        'so_cau_gan_nhat' => $sample,
                        'open_mistakes' => 0,
                    ];
                }
            }

            // 2. Fallback nhẹ khi `tien_do_chu_de` trống: đọc câu trả lời gần nhất (`cau_tra_loi`) & sổ lỗi (`so_cau_sai`)
            if ($rows === []) {
                $source = 'recent_attempts';
                $fbParams = [
                    ':acc_ans' => $accountId,
                    ':acc_err' => $accountId,
                ];
                $fbOrderParts = [];
                if ($cleanTopic !== null) {
                    $fbOrderParts[] = 'CASE WHEN c.ma_chu_de = :topic_ord THEN 0 ELSE 1 END';
                    $fbParams[':topic_ord'] = $cleanTopic;
                }
                if ($cleanSubject !== null) {
                    $fbOrderParts[] = 'CASE WHEN c.ma_mon = :subj_ord THEN 0 ELSE 1 END';
                    $fbParams[':subj_ord'] = $cleanSubject;
                }
                $fbOrderParts[] = 'COALESCE(oe.open_mistakes, 0) DESC';
                $fbOrderParts[] = '(CASE WHEN COALESCE(ra.total_q, 0) > 0 THEN ra.correct_q::float / ra.total_q ELSE 0.5 END) ASC';
                $fbOrderSql = implode(",\n                      ", $fbOrderParts);

                $fbStmt = $this->pdo->prepare(
                    "WITH recent_ans AS (
                        SELECT
                            q.ma_chu_de,
                            COUNT(*)::int AS total_q,
                            COUNT(*) FILTER (WHERE ctl.diem_dat >= ctl.diem_toi_da AND ctl.diem_toi_da > 0)::int AS correct_q
                        FROM (
                            SELECT ctl.ma_cau_hoi, ctl.diem_dat, ctl.diem_toi_da,
                                   ROW_NUMBER() OVER (
                                     PARTITION BY q0.ma_chu_de
                                     ORDER BY COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) DESC, ctl.ma_cau_tra_loi DESC
                                   ) AS rn
                            FROM cau_tra_loi ctl
                            JOIN bai_lam bl ON bl.ma_bai_lam = ctl.ma_bai_lam
                            JOIN cau_hoi q0 ON q0.ma_cau_hoi = ctl.ma_cau_hoi
                            WHERE bl.ma_tai_khoan = :acc_ans
                              AND bl.trang_thai IN ('da_nop', 'da_cham')
                        ) ctl
                        JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
                        WHERE ctl.rn <= 30
                        GROUP BY q.ma_chu_de
                    ),
                    open_err AS (
                        SELECT q.ma_chu_de, COUNT(*)::int AS open_mistakes
                        FROM so_cau_sai sc
                        JOIN cau_hoi q ON q.ma_cau_hoi = sc.ma_cau_hoi
                        WHERE sc.ma_tai_khoan = :acc_err
                          AND sc.da_khac_phuc = false
                        GROUP BY q.ma_chu_de
                    )
                    SELECT
                        c.ma_chu_de,
                        c.ten_chu_de,
                        c.ma_mon,
                        m.ten_mon,
                        COALESCE(ra.total_q, 0)::int AS total_q,
                        COALESCE(ra.correct_q, 0)::int AS correct_q,
                        COALESCE(oe.open_mistakes, 0)::int AS open_mistakes
                    FROM chu_de c
                    JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                    LEFT JOIN recent_ans ra ON ra.ma_chu_de = c.ma_chu_de
                    LEFT JOIN open_err oe ON oe.ma_chu_de = c.ma_chu_de
                    WHERE c.trang_thai = 'published'
                      AND (COALESCE(ra.total_q, 0) >= 3 OR COALESCE(oe.open_mistakes, 0) >= 2)
                    ORDER BY
                      {$fbOrderSql}
                    LIMIT 15"
                );
                $fbStmt->execute($fbParams);
                foreach ($fbStmt->fetchAll(PDO::FETCH_ASSOC) ?: [] as $r) {
                    $totalQ = (int)($r['total_q'] ?? 0);
                    $correctQ = (int)($r['correct_q'] ?? 0);
                    $openErr = (int)($r['open_mistakes'] ?? 0);
                    $classified = Mastery::classifyTopicMastery($correctQ, $totalQ);
                    $level = $classified['level'];
                    $ratio = $classified['masteryRatio'];
                    if ($level === 'chua_du_du_lieu') {
                        if ($openErr >= 2 || ($totalQ >= 3 && $ratio < 0.50)) {
                            $level = 'yeu';
                        } elseif ($totalQ >= 3 && $ratio < 0.70) {
                            $level = 'trung_binh';
                        } elseif ($totalQ >= 3 && $ratio >= 0.85) {
                            $level = 'tot';
                        } elseif ($totalQ >= 3 && $ratio >= 0.70) {
                            $level = 'kha';
                        } else {
                            continue;
                        }
                    }
                    $rows[] = [
                        'ma_chu_de' => (string)$r['ma_chu_de'],
                        'ten_chu_de' => (string)$r['ten_chu_de'],
                        'ma_mon' => (string)$r['ma_mon'],
                        'ten_mon' => (string)$r['ten_mon'],
                        'cap_do' => $level,
                        'muc_thanh_thao' => $ratio,
                        'so_cau_gan_nhat' => $totalQ,
                        'open_mistakes' => $openErr,
                    ];
                }
            }

            if ($rows === []) {
                return null;
            }

            $focusTopic = null;
            $weakTopics = [];
            $strongTopics = [];

            foreach ($rows as $item) {
                if ($cleanTopic !== null && $item['ma_chu_de'] === $cleanTopic) {
                    $focusTopic = $item;
                }
                if (in_array($item['cap_do'], ['yeu', 'trung_binh'], true) || ($item['muc_thanh_thao'] < 0.70 && $item['cap_do'] !== 'chua_du_du_lieu')) {
                    if (count($weakTopics) < 5) {
                        $weakTopics[] = $item;
                    }
                } elseif (in_array($item['cap_do'], ['kha', 'tot'], true)) {
                    if (count($strongTopics) < 3) {
                        $strongTopics[] = $item;
                    }
                }
            }

            if ($focusTopic === null && $weakTopics === [] && $strongTopics === []) {
                return null;
            }

            return [
                'grade' => $grade,
                'focusTopic' => $focusTopic,
                'weakTopics' => $weakTopics,
                'strongTopics' => $strongTopics,
                'source' => $source,
            ];
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Gợi ý bài giảng (`bai_giang`) và chủ đề luyện tập (`chu_de` có câu hỏi đã duyệt) lấy 100% từ PostgreSQL thật,
     * lọc chặt phân quyền `muc_truy_cap` theo gói của học sinh (`$allowedTiers`).
     *
     * @param string[] $topicIds
     * @param string[] $allowedTiers
     * @return array{lessons: array<int, array<string, mixed>>, practiceTopics: array<int, array<string, mixed>>}
     */
    public function findGroundedRecommendations(
        string $accountId,
        ?string $subjectId,
        array $topicIds,
        array $allowedTiers,
        int $lessonLimit = 2,
        int $practiceLimit = 2
    ): array {
        $cleanSubject = $subjectId !== null && trim($subjectId) !== '' ? trim($subjectId) : null;
        $cleanTopics = array_values(array_unique(array_filter(
            array_map(static fn($t): string => trim((string)$t), $topicIds),
            static fn(string $t): bool => $t !== ''
        )));
        $cleanTopics = array_slice($cleanTopics, 0, 8);

        if ($cleanSubject === null && $cleanTopics === []) {
            return ['lessons' => [], 'practiceTopics' => []];
        }

        $cleanTiers = array_values(array_unique(array_filter(
            array_map(static fn($t): string => strtolower(trim((string)$t)), $allowedTiers),
            static fn(string $t): bool => in_array($t, ['public', 'free', 'vip'], true)
        )));
        if ($cleanTiers === []) {
            $cleanTiers = ['public', 'free'];
        }

        $safeLessonLimit = max(1, min(5, $lessonLimit));
        $safePracticeLimit = max(1, min(5, $practiceLimit));

        $tierPlaceholders = [];
        $tierParams = [];
        foreach ($cleanTiers as $idx => $tier) {
            $ph = ':tier' . $idx;
            $tierPlaceholders[] = $ph;
            $tierParams[$ph] = $tier;
        }
        $tierInSql = implode(', ', $tierPlaceholders);

        // 1. Gợi ý Bài giảng (`bai_giang`) đã xuất bản & hợp lệ gói truy cập
        $lessonParams = $tierParams + [':acc_td' => $accountId, ':acc_hs' => $accountId];
        $lessonScopeClauses = [];
        $lessonTopicRankExpr = '1';

        if ($cleanTopics !== []) {
            $tPhs = [];
            $tOrdPhs = [];
            foreach ($cleanTopics as $idx => $tid) {
                $p1 = ':ltp' . $idx;
                $p2 = ':ltpo' . $idx;
                $tPhs[] = $p1;
                $tOrdPhs[] = $p2;
                $lessonParams[$p1] = $tid;
                $lessonParams[$p2] = $tid;
            }
            $lessonScopeClauses[] = 'b.ma_chu_de IN (' . implode(', ', $tPhs) . ')';
            $lessonTopicRankExpr = 'CASE WHEN b.ma_chu_de IN (' . implode(', ', $tOrdPhs) . ') THEN 0 ELSE 1 END';
        }
        if ($cleanSubject !== null) {
            $lessonParams[':lsubj'] = $cleanSubject;
            $lessonScopeClauses[] = 'c.ma_mon = :lsubj';
        }
        $lessonScopeSql = '(' . implode(' OR ', $lessonScopeClauses) . ')';

        $lessonSql = "SELECT
                b.ma_bai_giang,
                b.tieu_de,
                b.ma_chu_de,
                c.ten_chu_de,
                c.ma_mon,
                m.ten_mon,
                b.thoi_luong_phut,
                COALESCE(b.muc_truy_cap, 'free') AS muc_truy_cap,
                COALESCE(td.da_hoan_thanh, false) AS da_hoan_thanh,
                tdc.cap_do,
                tdc.muc_thanh_thao
            FROM bai_giang b
            JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
            JOIN mon_hoc m ON m.ma_mon = c.ma_mon
            LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
            LEFT JOIN tien_do_bai_giang td
              ON td.ma_bai_giang = b.ma_bai_giang AND td.ma_tai_khoan = :acc_td
            LEFT JOIN ho_so_hoc_tap hs
              ON hs.ma_tai_khoan = :acc_hs
            LEFT JOIN tien_do_chu_de tdc
              ON tdc.ma_ho_so = hs.ma_ho_so AND tdc.ma_chu_de = b.ma_chu_de
            WHERE b.trang_thai = 'published'
              AND c.trang_thai = 'published'
              AND m.trang_thai = 'published'
              AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
              AND COALESCE(b.muc_truy_cap, 'free') IN ({$tierInSql})
              AND {$lessonScopeSql}
            ORDER BY
              {$lessonTopicRankExpr} ASC,
              CASE tdc.cap_do WHEN 'yeu' THEN 0 WHEN 'trung_binh' THEN 1 ELSE 2 END ASC,
              CASE WHEN COALESCE(td.da_hoan_thanh, false) = false THEN 0 ELSE 1 END ASC,
              b.thu_tu ASC,
              b.ma_bai_giang ASC
            LIMIT :lim";
        $lStmt = $this->pdo->prepare($lessonSql);
        foreach ($lessonParams as $k => $v) {
            $lStmt->bindValue($k, $v);
        }
        $lStmt->bindValue(':lim', $safeLessonLimit, PDO::PARAM_INT);
        $lStmt->execute();

        $lessons = [];
        foreach ($lStmt->fetchAll(PDO::FETCH_ASSOC) ?: [] as $r) {
            $capDo = $r['cap_do'] !== null ? (string)$r['cap_do'] : null;
            $ratio = $r['muc_thanh_thao'] !== null ? round((float)$r['muc_thanh_thao'], 2) : null;
            $pct = $ratio !== null ? (int)round($ratio * 100) : null;
            if ($capDo === 'yeu') {
                $reason = $pct !== null ? "Ôn gốc chủ đề yếu ({$pct}%)" : 'Ôn gốc chủ đề đang yếu';
            } elseif ($capDo === 'trung_binh') {
                $reason = $pct !== null ? "Củng cố chủ đề ({$pct}%)" : 'Củng cố kiến thức trọng tâm';
            } elseif (in_array((string)$r['ma_chu_de'], $cleanTopics, true)) {
                $reason = 'Bài giảng SGK cùng chủ đề câu hỏi';
            } else {
                $reason = 'Bài giảng liên quan môn ' . (string)$r['ten_mon'];
            }

            $lessons[] = [
                'lessonId' => (string)$r['ma_bai_giang'],
                'title' => (string)$r['tieu_de'],
                'topicId' => (string)$r['ma_chu_de'],
                'topicName' => (string)$r['ten_chu_de'],
                'subjectId' => (string)$r['ma_mon'],
                'subjectName' => (string)$r['ten_mon'],
                'durationMinutes' => $r['thoi_luong_phut'] !== null ? (int)$r['thoi_luong_phut'] : null,
                'accessTier' => (string)$r['muc_truy_cap'],
                'completed' => (bool)$r['da_hoan_thanh'],
                'reason' => $reason,
            ];
        }

        // 2. Gợi ý Chủ đề luyện tập (`chu_de`) có câu hỏi đã duyệt & xuất bản hợp lệ gói truy cập
        $pracTierPlaceholdersQ = [];
        $pracTierPlaceholdersB = [];
        $pracParams = [':acc_hs' => $accountId];
        foreach ($cleanTiers as $idx => $tier) {
            $pq = ':qtier' . $idx;
            $pb = ':btier' . $idx;
            $pracTierPlaceholdersQ[] = $pq;
            $pracTierPlaceholdersB[] = $pb;
            $pracParams[$pq] = $tier;
            $pracParams[$pb] = $tier;
        }
        $qTierInSql = implode(', ', $pracTierPlaceholdersQ);
        $bTierInSql = implode(', ', $pracTierPlaceholdersB);

        $pracScopeClauses = [];
        $pracTopicRankExpr = '1';

        if ($cleanTopics !== []) {
            $pPhs = [];
            $pOrdPhs = [];
            foreach ($cleanTopics as $idx => $tid) {
                $p1 = ':ptp' . $idx;
                $p2 = ':ptpo' . $idx;
                $pPhs[] = $p1;
                $pOrdPhs[] = $p2;
                $pracParams[$p1] = $tid;
                $pracParams[$p2] = $tid;
            }
            $pracScopeClauses[] = 'c.ma_chu_de IN (' . implode(', ', $pPhs) . ')';
            $pracTopicRankExpr = 'CASE WHEN c.ma_chu_de IN (' . implode(', ', $pOrdPhs) . ') THEN 0 ELSE 1 END';
        }
        if ($cleanSubject !== null) {
            $pracParams[':psubj'] = $cleanSubject;
            $pracScopeClauses[] = 'c.ma_mon = :psubj';
        }
        $pracScopeSql = '(' . implode(' OR ', $pracScopeClauses) . ')';

        $pracSql = "SELECT
                c.ma_chu_de,
                c.ten_chu_de,
                c.ma_mon,
                m.ten_mon,
                qc.available_questions,
                tdc.cap_do,
                tdc.muc_thanh_thao
            FROM chu_de c
            JOIN mon_hoc m ON m.ma_mon = c.ma_mon
            LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
            JOIN (
                SELECT q.ma_chu_de, COUNT(*)::int AS available_questions
                FROM cau_hoi q
                LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
                WHERE q.trang_thai = 'published'
                  AND q.da_duyet = true
                  AND COALESCE(q.muc_truy_cap, 'free') IN ({$qTierInSql})
                  AND (q.ma_ngan_hang IS NULL OR (b.trang_thai = 'active' AND COALESCE(b.muc_truy_cap, 'free') IN ({$bTierInSql})))
                GROUP BY q.ma_chu_de
            ) qc ON qc.ma_chu_de = c.ma_chu_de
            LEFT JOIN ho_so_hoc_tap hs ON hs.ma_tai_khoan = :acc_hs
            LEFT JOIN tien_do_chu_de tdc
              ON tdc.ma_ho_so = hs.ma_ho_so AND tdc.ma_chu_de = c.ma_chu_de
            WHERE c.trang_thai = 'published'
              AND m.trang_thai = 'published'
              AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
              AND qc.available_questions > 0
              AND {$pracScopeSql}
            ORDER BY
              {$pracTopicRankExpr} ASC,
              CASE tdc.cap_do WHEN 'yeu' THEN 0 WHEN 'trung_binh' THEN 1 ELSE 2 END ASC,
              COALESCE(tdc.muc_thanh_thao, 0.5) ASC,
              qc.available_questions DESC,
              c.ma_chu_de ASC
            LIMIT :lim";
        $pStmt = $this->pdo->prepare($pracSql);
        foreach ($pracParams as $k => $v) {
            $pStmt->bindValue($k, $v);
        }
        $pStmt->bindValue(':lim', $safePracticeLimit, PDO::PARAM_INT);
        $pStmt->execute();

        $practiceTopics = [];
        foreach ($pStmt->fetchAll(PDO::FETCH_ASSOC) ?: [] as $r) {
            $capDo = $r['cap_do'] !== null ? (string)$r['cap_do'] : null;
            $ratio = $r['muc_thanh_thao'] !== null ? round((float)$r['muc_thanh_thao'], 2) : null;
            $pct = $ratio !== null ? (int)round($ratio * 100) : null;
            if ($capDo === 'yeu') {
                $reason = $pct !== null ? "Ưu tiên luyện chủ đề yếu ({$pct}%)" : 'Ưu tiên cải thiện chủ đề yếu';
            } elseif ($capDo === 'trung_binh') {
                $reason = $pct !== null ? "Luyện thêm để lên mức Khá ({$pct}%)" : 'Luyện tập củng cố chủ đề';
            } else {
                $reason = 'Luyện tập áp dụng ngay chủ đề vừa hỏi';
            }

            $practiceTopics[] = [
                'topicId' => (string)$r['ma_chu_de'],
                'topicName' => (string)$r['ten_chu_de'],
                'subjectId' => (string)$r['ma_mon'],
                'subjectName' => (string)$r['ten_mon'],
                'availableQuestions' => (int)$r['available_questions'],
                'masteryLevel' => $capDo,
                'masteryRatio' => $ratio,
                'reason' => $reason,
            ];
        }

        return [
            'lessons' => $lessons,
            'practiceTopics' => $practiceTopics,
        ];
    }

    // -------------------------------------------------------------------------
    // Phase 3.4 — Shared Semantic Cache (`rag_semantic_cache`) & Rolling Auto-Reindex (`rag_reindex_runs`)
    // -------------------------------------------------------------------------

    /**
     * Phát hiện cột pgvector (`vector`/`halfvec`) và số chiều trên bảng bất kỳ (Dual-Mode).
     *
     * @return array{installed: bool, type: ?string, dim: ?int}
     */
    public function probePgvectorColumn(string $tableName, string $columnName): array
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT ic.udt_name, format_type(a.atttypid, a.atttypmod) AS ftype
                 FROM pg_attribute a
                 JOIN pg_class c ON c.oid = a.attrelid
                 JOIN pg_namespace n ON n.oid = c.relnamespace
                 JOIN information_schema.columns ic
                   ON ic.table_schema = n.nspname AND ic.table_name = c.relname AND ic.column_name = a.attname
                 WHERE n.nspname = 'public'
                   AND c.relname = :tbl
                   AND a.attname = :col
                 LIMIT 1"
            );
            $stmt->execute([':tbl' => $tableName, ':col' => $columnName]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (is_array($row) && in_array((string)($row['udt_name'] ?? ''), ['vector', 'halfvec'], true)) {
                $dim = null;
                if (preg_match('/\((\d+)\)/', (string)($row['ftype'] ?? ''), $m)) {
                    $dim = (int)$m[1];
                }
                return [
                    'installed' => true,
                    'type' => (string)$row['udt_name'],
                    'dim' => $dim,
                ];
            }
        } catch (\Throwable) {
        }
        return ['installed' => false, 'type' => null, 'dim' => null];
    }

    /**
     * Thống kê phân bố `embedding_model` thực tế trên `tai_lieu_tri_thuc_doan` của các tài liệu đã duyệt
     * để phát hiện Model Drift và đếm chính xác số tài liệu cần reindex.
     *
     * @return array<string, mixed>
     */
    public function getEmbeddingModelDistribution(string $configuredModel, bool $requirePgvecBackfill = false): array
    {
        $approvedTotal = (int)$this->pdo->query(
            "SELECT COUNT(*)::int FROM tai_lieu_tri_thuc WHERE da_duyet = true AND trang_thai = 'approved'"
        )->fetchColumn();

        $distStmt = $this->pdo->query(
            "SELECT
                COALESCE(NULLIF(btrim(d.embedding_model), ''), '(chưa rõ)') AS embedding_model,
                COUNT(*)::int AS chunk_count,
                COUNT(DISTINCT d.ma_tai_lieu)::int AS doc_count,
                COUNT(*) FILTER (WHERE d.embedding IS NOT NULL)::int AS jsonb_vec_count
             FROM tai_lieu_tri_thuc_doan d
             JOIN tai_lieu_tri_thuc t ON t.ma_tai_lieu = d.ma_tai_lieu AND t.rag_version = d.rag_version
             WHERE t.da_duyet = true
               AND t.trang_thai = 'approved'
             GROUP BY 1
             ORDER BY doc_count DESC, chunk_count DESC"
        );
        $distribution = [];
        foreach ($distStmt->fetchAll(PDO::FETCH_ASSOC) ?: [] as $r) {
            $mod = (string)$r['embedding_model'];
            $distribution[] = [
                'embeddingModel' => $mod,
                'chunkCount' => (int)$r['chunk_count'],
                'docCount' => (int)$r['doc_count'],
                'isCurrent' => $mod === $configuredModel,
            ];
        }

        $pgvecDriftClause = $requirePgvecBackfill ? 'OR d.embedding_vec IS NULL' : '';

        $mismatchedStmt = $this->pdo->prepare(
            "SELECT COUNT(DISTINCT t.ma_tai_lieu)::int
             FROM tai_lieu_tri_thuc t
             JOIN tai_lieu_tri_thuc_doan d
               ON d.ma_tai_lieu = t.ma_tai_lieu AND d.rag_version = t.rag_version
             WHERE t.da_duyet = true
               AND t.trang_thai = 'approved'
               AND (d.embedding_model IS DISTINCT FROM :mod {$pgvecDriftClause})"
        );
        $mismatchedStmt->execute([':mod' => $configuredModel]);
        $mismatchedDocsCount = (int)$mismatchedStmt->fetchColumn();

        $unindexedStmt = $this->pdo->query(
            "SELECT COUNT(*)::int
             FROM tai_lieu_tri_thuc t
             WHERE t.da_duyet = true
               AND t.trang_thai = 'approved'
               AND (
                 t.so_doan = 0
                 OR t.rag_job_state IN ('stale', 'failed')
                 OR NOT EXISTS (
                   SELECT 1 FROM tai_lieu_tri_thuc_doan d
                   WHERE d.ma_tai_lieu = t.ma_tai_lieu AND d.rag_version = t.rag_version
                 )
               )"
        );
        $unindexedOrStaleDocsCount = (int)$unindexedStmt->fetchColumn();

        $needsStmt = $this->pdo->prepare(
            "SELECT COUNT(*)::int
             FROM tai_lieu_tri_thuc t
             WHERE t.da_duyet = true
               AND t.trang_thai = 'approved'
               AND (
                 t.so_doan = 0
                 OR t.rag_job_state IN ('stale', 'failed')
                 OR NOT EXISTS (
                   SELECT 1 FROM tai_lieu_tri_thuc_doan d
                   WHERE d.ma_tai_lieu = t.ma_tai_lieu AND d.rag_version = t.rag_version
                 )
                 OR EXISTS (
                   SELECT 1 FROM tai_lieu_tri_thuc_doan d
                   WHERE d.ma_tai_lieu = t.ma_tai_lieu
                     AND d.rag_version = t.rag_version
                     AND (d.embedding_model IS DISTINCT FROM :mod {$pgvecDriftClause})
                 )
               )"
        );
        $needsStmt->execute([':mod' => $configuredModel]);
        $needsReindexCount = (int)$needsStmt->fetchColumn();

        $syncedDocsCount = max(0, $approvedTotal - $needsReindexCount);

        return [
            'approvedDocsTotal' => $approvedTotal,
            'syncedDocsCount' => $syncedDocsCount,
            'mismatchedDocsCount' => $mismatchedDocsCount,
            'unindexedOrStaleDocsCount' => $unindexedOrStaleDocsCount,
            'needsReindexCount' => $needsReindexCount,
            'hasModelDrift' => $mismatchedDocsCount > 0,
            'modelDistribution' => $distribution,
        ];
    }

    /**
     * Lấy danh sách `ma_tai_lieu` đã duyệt cần lập chỉ mục lại cho chế độ `mismatched_only` hoặc `all`.
     *
     * @return string[]
     */
    public function listApprovedDocIdsForReindex(string $mode, string $targetModel, bool $requirePgvecBackfill = false): array
    {
        if ($mode === 'all') {
            $rows = $this->pdo->query(
                "SELECT ma_tai_lieu
                 FROM tai_lieu_tri_thuc
                 WHERE da_duyet = true AND trang_thai = 'approved'
                 ORDER BY ma_tai_lieu ASC"
            )->fetchAll(PDO::FETCH_COLUMN);
            return array_values(array_map('strval', $rows ?: []));
        }

        $pgvecDriftClause = $requirePgvecBackfill ? 'OR d.embedding_vec IS NULL' : '';
        $stmt = $this->pdo->prepare(
            "SELECT t.ma_tai_lieu
             FROM tai_lieu_tri_thuc t
             WHERE t.da_duyet = true
               AND t.trang_thai = 'approved'
               AND (
                 t.so_doan = 0
                 OR t.rag_job_state IN ('stale', 'failed')
                 OR NOT EXISTS (
                   SELECT 1 FROM tai_lieu_tri_thuc_doan d
                   WHERE d.ma_tai_lieu = t.ma_tai_lieu AND d.rag_version = t.rag_version
                 )
                 OR EXISTS (
                   SELECT 1 FROM tai_lieu_tri_thuc_doan d
                   WHERE d.ma_tai_lieu = t.ma_tai_lieu
                     AND d.rag_version = t.rag_version
                     AND (d.embedding_model IS DISTINCT FROM :mod {$pgvecDriftClause})
                 )
               )
             ORDER BY t.ma_tai_lieu ASC"
        );
        $stmt->execute([':mod' => $targetModel]);
        $rows = $stmt->fetchAll(PDO::FETCH_COLUMN);
        return array_values(array_map('strval', $rows ?: []));
    }

    /**
     * Thống kê tổng quan bảng `rag_semantic_cache` + tỉ lệ cache hit 7 ngày từ `rag_query_logs`.
     *
     * @return array<string, mixed>
     */
    public function getSemanticCacheStats(string $configuredModel): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
                COUNT(*)::int AS total_entries,
                COUNT(*) FILTER (WHERE expires_at > NOW())::int AS active_entries,
                COUNT(*) FILTER (WHERE expires_at <= NOW())::int AS expired_entries,
                COALESCE(SUM(hit_count), 0)::bigint AS total_hits,
                COUNT(*) FILTER (WHERE expires_at > NOW() AND grounded = true)::int AS grounded_entries,
                COUNT(*) FILTER (WHERE expires_at > NOW() AND grounded = false)::int AS non_grounded_entries,
                COUNT(*) FILTER (WHERE expires_at > NOW() AND embedding_model <> :mod)::int AS mismatched_model_entries
             FROM rag_semantic_cache"
        );
        $stmt->execute([':mod' => $configuredModel]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $logRow = $this->pdo->query(
            "SELECT
                COUNT(*)::int AS q7,
                COUNT(*) FILTER (WHERE cache_hit = true)::int AS hits7
             FROM rag_query_logs
             WHERE created_at >= NOW() - INTERVAL '7 days'"
        )->fetch(PDO::FETCH_ASSOC) ?: [];
        $q7 = (int)($logRow['q7'] ?? 0);
        $hits7 = (int)($logRow['hits7'] ?? 0);

        return [
            'totalEntries' => (int)($row['total_entries'] ?? 0),
            'activeEntries' => (int)($row['active_entries'] ?? 0),
            'expiredEntries' => (int)($row['expired_entries'] ?? 0),
            'totalHits' => (int)($row['total_hits'] ?? 0),
            'groundedEntries' => (int)($row['grounded_entries'] ?? 0),
            'nonGroundedEntries' => (int)($row['non_grounded_entries'] ?? 0),
            'mismatchedModelEntries' => (int)($row['mismatched_model_entries'] ?? 0),
            'hitRate7d' => $q7 > 0 ? round($hits7 / $q7, 4) : 0.0,
            'queries7d' => $q7,
            'cacheHits7d' => $hits7,
        ];
    }

    /**
     * Xóa Semantic Cache theo phạm vi (`all` | `expired` | `mismatched_model`) và/hoặc danh sách `ma_tai_lieu`.
     * Luôn dùng `jsonb_array_elements` an toàn trên PostgreSQL 17.
     *
     * @param string[]|null $docIds
     */
    public function clearSemanticCache(string $scope = 'all', ?string $currentModel = null, ?array $docIds = null): int
    {
        $cleanScope = strtolower(trim($scope));
        $deleted = 0;

        if ($cleanScope === 'all') {
            $deleted += (int)$this->pdo->exec('DELETE FROM rag_semantic_cache');
            return $deleted;
        }

        if ($cleanScope === 'expired') {
            $deleted += (int)$this->pdo->exec('DELETE FROM rag_semantic_cache WHERE expires_at <= NOW()');
        } elseif ($cleanScope === 'mismatched_model') {
            if ($currentModel !== null && trim($currentModel) !== '') {
                $stmt = $this->pdo->prepare(
                    'DELETE FROM rag_semantic_cache WHERE embedding_model <> :mod OR expires_at <= NOW()'
                );
                $stmt->execute([':mod' => trim($currentModel)]);
                $deleted += $stmt->rowCount();
            } else {
                $deleted += (int)$this->pdo->exec('DELETE FROM rag_semantic_cache WHERE expires_at <= NOW()');
            }
        }

        if (is_array($docIds) && $docIds !== []) {
            $cleanIds = array_values(array_unique(array_filter(
                array_map(static fn($d): string => trim((string)$d), $docIds),
                static fn(string $s): bool => $s !== ''
            )));
            if ($cleanIds !== []) {
                $phs = [];
                $params = [];
                foreach ($cleanIds as $idx => $did) {
                    $ph = ':doc' . $idx;
                    $phs[] = $ph;
                    $params[$ph] = $did;
                }
                $inSql = implode(', ', $phs);
                $stmt = $this->pdo->prepare(
                    "DELETE FROM rag_semantic_cache
                     WHERE EXISTS (
                         SELECT 1 FROM jsonb_array_elements(provenance_json) AS elem
                         WHERE elem->>'ma_tai_lieu' IN ({$inSql})
                     )
                     OR grounded = false"
                );
                $stmt->execute($params);
                $deleted += $stmt->rowCount();
            }
        }

        return $deleted;
    }

    /**
     * Vô hiệu hóa fail-safe mọi entry Semantic Cache tham chiếu tới 1 tài liệu (khi sửa/thu hồi/đổi tier).
     */
    public function invalidateSemanticCacheForDoc(string $docId): int
    {
        $clean = trim($docId);
        if ($clean === '') {
            return 0;
        }
        try {
            $stmt = $this->pdo->prepare(
                "DELETE FROM rag_semantic_cache
                 WHERE EXISTS (
                     SELECT 1 FROM jsonb_array_elements(provenance_json) AS elem
                     WHERE elem->>'ma_tai_lieu' = :doc_id
                 )
                 OR grounded = false"
            );
            $stmt->execute([':doc_id' => $clean]);
            return $stmt->rowCount();
        } catch (\Throwable) {
            return 0;
        }
    }

    /**
     * Thu hồi các lượt reindex bị treo heartbeat quá `$staleMinutes` phút để tránh kẹt lock vĩnh viễn khi worker crash.
     */
    public function recoverStaleReindexRuns(int $staleMinutes = 30): int
    {
        $mins = max(5, min(1440, $staleMinutes));
        $stmt = $this->pdo->prepare(
            "UPDATE rag_reindex_runs
             SET status = 'failed',
                 errors_json = COALESCE(errors_json, '[]'::jsonb) || CAST(:err AS jsonb),
                 finished_at = NOW(),
                 updated_at = NOW()
             WHERE status IN ('queued', 'running')
               AND COALESCE(heartbeat_at, updated_at, created_at) < NOW() - (CAST(:mins AS integer) * INTERVAL '1 minute')"
        );
        $stmt->bindValue(
            ':err',
            json_encode([[
                'docId' => '_watchdog_',
                'title' => 'Tự động thu hồi tiến trình treo',
                'error' => "Không nhận được heartbeat quá {$mins} phút; đã chuyển trạng thái về failed.",
            ]], JSON_UNESCAPED_UNICODE) ?: '[]'
        );
        $stmt->bindValue(':mins', $mins, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->rowCount();
    }

    /**
     * @param string[] $docIds
     * @return array<string, mixed>
     */
    public function createReindexRun(
        string $runUuid,
        string $mode,
        string $targetModel,
        ?int $targetDim,
        array $docIds,
        ?string $actorId,
        string $initialStatus = 'queued',
        bool $cacheCleared = false
    ): array {
        $totalDocs = count($docIds);
        $isImmediateDone = $initialStatus === 'completed';
        $startedSql = $isImmediateDone ? 'NOW()' : 'NULL';
        $finishedSql = $isImmediateDone ? 'NOW()' : 'NULL';
        $stmt = $this->pdo->prepare(
            "INSERT INTO rag_reindex_runs (
                run_uuid, mode, status, target_embedding_model, target_embedding_dim,
                total_docs, processed_docs, succeeded_docs, failed_docs, skipped_docs,
                doc_ids_json, errors_json, cache_cleared, triggered_by,
                started_at, finished_at, heartbeat_at, created_at, updated_at
             )
             VALUES (
                CAST(:uuid AS uuid), :mode, :status, :model, :dim,
                :total, 0, 0, 0, 0,
                CAST(:doc_ids AS jsonb), '[]'::jsonb, :cache_cleared, :actor,
                {$startedSql},
                {$finishedSql},
                NOW(), NOW(), NOW()
             )
             RETURNING id, run_uuid, mode, status, target_embedding_model, target_embedding_dim,
                       total_docs, processed_docs, succeeded_docs, failed_docs, skipped_docs,
                       doc_ids_json, errors_json, cache_cleared, triggered_by,
                       started_at, finished_at, heartbeat_at, created_at, updated_at"
        );
        $stmt->bindValue(':uuid', $runUuid);
        $stmt->bindValue(':mode', $mode);
        $stmt->bindValue(':status', $initialStatus);
        $stmt->bindValue(':model', $targetModel);
        if ($targetDim !== null) {
            $stmt->bindValue(':dim', $targetDim, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':dim', null, PDO::PARAM_NULL);
        }
        $stmt->bindValue(':total', $totalDocs, PDO::PARAM_INT);
        $stmt->bindValue(':doc_ids', json_encode(array_values($docIds), JSON_UNESCAPED_UNICODE) ?: '[]');
        $stmt->bindValue(':cache_cleared', $cacheCleared, PDO::PARAM_BOOL);
        $stmt->bindValue(':actor', $actorId);
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        return $this->mapReindexRunRow($row, true);
    }

    public function markReindexRunRunning(string $runUuid): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE rag_reindex_runs
             SET status = 'running',
                 started_at = COALESCE(started_at, NOW()),
                 heartbeat_at = NOW(),
                 updated_at = NOW()
             WHERE run_uuid = CAST(:uuid AS uuid)"
        );
        $stmt->execute([':uuid' => $runUuid]);
    }

    /**
     * @param array<int, array<string, mixed>> $errors
     */
    public function updateReindexRunProgress(
        string $runUuid,
        int $processedDocs,
        int $succeededDocs,
        int $failedDocs,
        int $skippedDocs,
        array $errors
    ): void {
        $stmt = $this->pdo->prepare(
            "UPDATE rag_reindex_runs
             SET processed_docs = :proc,
                 succeeded_docs = :succ,
                 failed_docs = :fail,
                 skipped_docs = :skip,
                 errors_json = CAST(:errs AS jsonb),
                 heartbeat_at = NOW(),
                 updated_at = NOW()
             WHERE run_uuid = CAST(:uuid AS uuid)"
        );
        $stmt->bindValue(':proc', max(0, $processedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':succ', max(0, $succeededDocs), PDO::PARAM_INT);
        $stmt->bindValue(':fail', max(0, $failedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':skip', max(0, $skippedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':errs', json_encode($errors, JSON_UNESCAPED_UNICODE) ?: '[]');
        $stmt->bindValue(':uuid', $runUuid);
        $stmt->execute();
    }

    /**
     * @param array<int, array<string, mixed>> $errors
     */
    public function finishReindexRun(
        string $runUuid,
        string $finalStatus,
        int $processedDocs,
        int $succeededDocs,
        int $failedDocs,
        int $skippedDocs,
        array $errors,
        bool $cacheCleared
    ): void {
        $safeStatus = in_array($finalStatus, ['completed', 'failed', 'cancelled'], true) ? $finalStatus : 'completed';
        $stmt = $this->pdo->prepare(
            "UPDATE rag_reindex_runs
             SET status = :st,
                 processed_docs = :proc,
                 succeeded_docs = :succ,
                 failed_docs = :fail,
                 skipped_docs = :skip,
                 errors_json = CAST(:errs AS jsonb),
                 cache_cleared = :cc,
                 finished_at = NOW(),
                 heartbeat_at = NOW(),
                 updated_at = NOW()
             WHERE run_uuid = CAST(:uuid AS uuid)"
        );
        $stmt->bindValue(':st', $safeStatus);
        $stmt->bindValue(':proc', max(0, $processedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':succ', max(0, $succeededDocs), PDO::PARAM_INT);
        $stmt->bindValue(':fail', max(0, $failedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':skip', max(0, $skippedDocs), PDO::PARAM_INT);
        $stmt->bindValue(':errs', json_encode($errors, JSON_UNESCAPED_UNICODE) ?: '[]');
        $stmt->bindValue(':cc', $cacheCleared, PDO::PARAM_BOOL);
        $stmt->bindValue(':uuid', $runUuid);
        $stmt->execute();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findReindexRunByUuid(string $runUuid, bool $includeDocIds = true): ?array
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $runUuid)) {
            return null;
        }
        $stmt = $this->pdo->prepare(
            "SELECT r.*, a.full_name AS triggered_by_name, a.email AS triggered_by_email
             FROM rag_reindex_runs r
             LEFT JOIN accounts a ON a.id = r.triggered_by
             WHERE r.run_uuid = CAST(:uuid AS uuid)
             LIMIT 1"
        );
        $stmt->execute([':uuid' => $runUuid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $this->mapReindexRunRow($row, $includeDocIds) : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getActiveReindexRun(): ?array
    {
        $row = $this->pdo->query(
            "SELECT r.*, a.full_name AS triggered_by_name, a.email AS triggered_by_email
             FROM rag_reindex_runs r
             LEFT JOIN accounts a ON a.id = r.triggered_by
             WHERE r.status IN ('queued', 'running')
             ORDER BY r.created_at DESC
             LIMIT 1"
        )->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $this->mapReindexRunRow($row, false) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listRecentReindexRuns(int $limit = 5): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT r.*, a.full_name AS triggered_by_name, a.email AS triggered_by_email
             FROM rag_reindex_runs r
             LEFT JOIN accounts a ON a.id = r.triggered_by
             ORDER BY r.created_at DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':lim', max(1, min(20, $limit)), PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
        return array_map(fn(array $r): array => $this->mapReindexRunRow($r, false), $rows);
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, mixed>
     */
    private function mapReindexRunRow(array $r, bool $includeDocIds): array
    {
        $total = (int)($r['total_docs'] ?? 0);
        $processed = (int)($r['processed_docs'] ?? 0);
        $progress = $total > 0 ? min(100, (int)round(($processed / $total) * 100)) : ((string)($r['status'] ?? '') === 'completed' ? 100 : 0);
        $item = [
            'id' => (int)($r['id'] ?? 0),
            'runUuid' => (string)($r['run_uuid'] ?? ''),
            'mode' => (string)($r['mode'] ?? 'mismatched_only'),
            'status' => (string)($r['status'] ?? 'queued'),
            'targetEmbeddingModel' => (string)($r['target_embedding_model'] ?? ''),
            'targetEmbeddingDim' => isset($r['target_embedding_dim']) && $r['target_embedding_dim'] !== null ? (int)$r['target_embedding_dim'] : null,
            'totalDocs' => $total,
            'processedDocs' => $processed,
            'succeededDocs' => (int)($r['succeeded_docs'] ?? 0),
            'failedDocs' => (int)($r['failed_docs'] ?? 0),
            'skippedDocs' => (int)($r['skipped_docs'] ?? 0),
            'progressPercent' => $progress,
            'errors' => DatabaseConnection::decodeJson($r['errors_json'] ?? '[]', []),
            'cacheCleared' => (bool)($r['cache_cleared'] ?? false),
            'triggeredBy' => $r['triggered_by'] ?? null,
            'triggeredByName' => $r['triggered_by_name'] ?? null,
            'triggeredByEmail' => $r['triggered_by_email'] ?? null,
            'startedAt' => $r['started_at'] ?? null,
            'finishedAt' => $r['finished_at'] ?? null,
            'heartbeatAt' => $r['heartbeat_at'] ?? null,
            'createdAt' => $r['created_at'] ?? null,
        ];
        if ($includeDocIds) {
            $item['docIds'] = DatabaseConnection::decodeJson($r['doc_ids_json'] ?? '[]', []);
        }
        return $item;
    }
}
