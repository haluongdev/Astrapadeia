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
     * @return array<int, array<string, mixed>>
     */
    public function listRagDocuments(): array
    {
        $stmt = $this->pdo->query(
            'SELECT ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                    nguon, giay_phep, loai_tep, duong_dan_tep, trang_thai, da_duyet,
                    so_doan, lan_lap_chi_muc_cuoi, created_at, updated_at, rag_version, rag_job_state, rag_job_at, rag_checksum
             FROM tai_lieu_tri_thuc
             ORDER BY updated_at DESC, ma_tai_lieu ASC'
        );
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['da_duyet'] = (bool)($r['da_duyet'] ?? false);
            $r['so_doan'] = (int)($r['so_doan'] ?? 0);
            $r['khoi_lop'] = $r['khoi_lop'] !== null ? (int)$r['khoi_lop'] : null;
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findRagDocument(string $docId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                    nguon, giay_phep, loai_tep, duong_dan_tep, trang_thai, da_duyet,
                    so_doan, lan_lap_chi_muc_cuoi, rag_version, rag_job_state, rag_job_at, rag_checksum
             FROM tai_lieu_tri_thuc
             WHERE ma_tai_lieu = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $docId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function upsertRagDocument(string $docId, array $data, ?string $actorId = null): array
    {
        $status = (string)($data['trang_thai'] ?? 'draft');
        $approved = $status === 'approved';
        $stmt = $this->pdo->prepare(
            "INSERT INTO tai_lieu_tri_thuc (
               ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
               nguon, giay_phep, loai_tep, duong_dan_tep, trang_thai, da_duyet,
               nguoi_duyet, duyet_luc, created_by, updated_at
             )
             VALUES (
               :id, :title, :content, :topic, :subj, :grade,
               :src, :lic, :ftype, :fpath, :status, :approved,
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
               nguoi_duyet = CASE WHEN EXCLUDED.da_duyet THEN CAST(:actor AS uuid) ELSE tai_lieu_tri_thuc.nguoi_duyet END,
               duyet_luc = CASE WHEN EXCLUDED.da_duyet THEN COALESCE(tai_lieu_tri_thuc.duyet_luc, NOW()) ELSE tai_lieu_tri_thuc.duyet_luc END,
               thu_hoi_luc = CASE WHEN EXCLUDED.trang_thai = 'revoked' THEN NOW() ELSE NULL END,
               updated_at = NOW()
             RETURNING ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
                       nguon, giay_phep, loai_tep, duong_dan_tep, trang_thai, da_duyet, so_doan, lan_lap_chi_muc_cuoi"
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
        return $row ?: null;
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
             VALUES (:id, :idx, :txt, :len, 'pg-tsvector-fallback', to_tsvector('simple', :txt), :version)"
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
                    c.ma_chu_de, c.ten_chu_de, c.ma_mon, m.ten_mon
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN mon_hoc m ON m.ma_mon = c.ma_mon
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
}
