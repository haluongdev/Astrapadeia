<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;

/**
 * VipEntitlementService — Nguồn sự thật duy nhất (Single Source of Truth) về quyền VIP/PRE.
 *
 * Mọi phân hệ (Auth/Profile, Bài giảng, Luyện tập, Đề thi, AI Tutor, Lộ trình cá nhân hóa,
 * Thanh toán Demo và Webhook) đều kiểm tra quyền VIP qua bảng `dang_ky_pre`
 * (`trang_thai = 'active' AND ngay_het_han > NOW()`).
 */
final class VipEntitlementService
{
    /**
     * Ánh xạ mã gói giao diện Demo sang mã gói chuẩn trong bảng `goi_pre`.
     *
     * @var array<string, string>
     */
    public const LEGACY_DEMO_PLAN_MAP = [
        'plan-comet' => 'PRE_30',
        'plan-galaxy' => 'PRE_90',
        'plan-cosmos' => 'PRE_365',
    ];

    public const VALID_SOURCES = ['thanh_toan', 'cap_tay', 'dung_thu', 'khuyen_mai'];

    public static function isSimulationEnabled(): bool
    {
        return (bool) config('services.payment.simulation_enabled', true);
    }

    public static function hasAnyRealProviderConfigured(): bool
    {
        $payos = trim((string) config('services.payment.payos.checksum_key', ''));
        $vnpay = trim((string) config('services.payment.vnpay.hash_secret', ''));
        $momo = trim((string) config('services.payment.momo.secret_key', ''));
        $shared = trim((string) config('services.payment.webhook_secret', ''));

        return $payos !== '' || $vnpay !== '' || $momo !== '' || $shared !== '';
    }

    /**
     * Trạng thái cấu hình vận hành cổng thanh toán (chỉ đọc, không lộ khóa bí mật).
     *
     * @return array{
     *   mode: 'simulation'|'production',
     *   configuredMode: string,
     *   simulationEnabled: bool,
     *   salesEnabled: bool,
     *   providerConfigured: bool,
     *   providers: array{payos: bool, vnpay: bool, momo: bool}
     * }
     */
    public static function paymentRuntimeStatus(PDO $pdo): array
    {
        $simEnabled = self::isSimulationEnabled();
        return [
            'mode' => $simEnabled ? 'simulation' : 'production',
            'configuredMode' => (string) config('services.payment.mode', 'simulation'),
            'simulationEnabled' => $simEnabled,
            'salesEnabled' => StudentBillingService::isVipSalesEnabled($pdo),
            'providerConfigured' => self::hasAnyRealProviderConfigured(),
            'providers' => [
                'payos' => trim((string) config('services.payment.payos.checksum_key', '')) !== '',
                'vnpay' => trim((string) config('services.payment.vnpay.hash_secret', '')) !== '',
                'momo' => trim((string) config('services.payment.momo.secret_key', '')) !== '',
            ],
        ];
    }

