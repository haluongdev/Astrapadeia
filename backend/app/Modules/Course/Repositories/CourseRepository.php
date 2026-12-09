<?php

declare(strict_types=1);

namespace Scholyx\Modules\Course\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class CourseRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listCourses(?int $grade = null): array
    {
        $params = [];
        $where = "WHERE trang_thai = 'published'";
        if ($grade !== null) {
            $params[':grade'] = $grade;
            $where .= ' AND (khoi_lop IS NULL OR khoi_lop = :grade)';
        }
        $stmt = $this->pdo->prepare(
            "SELECT ma_khoa, ten_khoa, khoi_lop, trang_thai, mo_ta, thu_tu
             FROM khoa_on_luyen
             {$where}
             ORDER BY thu_tu ASC, ma_khoa ASC"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['khoi_lop'] = $r['khoi_lop'] === null ? null : (int)$r['khoi_lop'];
            $r['thu_tu'] = (int)$r['thu_tu'];
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCourseById(string $courseId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_khoa, ten_khoa, khoi_lop, trang_thai, mo_ta, thu_tu
             FROM khoa_on_luyen
             WHERE ma_khoa = :id'
        );
        $stmt->execute([':id' => $courseId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['khoi_lop'] = $row['khoi_lop'] === null ? null : (int)$row['khoi_lop'];
        $row['thu_tu'] = (int)$row['thu_tu'];
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSubjects(?string $courseId = null): array
    {
        $params = [];
        $where = '';
        if ($courseId !== null && $courseId !== '') {
            $params[':course_id'] = $courseId;
            $where = 'WHERE ma_khoa = :course_id';
        }
        $stmt = $this->pdo->prepare(
            "SELECT ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc
             FROM mon_hoc
             {$where}
             ORDER BY thu_tu ASC, ma_mon ASC"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['thu_tu'] = (int)$r['thu_tu'];
            $r['la_mon_bat_buoc'] = (bool)$r['la_mon_bat_buoc'];
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listTopics(?string $subjectId = null, ?int $grade = null): array
    {
        $params = [];
        $clauses = ["trang_thai = 'published'"];
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subject_id'] = $subjectId;
            $clauses[] = 'ma_mon = :subject_id';
        }
        if ($grade !== null) {
            $params[':grade'] = $grade;
            $clauses[] = '(khoi_lop IS NULL OR khoi_lop = :grade)';
        }
        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT ma_chu_de, ma_mon, ten_chu_de, la_trong_tam, ma_chu_de_cha, khoi_lop, thu_tu, trang_thai
             FROM chu_de
             WHERE {$whereSql}
             ORDER BY ma_mon ASC, thu_tu ASC, ma_chu_de ASC"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['la_trong_tam'] = (bool)$r['la_trong_tam'];
            $r['khoi_lop'] = $r['khoi_lop'] === null ? null : (int)$r['khoi_lop'];
            $r['thu_tu'] = (int)$r['thu_tu'];
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listEnrollmentsByAccount(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_dang_ky, ma_tai_khoan, ma_khoa, ngay_dang_ky, trang_thai, ngay_het_han
             FROM dang_ky_khoa_hoc
             WHERE ma_tai_khoan = :acc_id
               AND trang_thai = 'active'
               AND (ngay_het_han IS NULL OR ngay_het_han > NOW())
             ORDER BY ngay_dang_ky DESC"
        );
        $stmt->execute([':acc_id' => $accountId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['ngay_dang_ky'] = DatabaseConnection::toIso8601((string)$r['ngay_dang_ky']) ?? (string)$r['ngay_dang_ky'];
            if ($r['ngay_het_han'] !== null) {
                $r['ngay_het_han'] = DatabaseConnection::toIso8601((string)$r['ngay_het_han']);
            }
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<string, mixed>
     */
    public function enrollCourse(string $accountId, string $courseId): array
    {
        $exStmt = $this->pdo->prepare(
            "SELECT ma_dang_ky, ma_tai_khoan, ma_khoa, ngay_dang_ky, trang_thai, ngay_het_han
             FROM dang_ky_khoa_hoc
             WHERE ma_tai_khoan = :acc_id AND ma_khoa = :course_id AND trang_thai = 'active'
             LIMIT 1"
        );
        $exStmt->execute([
            ':acc_id' => $accountId,
            ':course_id' => $courseId,
        ]);
        $existing = $exStmt->fetch(PDO::FETCH_ASSOC);
        if ($existing) {
            $existing['ngay_dang_ky'] = DatabaseConnection::toIso8601((string)$existing['ngay_dang_ky']) ?? (string)$existing['ngay_dang_ky'];
            return $existing;
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $maDangKy = sprintf('DK_%s_%s_%d', $courseId, substr($accountId, 0, 8), $nowMs);
        $insStmt = $this->pdo->prepare(
            "INSERT INTO dang_ky_khoa_hoc (ma_dang_ky, ma_tai_khoan, ma_khoa, trang_thai)
             VALUES (:id, :acc_id, :course_id, 'active')
             RETURNING ma_dang_ky, ma_tai_khoan, ma_khoa, ngay_dang_ky, trang_thai, ngay_het_han"
        );
        $insStmt->execute([
            ':id' => $maDangKy,
            ':acc_id' => $accountId,
            ':course_id' => $courseId,
        ]);
        $row = $insStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        if (isset($row['ngay_dang_ky'])) {
            $row['ngay_dang_ky'] = DatabaseConnection::toIso8601((string)$row['ngay_dang_ky']) ?? (string)$row['ngay_dang_ky'];
        }
        return $row;
    }
}
