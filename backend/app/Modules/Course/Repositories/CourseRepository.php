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
        $clauses = ["m.trang_thai = 'published'", "k.trang_thai = 'published'"];
        if ($courseId !== null && $courseId !== '') {
            $params[':course_id'] = $courseId;
            $clauses[] = 'm.ma_khoa = :course_id';
        }
        $where = 'WHERE ' . implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT m.ma_mon, m.ma_khoa, m.ten_mon, m.thu_tu, m.he_so_diem, m.la_mon_bat_buoc
             FROM mon_hoc m
             JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             {$where}
             ORDER BY m.thu_tu ASC, m.ma_mon ASC"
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
        $clauses = ["c.trang_thai = 'published'", "m.trang_thai = 'published'", "k.trang_thai = 'published'"];
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subject_id'] = $subjectId;
            $clauses[] = 'c.ma_mon = :subject_id';
        }
        if ($grade !== null) {
            $params[':grade'] = $grade;
            $clauses[] = '(c.khoi_lop IS NULL OR c.khoi_lop = :grade)';
        }
        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT c.ma_chu_de, c.ma_mon, c.ten_chu_de, c.la_trong_tam, c.ma_chu_de_cha, c.khoi_lop, c.thu_tu, c.trang_thai
             FROM chu_de c
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             WHERE {$whereSql}
             ORDER BY c.ma_mon ASC, c.thu_tu ASC, c.ma_chu_de ASC"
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
