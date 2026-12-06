<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class QuotaTest extends TestCaseHelper
{
    private array $freeUser;
    private array $vipUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freeUser = $this->createAuthenticatedUser(['student']);
        $this->vipUser = $this->createAuthenticatedUser(['student']);

        $pdo = DatabaseConnection::getInstance();
        $goiRow = $pdo->query('SELECT ma_goi FROM goi_pre LIMIT 1')->fetch(\PDO::FETCH_ASSOC);
        $maGoi = $goiRow['ma_goi'] ?? 'PRE_THANG';

        $stmt = $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, :acc, :goi, NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        );
        $stmt->execute([
            ':id' => 'DK_VIP_' . bin2hex(random_bytes(4)),
            ':acc' => $this->vipUser['accountId'],
            ':goi' => $maGoi,
        ]);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->freeUser['accountId']);
        $this->cleanupTestAccount($this->vipUser['accountId']);
        parent::tearDown();
    }

    public function testFreeUserDailyQuotaIs30AndBlocksWhenExceeded(): void
    {
        // Check initial quota for Free user
        $quotaRes = $this->request('GET', '/api/practice/quota', [], null, [], $this->freeUser['cookies']);
        $this->assertSame(200, $quotaRes['status']);
        $quota = $quotaRes['body'];
        $this->assertFalse($quota['isVip']);
        $this->assertSame(30, $quota['dailyLimit']);
        $this->assertSame(0, $quota['usedToday']);
        $this->assertSame(30, $quota['remainingToday']);

        // Simulate 28 questions already practiced today via bai_luyen_tap + bai_lam
        $pdo = DatabaseConnection::getInstance();
        $pracRow = $pdo->query("SELECT ma_bai FROM bai_luyen_tap WHERE ma_bai NOT LIKE 'BLT_MISTAKE_%' LIMIT 1")->fetch(\PDO::FETCH_ASSOC);
        $pracId = $pracRow['ma_bai'];

        $attemptId = 'BL_QUOTA_' . bin2hex(random_bytes(4));
        $attStmt = $pdo->prepare(
            "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, che_do, trang_thai, so_cau_dung, so_cau_sai, thoi_gian_bat_dau, thoi_gian_nop)
             VALUES (:id, :acc, :prac, 'luyen_tap', 'da_cham', 20, 8, NOW(), NOW())"
        );
        $attStmt->execute([
            ':id' => $attemptId,
            ':acc' => $this->freeUser['accountId'],
            ':prac' => $pracId,
        ]);

        // Now remainingToday should be 30 - 28 = 2
        $quotaAfterRes = $this->request('GET', '/api/practice/quota', [], null, [], $this->freeUser['cookies']);
        $this->assertSame(2, $quotaAfterRes['body']['remainingToday']);

        // Requesting 5 questions when only 2 remain -> 403 Forbidden
        $overQuotaRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            ['subjectId' => 'TOAN', 'questionCount' => 5],
            [],
            $this->freeUser['cookies']
        );
        $this->assertSame(403, $overQuotaRes['status']);
        $this->assertSame('DAILY_QUOTA_EXCEEDED', $overQuotaRes['body']['code']);
    }

    public function testVipUserHasUnlimitedDailyQuota(): void
    {
        $quotaRes = $this->request('GET', '/api/practice/quota', [], null, [], $this->vipUser['cookies']);
        $this->assertSame(200, $quotaRes['status']);
        $quota = $quotaRes['body'];
        $this->assertTrue($quota['isVip']);
        $this->assertNull($quota['dailyLimit']);
        $this->assertNull($quota['remainingToday']);
        $this->assertNull($quota['mistakeBookLimit']);
    }
}
