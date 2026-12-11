<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * CmsRepository — Persistence for `cms_documents` and synchronization with domain tables
 * (`bai_giang`, `cau_hoi`, `de_thi`, `tai_lieu_tri_thuc`).
 */
final class CmsRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<int, array{id: string, payload: array<string, mixed>, updated_at: mixed}>
     */
    public function listByKind(string $kind, int $limit = 500): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT content_id AS id, payload, updated_at
             FROM public.cms_documents
             WHERE kind = :kind
             ORDER BY updated_at DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':kind', $kind);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map(static function (array $r): array {
            $payload = DatabaseConnection::decodeJson($r['payload'] ?? '{}', []);
            return [
                'id' => (string)$r['id'],
                'payload' => is_array($payload) ? $payload : [],
                'updated_at' => $r['updated_at'],
            ];
        }, $rows);
    }

    public function upsertDocument(string $kind, string $id, string $payloadJson, string $actorId): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO public.cms_documents(kind, content_id, payload, updated_by)
             VALUES (:kind, :id, CAST(:payload AS jsonb), :actor)
             ON CONFLICT (kind, content_id) DO UPDATE SET
               payload = EXCLUDED.payload,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()'
        );
        $stmt->execute([
            ':kind' => $kind,
            ':id' => $id,
            ':payload' => $payloadJson,
            ':actor' => $actorId,
        ]);
    }

    public function deleteDocument(string $kind, string $id): int
    {
        $stmt = $this->pdo->prepare('DELETE FROM public.cms_documents WHERE kind = :kind AND content_id = :id');
        $stmt->execute([':kind' => $kind, ':id' => $id]);
        $deleted = $stmt->rowCount();

        if ($kind === 'lessons') {
            $arch = $this->pdo->prepare("UPDATE bai_giang SET trang_thai = 'archived' WHERE ma_bai_giang = :id");
            $arch->execute([':id' => $id]);
        } elseif ($kind === 'questions') {
            $arch = $this->pdo->prepare("UPDATE cau_hoi SET trang_thai = 'archived' WHERE ma_cau_hoi = :id");
            $arch->execute([':id' => $id]);
        } elseif ($kind === 'exams') {
            $arch = $this->pdo->prepare("UPDATE de_thi SET trang_thai = 'archived' WHERE ma_de = :id");
            $arch->execute([':id' => $id]);
        } elseif ($kind === 'rag') {
            $arch = $this->pdo->prepare("UPDATE tai_lieu_tri_thuc SET trang_thai = 'archived', da_duyet = false WHERE ma_tai_lieu = :id");
            $arch->execute([':id' => $id]);
        }

        return $deleted;
    }

    /**
     * @param array<string, mixed> $doc
     */
    public function syncToDomainTables(string $kind, string $id, array $doc, string $actorId): void
    {
        if ($kind === 'lessons') {
            $rawTopic = isset($doc['chapterId'])
                ? (string)$doc['chapterId']
                : (isset($doc['ma_chu_de']) ? (string)$doc['ma_chu_de'] : null);
            $maChuDe = $this->resolveTopicId($rawTopic);
            $tieuDe = trim((string)($doc['title'] ?? $doc['tieu_de'] ?? $id));
            $noiDung = (string)($doc['content'] ?? $doc['noi_dung'] ?? '');
            $status = (string)($doc['status'] ?? '');
            $trangThai = in_array($status, ['draft', 'published', 'archived'], true) ? $status : 'published';
            $tier = (string)($doc['accessTier'] ?? '');
            $mucTruyCap = in_array($tier, ['public', 'free', 'vip'], true) ? $tier : 'free';
            $attachments = [];
            if (!empty($doc['videoUrl']) || !empty($doc['videoWatchUrl']) || !empty($doc['playlistUrl'])) {
                $attachments[] = array_filter([
                    'type' => 'video',
                    'title' => $doc['videoTitle'] ?? $tieuDe,
                    'embedUrl' => $doc['videoUrl'] ?? null,
                    'url' => $doc['videoWatchUrl'] ?? $doc['videoUrl'] ?? null,
                    'playlistUrl' => $doc['playlistUrl'] ?? null,
                    'channel' => $doc['videoChannel'] ?? null,
                    'sourceDoc' => $doc['sourceDocument'] ?? null,
                ], static fn($v): bool => $v !== null && $v !== '');
            }
            if (!empty($doc['keyFormulas']) && is_array($doc['keyFormulas'])) {
                $attachments[] = [
                    'type' => 'formulas',
                    'items' => array_values(array_map('strval', $doc['keyFormulas'])),
                ];
            }
            $tepDinhKemJson = $attachments !== []
                ? json_encode($attachments, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
                : null;

            $stmt = $this->pdo->prepare(
                'INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, tep_dinh_kem, created_by)
                 VALUES (:id, :topic, :title, :content, :status, :tier, COALESCE(CAST(:attachments AS jsonb), \'[]\'::jsonb), :actor)
                 ON CONFLICT (ma_bai_giang) DO UPDATE SET
                   ma_chu_de = EXCLUDED.ma_chu_de,
                   tieu_de = EXCLUDED.tieu_de,
                   noi_dung = EXCLUDED.noi_dung,
                   trang_thai = EXCLUDED.trang_thai,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   tep_dinh_kem = CASE
                     WHEN CAST(:attachments AS jsonb) IS NOT NULL THEN EXCLUDED.tep_dinh_kem
                     ELSE bai_giang.tep_dinh_kem
                   END,
                   updated_at = NOW()'
            );
            $stmt->execute([
                ':id' => $id,
                ':topic' => $maChuDe,
                ':title' => $tieuDe,
                ':content' => $noiDung,
                ':status' => $trangThai,
                ':tier' => $mucTruyCap,
                ':attachments' => $tepDinhKemJson,
                ':actor' => $actorId,
            ]);
            return;
        }

        if ($kind === 'rag') {
            $tenTaiLieu = trim((string)($doc['title'] ?? $doc['ten_tai_lieu'] ?? $id));
            $noiDung = (string)($doc['contentSnippet'] ?? $doc['content'] ?? $doc['noi_dung'] ?? '');
            $rawSubject = isset($doc['subjectId'])
                ? (string)$doc['subjectId']
                : (isset($doc['ma_mon']) ? (string)$doc['ma_mon'] : null);
            $maMon = $this->resolveSubjectId($rawSubject);
            $approved = ($doc['status'] ?? null) === 'approved' || ($doc['da_duyet'] ?? null) === true;
            $trangThai = $approved ? 'approved' : (($doc['status'] ?? null) === 'revoked' ? 'revoked' : 'draft');

            $stmt = $this->pdo->prepare(
                'INSERT INTO tai_lieu_tri_thuc (
                   ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, nguon, giay_phep, trang_thai, da_duyet, created_by
                 )
                 VALUES (:id, :title, :content, :subject, :source, :license, :status, CAST(:approved AS boolean), :actor)
                 ON CONFLICT (ma_tai_lieu) DO UPDATE SET
                   ten_tai_lieu = EXCLUDED.ten_tai_lieu,
                   noi_dung = EXCLUDED.noi_dung,
                   ma_mon = EXCLUDED.ma_mon,
                   trang_thai = EXCLUDED.trang_thai,
                   da_duyet = EXCLUDED.da_duyet,
                   updated_at = NOW()'
            );
            $stmt->execute([
                ':id' => $id,
                ':title' => $tenTaiLieu,
                ':content' => $noiDung,
                ':subject' => $maMon,
                ':source' => $doc['source'] ?? null,
                ':license' => $doc['license'] ?? null,
                ':status' => $trangThai,
                ':approved' => $approved ? 'true' : 'false',
                ':actor' => $actorId,
            ]);
            return;
        }

        if ($kind === 'exams') {
            $rawSubject = isset($doc['subjectId'])
                ? (string)$doc['subjectId']
                : (isset($doc['ma_mon']) ? (string)$doc['ma_mon'] : null);
            $maMon = $this->resolveSubjectId($rawSubject);
            $tieuDe = trim((string)($doc['title'] ?? $doc['tieu_de'] ?? $id));
            $thoiGian = max(5, (int)($doc['durationMinutes'] ?? $doc['thoi_gian_phut'] ?? 50));
            $status = (string)($doc['status'] ?? '');
            $trangThai = in_array($status, ['draft', 'published', 'archived'], true) ? $status : 'published';
            $tier = (string)($doc['accessTier'] ?? '');
            $mucTruyCap = in_array($tier, ['public', 'free', 'vip'], true) ? $tier : 'free';

            $stmt = $this->pdo->prepare(
                "INSERT INTO de_thi (
                   ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, created_by
                 )
                 VALUES (:id, :subject, :title, 'thi_thu', :duration, :status, :tier, :actor)
                 ON CONFLICT (ma_de) DO UPDATE SET
                   ma_mon = EXCLUDED.ma_mon,
                   tieu_de = EXCLUDED.tieu_de,
                   thoi_gian_phut = EXCLUDED.thoi_gian_phut,
                   trang_thai = EXCLUDED.trang_thai,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   updated_at = NOW()"
            );
            $stmt->execute([
                ':id' => $id,
                ':subject' => $maMon,
                ':title' => $tieuDe,
                ':duration' => $thoiGian,
                ':status' => $trangThai,
                ':tier' => $mucTruyCap,
                ':actor' => $actorId,
            ]);
        }
    }

    private function resolveTopicId(?string $rawTopicId): string
    {
        if ($rawTopicId !== null && $rawTopicId !== '') {
            $check = $this->pdo->prepare('SELECT ma_chu_de FROM chu_de WHERE ma_chu_de = :id LIMIT 1');
            $check->execute([':id' => $rawTopicId]);
            $found = $check->fetchColumn();
            if (is_string($found) && $found !== '') {
                return $found;
            }
        }
        $fallback = $this->pdo->query('SELECT ma_chu_de FROM chu_de ORDER BY thu_tu ASC LIMIT 1');
        $first = $fallback ? $fallback->fetchColumn() : false;
        return is_string($first) && $first !== '' ? $first : 'TOAN_KSHS';
    }

    private function resolveSubjectId(?string $rawSubjectId): string
    {
        $map = [
            'toan' => 'TOAN',
            'ly' => 'VAT_LI',
            'vat_ly' => 'VAT_LI',
            'hoa' => 'HOA_HOC',
            'hoa_hoc' => 'HOA_HOC',
            'sinh' => 'SINH_HOC',
            'sinh_hoc' => 'SINH_HOC',
            'su' => 'LICH_SU',
            'lich_su' => 'LICH_SU',
            'dia' => 'DIA_LI',
            'dia_li' => 'DIA_LI',
            'anh' => 'TIENG_ANH',
            'tieng_anh' => 'TIENG_ANH',
        ];
        $candidate = 'TOAN';
        if ($rawSubjectId !== null && $rawSubjectId !== '') {
            $lower = strtolower($rawSubjectId);
            $candidate = $map[$lower] ?? strtoupper($rawSubjectId);
        }
        $check = $this->pdo->prepare('SELECT ma_mon FROM mon_hoc WHERE ma_mon = :id LIMIT 1');
        $check->execute([':id' => $candidate]);
        $found = $check->fetchColumn();
        return is_string($found) && $found !== '' ? $found : 'TOAN';
    }
}