    /**
     * Đồng bộ chuyển các thuê bao PRE đã quá hạn (`trang_thai = 'active' AND ngay_het_han <= NOW()`) sang `'expired'`.
     * Dùng cho Scheduled Job `scholyx:vip-expire-due` (chạy định kỳ mỗi 5 phút).
     *
     * @return array{dryRun: bool, dueCount: int, expiredCount: int, expiredIds: array<int, string>, checkedAt: string}
     */
    public static function expireDueSubscriptions(PDO $pdo, bool $dryRun = false): array
    {
        if ($dryRun) {
            $stmt = $pdo->query(
                "SELECT ma_dang_ky
                 FROM dang_ky_pre
                 WHERE trang_thai = 'active'
                   AND ngay_het_han <= NOW()
                 ORDER BY ngay_het_han ASC"
            );
            $ids = $stmt ? array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)) : [];
            return [
                'dryRun' => true,
                'dueCount' => count($ids),
                'expiredCount' => 0,
                'expiredIds' => $ids,
                'checkedAt' => gmdate('Y-m-d\TH:i:s.000\Z'),
            ];
        }

        $stmt = $pdo->query(
            "UPDATE dang_ky_pre
             SET trang_thai = 'expired'
             WHERE trang_thai = 'active'
               AND ngay_het_han <= NOW()
             RETURNING ma_dang_ky"
        );
        $ids = $stmt ? array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)) : [];

        return [
            'dryRun' => false,
            'dueCount' => count($ids),
            'expiredCount' => count($ids),
            'expiredIds' => $ids,
            'checkedAt' => gmdate('Y-m-d\TH:i:s.000\Z'),
        ];
    }

    /**
     * Chuẩn hóa mã gói từ client (`plan-comet`, `PRE_30`, hoặc UUID `goi_pre.id`) thành dòng `goi_pre`.
     *
     * @return array{id: string, ma_goi: string, ten_goi: string, so_ngay: int, gia_vnd: int, dang_ban: bool}|null
     */
    public static function resolvePlan(PDO $pdo, string $planCodeOrId, bool $requireActiveForSale = true): ?array
    {
        $raw = trim($planCodeOrId);
        if ($raw === '') {
            return null;
        }

        $mappedCode = self::LEGACY_DEMO_PLAN_MAP[$raw] ?? $raw;
        $saleClause = $requireActiveForSale ? 'AND dang_ban = true' : '';

        if (ScholyxFormat::matches($mappedCode, ScholyxFormat::UUID)) {
            $stmt = $pdo->prepare(
                "SELECT id::text AS id, ma_goi, ten_goi, so_ngay, gia_vnd, dang_ban
                 FROM goi_pre
                 WHERE id = CAST(:id AS uuid) {$saleClause}
                 LIMIT 1"
            );
            $stmt->execute([':id' => $mappedCode]);
        } else {
            $stmt = $pdo->prepare(
                "SELECT id::text AS id, ma_goi, ten_goi, so_ngay, gia_vnd, dang_ban
                 FROM goi_pre
                 WHERE ma_goi = :code {$saleClause}
                 LIMIT 1"
            );
            $stmt->execute([':code' => $mappedCode]);
        }

        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }

        return [
            'id' => (string) $row['id'],
            'ma_goi' => (string) $row['ma_goi'],
            'ten_goi' => (string) $row['ten_goi'],
            'so_ngay' => max(1, (int) $row['so_ngay']),
            'gia_vnd' => max(0, (int) $row['gia_vnd']),
            'dang_ban' => (bool) $row['dang_ban'],
        ];
    }

    /**
     * Truy vấn quyền VIP đang còn hiệu lực của tài khoản từ bảng `dang_ky_pre`.
     *
     * @return array{
     *   active: bool,
     *   vipTier: 'vip',
     *   vipExpiresAt: string,
     *   subscriptionId: string,
     *   planCode: string,
     *   planName: string,
     *   source: string,
     *   clientReference: string|null
     * }|null
     */
    public static function getActiveEntitlement(PDO $pdo, string $accountId): ?array
    {
        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            return null;
        }

        $stmt = $pdo->prepare(
            "SELECT
               dk.ma_dang_ky,
               dk.ma_goi,
               dk.ngay_het_han,
               dk.nguon_kich_hoat,
               COALESCE(p.ten_goi, dk.ma_goi) AS ten_goi,
               (
                 SELECT gd.ma_tham_chieu_client
                 FROM giao_dich gd
                 WHERE gd.ma_dang_ky = dk.ma_dang_ky
                   AND gd.ma_tham_chieu_client IS NOT NULL
                 ORDER BY gd.completed_at DESC NULLS LAST, gd.created_at DESC
                 LIMIT 1
               ) AS client_reference
             FROM dang_ky_pre dk
             LEFT JOIN goi_pre p ON p.ma_goi = dk.ma_goi
             WHERE dk.ma_tai_khoan = CAST(:acc AS uuid)
               AND dk.trang_thai = 'active'
               AND dk.ngay_het_han > NOW()
             ORDER BY dk.ngay_het_han DESC
             LIMIT 1"
        );
        $stmt->execute([':acc' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row || empty($row['ngay_het_han'])) {
            return null;
        }

        $expiresTs = strtotime((string) $row['ngay_het_han']);
        if ($expiresTs === false || $expiresTs <= time()) {
            return null;
        }

        return [
            'active' => true,
            'vipTier' => 'vip',
            'vipExpiresAt' => gmdate('Y-m-d\TH:i:s.000\Z', $expiresTs),
            'subscriptionId' => (string) $row['ma_dang_ky'],
            'planCode' => (string) $row['ma_goi'],
            'planName' => (string) $row['ten_goi'],
            'source' => (string) $row['nguon_kich_hoat'],
            'clientReference' => isset($row['client_reference']) && $row['client_reference'] !== ''
                ? (string) $row['client_reference']
                : null,
        ];
    }

    public static function hasActiveVip(PDO $pdo, string $accountId): bool
    {
        return self::getActiveEntitlement($pdo, $accountId) !== null;
    }

    /**
     * Trả cặp trường chuẩn hóa để nhúng vào `/api/auth/me`, `/api/auth/login` và `/api/profile`.
     *
     * @return array{vipTier: 'free'|'vip', vipExpiresAt: string|null}
     */
    public static function userVipSummary(PDO $pdo, string $accountId, string $role = 'student'): array
    {
        if ($role !== 'student') {
            return ['vipTier' => 'free', 'vipExpiresAt' => null];
        }
        $ent = self::getActiveEntitlement($pdo, $accountId);
        if ($ent === null) {
            return ['vipTier' => 'free', 'vipExpiresAt' => null];
        }
        return [
            'vipTier' => 'vip',
            'vipExpiresAt' => $ent['vipExpiresAt'],
        ];
    }

    /**
     * Kích hoạt mới hoặc gia hạn cộng dồn kỳ hạn VIP trong `dang_ky_pre`.
     *
     * Đảm bảo khóa tuần tự theo tài khoản và luôn duy trì duy nhất 1 bản ghi `trang_thai = 'active'`
     * còn hạn cho tài khoản (khi gia hạn sẽ cộng dồn `ngay_het_han` trực tiếp, tránh trùng 2 bản ghi active song song).
     *
     * @return array{ma_dang_ky: string, ma_goi: string, ngay_bat_dau: string, ngay_het_han: string, expiresAt: string, isRenewal: bool}
     */
    public static function activateOrExtendSubscription(
        PDO $pdo,
        string $accountId,
        string $maGoi,
        int $durationDays,
        string $source = 'dung_thu',
        ?string $paymentRef = null
    ): array {
        if (!in_array($source, self::VALID_SOURCES, true)) {
            throw new BadRequestException('Nguồn kích hoạt gói PRE không hợp lệ');
        }
        if ($durationDays < 1 || $durationDays > 3650) {
            throw new BadRequestException('Thời hạn gói PRE không hợp lệ');
        }

        // Khóa tuần tự theo account giống PaymentWebhookService (namespace 20261203)
        UnitOfWork::acquireAdvisoryLock($pdo, 20261203, UnitOfWork::hashUuidToInt($accountId));

        // Đánh dấu expired các bản ghi active cũ đã quá hạn
        $pdo->prepare(
            "UPDATE dang_ky_pre
             SET trang_thai = 'expired'
             WHERE ma_tai_khoan = CAST(:acc AS uuid)
               AND trang_thai = 'active'
               AND ngay_het_han <= NOW()"
        )->execute([':acc' => $accountId]);

        // Tìm bản ghi active còn hạn (nếu có nhiều hơn 1 bản ghi lịch sử, giữ bản ghi có hạn xa nhất)
        $activeStmt = $pdo->prepare(
            "SELECT ma_dang_ky, ngay_bat_dau, ngay_het_han
             FROM dang_ky_pre
             WHERE ma_tai_khoan = CAST(:acc AS uuid)
               AND trang_thai = 'active'
               AND ngay_het_han > NOW()
             ORDER BY ngay_het_han DESC
             FOR UPDATE"
        );
        $activeStmt->execute([':acc' => $accountId]);
        $activeRows = $activeStmt->fetchAll(PDO::FETCH_ASSOC);

        if (count($activeRows) > 0) {
            $primaryId = (string) $activeRows[0]['ma_dang_ky'];

            // Nếu trước đó có > 1 bản ghi active song song (từ dữ liệu cũ), đóng các bản ghi phụ
            if (count($activeRows) > 1) {
                $pdo->prepare(
                    "UPDATE dang_ky_pre
                     SET trang_thai = 'expired'
                     WHERE ma_tai_khoan = CAST(:acc AS uuid)
                       AND trang_thai = 'active'
                       AND ma_dang_ky <> :primary_id"
                )->execute([':acc' => $accountId, ':primary_id' => $primaryId]);
            }

            $upd = $pdo->prepare(
                "UPDATE dang_ky_pre
                 SET ma_goi = :goi,
                     ngay_het_han = ngay_het_han + make_interval(days => CAST(:days AS int)),
                     nguon_kich_hoat = CASE WHEN :source = 'thanh_toan' THEN 'thanh_toan' ELSE nguon_kich_hoat END,
                     ma_thanh_toan = COALESCE(:pay_ref, ma_thanh_toan)
                 WHERE ma_dang_ky = :id
                 RETURNING ma_dang_ky, ma_goi, ngay_bat_dau, ngay_het_han"
            );
            $upd->execute([
                ':goi' => $maGoi,
                ':days' => $durationDays,
                ':source' => $source,
                ':pay_ref' => $paymentRef,
                ':id' => $primaryId,
            ]);
            $row = $upd->fetch(PDO::FETCH_ASSOC) ?: [];
            $expiresTs = strtotime((string) ($row['ngay_het_han'] ?? 'now')) ?: time();

            return [
                'ma_dang_ky' => (string) $row['ma_dang_ky'],
                'ma_goi' => (string) $row['ma_goi'],
                'ngay_bat_dau' => (string) $row['ngay_bat_dau'],
                'ngay_het_han' => (string) $row['ngay_het_han'],
                'expiresAt' => gmdate('Y-m-d\TH:i:s.000\Z', $expiresTs),
                'isRenewal' => true,
            ];
        }

        $maDangKy = 'SUB_' . strtoupper(bin2hex(random_bytes(6)));
        $ins = $pdo->prepare(
            "INSERT INTO dang_ky_pre (
               ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_thanh_toan
             )
             VALUES (
               :id, CAST(:acc AS uuid), :goi, NOW(), NOW() + make_interval(days => CAST(:days AS int)),
               'active', :source, :pay_ref
             )
             RETURNING ma_dang_ky, ma_goi, ngay_bat_dau, ngay_het_han"
        );
        $ins->execute([
            ':id' => $maDangKy,
            ':acc' => $accountId,
            ':goi' => $maGoi,
            ':days' => $durationDays,
            ':source' => $source,
            ':pay_ref' => $paymentRef,
        ]);
        $row = $ins->fetch(PDO::FETCH_ASSOC) ?: [];
        $expiresTs = strtotime((string) ($row['ngay_het_han'] ?? 'now')) ?: time();

        return [
            'ma_dang_ky' => (string) $row['ma_dang_ky'],
            'ma_goi' => (string) $row['ma_goi'],
            'ngay_bat_dau' => (string) $row['ngay_bat_dau'],
            'ngay_het_han' => (string) $row['ngay_het_han'],
            'expiresAt' => gmdate('Y-m-d\TH:i:s.000\Z', $expiresTs),
            'isRenewal' => false,
        ];
    }
}
