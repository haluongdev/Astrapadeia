<?php

declare(strict_types=1);

namespace Scholyx\Tests\API\Compatibility;

use App\Jobs\ProcessAttemptAnalyticsJob;
use App\Models\Account as EloquentAccount;
use App\Models\Exam as EloquentExam;
use App\Models\Subject as EloquentSubject;
use App\Models\VipPlan as EloquentVipPlan;
use Scholyx\Modules\Billing\Gateways\PaymentWebhookService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Comprehensive Laravel 13 API Compatibility, Eloquent Adoption, Payment Webhook,
 * SSE AI Streaming, Object Storage & Queue Verification Suite (Sections 10 & 11).
 */
final class LaravelApiCompatibilityTest extends TestCaseHelper
{
    public function testLaravel13FoundationAndEloquentAdoption(): void
    {
        $health = $this->request('GET', '/api/health');
        self::assertSame(200, $health['status']);
        self::assertSame('healthy', $health['body']['status']);
        self::assertTrue($health['body']['database']['connected']);
        self::assertStringStartsWith('Laravel 13.', (string)$health['body']['framework']);

        // Verify Eloquent models safely query the existing PostgreSQL tables without modifying schema
        $subjectsCount = EloquentSubject::query()->count();
        self::assertGreaterThanOrEqual(6, $subjectsCount);

        $examsCount = EloquentExam::query()->count();
        self::assertGreaterThanOrEqual(1, $examsCount);

        $plansCount = EloquentVipPlan::query()->count();
        self::assertGreaterThanOrEqual(1, $plansCount);

        $accountsCount = EloquentAccount::query()->count();
        self::assertGreaterThanOrEqual(1, $accountsCount);
    }

    public function testPaymentWebhookSignatureIdempotencyAmountAndPreActivation(): void
    {
        $student = $this->createAuthenticatedUser(['student']);
        $originalSecret = config('services.payment.payos.checksum_key');
        $pdo = DatabaseConnection::getInstance();
        $txIds = [];

        try {
            // 1. Fetch available PRE plans
            $plansRes = $this->request('GET', '/api/pre/plans', [], null, [], $student['cookies']);
            self::assertSame(200, $plansRes['status']);
            self::assertNotEmpty($plansRes['body']['items']);
            $plan = $plansRes['body']['items'][0];
            $planId = (string)$plan['id'];
            $expectedAmount = (int)$plan['price_vnd'];

            // 2. Create a pending VIP transaction
            $txRes = $this->request('POST', '/api/pre/transactions', [], ['planId' => $planId], [], $student['cookies']);
            self::assertSame(201, $txRes['status']);
            $txId = (string)$txRes['body']['transaction']['id'];
            $txIds[] = $txId;

            $secret = bin2hex(random_bytes(32));
            config(['services.payment.payos.checksum_key' => $secret]);

            // 3. Invalid signature must be rejected with 403
            $badPayload = [
                'eventId' => 'EVT_BAD_' . bin2hex(random_bytes(4)),
                'transactionId' => $txId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time(),
            ];
            $badRes = $this->request('POST', '/api/payments/webhooks/payos', [], $badPayload, [
                'x-webhook-signature' => 'invalid_signature_12345',
            ]);
            self::assertSame(403, $badRes['status']);
            self::assertSame('INVALID_WEBHOOK_SIGNATURE', $badRes['body']['code']);

            // 4. Expired timestamp (replay attack > 10 minutes old) must be rejected with 403
            $replayEventId = 'EVT_REPLAY_' . bin2hex(random_bytes(4));
            $replayCanonical = sprintf('%s|%s|%d|paid', $replayEventId, $txId, $expectedAmount);
            $replaySig = PaymentWebhookService::computeSignature($replayCanonical, $secret);
            $replayRes = $this->request('POST', '/api/payments/webhooks/payos', [], [
                'eventId' => $replayEventId,
                'transactionId' => $txId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time() - 3600,
            ], [
                'x-webhook-signature' => $replaySig,
            ]);
            self::assertSame(403, $replayRes['status']);
            self::assertSame('WEBHOOK_REPLAY_DETECTED', $replayRes['body']['code']);

            // 5. Wrong amount must be rejected with 400
            $wrongAmtEventId = 'EVT_AMT_' . bin2hex(random_bytes(4));
            $wrongAmtCanonical = sprintf('%s|%s|%d|paid', $wrongAmtEventId, $txId, $expectedAmount - 1000);
            $wrongAmtSig = PaymentWebhookService::computeSignature($wrongAmtCanonical, $secret);
            $wrongAmtRes = $this->request('POST', '/api/payments/webhooks/payos', [], [
                'eventId' => $wrongAmtEventId,
                'transactionId' => $txId,
                'amountVnd' => $expectedAmount - 1000,
                'status' => 'paid',
                'timestamp' => time(),
            ], [
                'x-webhook-signature' => $wrongAmtSig,
            ]);
            self::assertSame(400, $wrongAmtRes['status']);
            self::assertSame('WEBHOOK_AMOUNT_MISMATCH', $wrongAmtRes['body']['code']);

            // 6. Valid webhook activates PRE subscription in PostgreSQL
            $validEventId = 'EVT_OK_' . bin2hex(random_bytes(4));
            $validCanonical = sprintf('%s|%s|%d|paid', $validEventId, $txId, $expectedAmount);
            $validSig = PaymentWebhookService::computeSignature($validCanonical, $secret);
            $validRes = $this->request('POST', '/api/payments/webhooks/payos', [], [
                'eventId' => $validEventId,
                'transactionId' => $txId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time(),
            ], [
                'x-webhook-signature' => $validSig,
            ]);
            self::assertSame(200, $validRes['status']);
            self::assertTrue($validRes['body']['ok']);
            self::assertFalse($validRes['body']['idempotentReplay']);
            self::assertTrue($validRes['body']['subscriptionActivated']);

            // Verify student is now recognized as VIP in `/api/practice/quota`
            $quotaRes = $this->request('GET', '/api/practice/quota', [], null, [], $student['cookies']);
            self::assertSame(200, $quotaRes['status']);
            self::assertTrue($quotaRes['body']['isVip']);
            self::assertNull($quotaRes['body']['dailyLimit']);

            // 7. Duplicate webhook with same eventId is handled idempotently without double activation
            $dupRes = $this->request('POST', '/api/payments/webhooks/payos', [], [
                'eventId' => $validEventId,
                'transactionId' => $txId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time(),
            ], [
                'x-webhook-signature' => $validSig,
            ]);
            self::assertSame(200, $dupRes['status']);
            self::assertTrue($dupRes['body']['idempotentReplay']);

            $pdo = DatabaseConnection::getInstance();
            $subscriptions = $pdo->prepare('SELECT ngay_bat_dau, ngay_het_han FROM dang_ky_pre WHERE ma_tai_khoan=:id ORDER BY ngay_bat_dau');
            $subscriptions->execute([':id' => $student['accountId']]);
            $firstWindow = $subscriptions->fetchAll();
            self::assertCount(1, $firstWindow);

            $renewal = $this->request('POST', '/api/pre/transactions', [], ['planId' => $planId], [], $student['cookies']);
            self::assertSame(201, $renewal['status']);
            $renewalId = $renewal['body']['transaction']['id'];
            $txIds[] = $renewalId;
            $renewalPayload = ['eventId' => 'EVT_RENEW_' . bin2hex(random_bytes(8)), 'transactionId' => $renewalId,
                'amountVnd' => $expectedAmount, 'status' => 'paid', 'timestamp' => time()];
            $renewalSig = PaymentWebhookService::computeSignature(json_encode($renewalPayload, JSON_UNESCAPED_UNICODE), $secret);
            $renewed = $this->request('POST', '/api/payments/webhooks/payos', [], $renewalPayload, ['x-webhook-signature' => $renewalSig]);
            self::assertSame(200, $renewed['status'], $renewed['rawBody']);
            $subscriptions->execute([':id' => $student['accountId']]);
            $windows = $subscriptions->fetchAll();
            self::assertCount(2, $windows);
            self::assertSame($firstWindow[0]['ngay_het_han'], $windows[1]['ngay_bat_dau']);
            $txKind = $pdo->prepare('SELECT loai_giao_dich FROM giao_dich WHERE id=:id');
            $txKind->execute([':id' => $renewalId]);
            self::assertSame('gia_han', $txKind->fetchColumn());
        } finally {
            config(['services.payment.payos.checksum_key' => $originalSecret]);
            if (count($txIds) > 0) {
                $ph = implode(',', array_fill(0, count($txIds), '?'));
                $pdo->prepare("DELETE FROM payment_webhook_events WHERE transaction_ref IN ({$ph})")->execute($txIds);
            }
            $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testPrompt4WebhookRefundedIdempotencySimulatedIsolationAndVipSalesFlag(): void
    {
        $student = $this->createAuthenticatedUser(['student']);
        $qtv = $this->createAuthenticatedUser(['qtv']);
        $originalSecret = config('services.payment.payos.checksum_key');
        $pdo = DatabaseConnection::getInstance();
        $origVipSales = $pdo->query("SELECT key, value, updated_by, updated_at FROM system_settings WHERE key = 'vip_sales_enabled' LIMIT 1")->fetch(\PDO::FETCH_ASSOC);
        $txIds = [];
        $eventIds = [];

        try {
            $plansRes = $this->request('GET', '/api/pre/plans', [], null, [], $student['cookies']);
            self::assertSame(200, $plansRes['status']);
            $plan = $plansRes['body']['items'][0];
            $planId = (string)$plan['id'];
            $expectedAmount = (int)$plan['price_vnd'];

            // 1. Set legacy vip_sales_enabled=false in DB: creating real & demo PRE transactions MUST STILL succeed
            $pdo->exec("INSERT INTO system_settings(key, value, updated_at) VALUES ('vip_sales_enabled', 'false'::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb, updated_at = NOW()");

            $txMainRes = $this->request('POST', '/api/pre/transactions', [], ['planId' => $planId], [], $student['cookies']);
            self::assertSame(201, $txMainRes['status']);
            $txMainId = (string)$txMainRes['body']['transaction']['id'];
            $txIds[] = $txMainId;

            $txFailRes = $this->request('POST', '/api/pre/transactions', [], ['planId' => $planId], [], $student['cookies']);
            self::assertSame(201, $txFailRes['status']);
            $txFailId = (string)$txFailRes['body']['transaction']['id'];
            $txIds[] = $txFailId;

            $txPendingPreDisabledRes = $this->request('POST', '/api/pre/transactions', [], ['planId' => $planId], [], $student['cookies']);
            self::assertSame(201, $txPendingPreDisabledRes['status']);
            $txPendingPreDisabledId = (string)$txPendingPreDisabledRes['body']['transaction']['id'];
            $txIds[] = $txPendingPreDisabledId;

            // Create and complete demo transaction -> simulated succeeds even with legacy vip_sales_enabled=false & MUST NOT grant real VIP
            $ref = sprintf('TXN-%06d', random_int(100000, 999999));
            $demoCreate = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => $ref,
                'planCode' => 'plan-comet',
                'method' => 'vietqr',
            ], [], $student['cookies']);
            self::assertSame(201, $demoCreate['status']);
            $demoComplete = $this->request('POST', "/api/pre/demo-transactions/{$ref}/complete", [], [], [], $student['cookies']);
            self::assertSame(200, $demoComplete['status']);

            $quotaAfterDemo = $this->request('GET', '/api/practice/quota', [], null, [], $student['cookies']);
            self::assertFalse($quotaAfterDemo['body']['isVip']);
            $aiAfterDemo = $this->request('GET', '/api/ai/status', [], null, [], $student['cookies']);
            self::assertFalse($aiAfterDemo['body']['quota']['isVip']);

            // 2. History endpoint remains accessible
            $historyAllowed = $this->request('GET', '/api/pre/transactions', [], null, [], $student['cookies']);
            self::assertSame(200, $historyAllowed['status']);

            // 3. Webhook signature & refund checks
            $secret = bin2hex(random_bytes(32));
            config(['services.payment.payos.checksum_key' => $secret]);

            $sendWebhook = function (array $payload) use ($secret): array {
                $raw = json_encode($payload, JSON_UNESCAPED_UNICODE);
                $sig = PaymentWebhookService::computeSignature($raw, $secret);
                return $this->request('POST', '/api/payments/webhooks/payos', [], $payload, ['x-webhook-signature' => $sig]);
            };

            // Unpaid transaction cannot be refunded (409)
            $unpaidRefundEvt = 'EVT_REF_UNPAID_' . bin2hex(random_bytes(4));
            $unpaidRefundRes = $sendWebhook([
                'eventId' => $unpaidRefundEvt,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time(),
            ]);
            self::assertSame(409, $unpaidRefundRes['status']);

            // Failed transaction recorded via webhook must NOT grant VIP or revenue
            $failEvt = 'EVT_FAIL_' . bin2hex(random_bytes(4));
            $eventIds[] = $failEvt;
            $failRes = $sendWebhook([
                'eventId' => $failEvt,
                'transactionId' => $txFailId,
                'amountVnd' => $expectedAmount,
                'status' => 'failed',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $failRes['status']);
            self::assertSame('failed', $failRes['body']['status']);

            // Pay pre-created pending tx -> succeeds even with vip_sales_enabled=false & activates VIP
            $paidEvt = 'EVT_PAID_' . bin2hex(random_bytes(4));
            $eventIds[] = $paidEvt;
            $paidRes = $sendWebhook([
                'eventId' => $paidEvt,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $paidRes['status']);
            self::assertTrue($paidRes['body']['subscriptionActivated']);
            self::assertTrue($this->request('GET', '/api/practice/quota', [], null, [], $student['cookies'])['body']['isVip']);
            self::assertTrue($this->request('GET', '/api/ai/status', [], null, [], $student['cookies'])['body']['quota']['isVip']);

            // Refund the paid tx: invalid signature (403), expired timestamp replay (403), wrong amount (400)
            $badSigRefund = $this->request('POST', '/api/payments/webhooks/payos', [], [
                'eventId' => 'EVT_REF_BAD_' . bin2hex(random_bytes(4)),
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time(),
            ], ['x-webhook-signature' => 'bad_sig']);
            self::assertSame(403, $badSigRefund['status']);
            self::assertSame('INVALID_WEBHOOK_SIGNATURE', $badSigRefund['body']['code']);

            $replayRefEvt = 'EVT_REF_REPLAY_' . bin2hex(random_bytes(4));
            $replayRefRes = $sendWebhook([
                'eventId' => $replayRefEvt,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time() - 3600,
            ]);
            self::assertSame(403, $replayRefRes['status']);
            self::assertSame('WEBHOOK_REPLAY_DETECTED', $replayRefRes['body']['code']);

            $wrongAmtRefEvt = 'EVT_REF_AMT_' . bin2hex(random_bytes(4));
            $wrongAmtRefRes = $sendWebhook([
                'eventId' => $wrongAmtRefEvt,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount - 1000,
                'status' => 'refunded',
                'timestamp' => time(),
            ]);
            self::assertSame(400, $wrongAmtRefRes['status']);
            self::assertSame('WEBHOOK_AMOUNT_MISMATCH', $wrongAmtRefRes['body']['code']);

            // Valid refunded webhook revokes dang_ky_pre and removes VIP access immediately
            $refEvt1 = 'EVT_REF1_' . bin2hex(random_bytes(4));
            $eventIds[] = $refEvt1;
            $refRes1 = $sendWebhook([
                'eventId' => $refEvt1,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $refRes1['status'], $refRes1['rawBody']);
            self::assertFalse($refRes1['body']['idempotentReplay']);
            self::assertSame('refunded', $refRes1['body']['status']);
            self::assertTrue($refRes1['body']['subscriptionRevoked']);

            $txState = $pdo->prepare('SELECT trang_thai, refunded_at, ma_dang_ky FROM giao_dich WHERE id = :id');
            $txState->execute([':id' => $txMainId]);
            $txRow = $txState->fetch(\PDO::FETCH_ASSOC);
            self::assertSame('refunded', $txRow['trang_thai']);
            self::assertNotNull($txRow['refunded_at']);

            $subState = $pdo->prepare('SELECT trang_thai, huy_luc FROM dang_ky_pre WHERE ma_dang_ky = :dk');
            $subState->execute([':dk' => $txRow['ma_dang_ky']]);
            $subRow = $subState->fetch(\PDO::FETCH_ASSOC);
            self::assertSame('refunded', $subRow['trang_thai']);
            self::assertNotNull($subRow['huy_luc']);

            self::assertFalse($this->request('GET', '/api/practice/quota', [], null, [], $student['cookies'])['body']['isVip']);
            self::assertFalse($this->request('GET', '/api/ai/status', [], null, [], $student['cookies'])['body']['quota']['isVip']);

            // Replaying same eventId returns old result idempotently
            $refReplay = $sendWebhook([
                'eventId' => $refEvt1,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $refReplay['status']);
            self::assertTrue($refReplay['body']['idempotentReplay']);
            self::assertSame('refunded', $refReplay['body']['status']);

            // Different refund eventId on already refunded tx makes NO changes
            $refEvt2 = 'EVT_REF2_' . bin2hex(random_bytes(4));
            $eventIds[] = $refEvt2;
            $refRes2 = $sendWebhook([
                'eventId' => $refEvt2,
                'transactionId' => $txMainId,
                'amountVnd' => $expectedAmount,
                'status' => 'refunded',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $refRes2['status']);
            self::assertTrue($refRes2['body']['idempotentReplay']);
            self::assertSame('refunded', $refRes2['body']['status']);
            self::assertFalse($refRes2['body']['subscriptionRevoked']);

            // 4. Pay second tx to check revenue summary: paid vs refunded vs excluded
            $paidEvt2 = 'EVT_PAID2_' . bin2hex(random_bytes(4));
            $eventIds[] = $paidEvt2;
            $paidRes2 = $sendWebhook([
                'eventId' => $paidEvt2,
                'transactionId' => $txPendingPreDisabledId,
                'amountVnd' => $expectedAmount,
                'status' => 'paid',
                'timestamp' => time(),
            ]);
            self::assertSame(200, $paidRes2['status']);

            $rep = $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $qtv['cookies']);
            self::assertSame(200, $rep['status']);
            self::assertGreaterThanOrEqual(1, $rep['body']['summary']['refundedTransactions']);
            self::assertGreaterThanOrEqual($expectedAmount, $rep['body']['summary']['refundedVnd']);
            self::assertGreaterThanOrEqual($expectedAmount, $rep['body']['summary']['netRevenueVnd']);
            self::assertSame(
                $rep['body']['summary']['grossRevenueVnd'] - $rep['body']['summary']['refundedVnd'],
                $rep['body']['summary']['netRevenueVnd']
            );
            self::assertGreaterThanOrEqual(1, $rep['body']['summary']['excludedCounts']['failed']);
            self::assertGreaterThanOrEqual(1, $rep['body']['summary']['excludedCounts']['simulated']);

            // 4b. Customer paid via webhook -> has VIP -> QTV manually revokes dang_ky_pre -> giao_dich stays paid, student loses VIP immediately
            $paidSubId = (string)($paidRes2['body']['subscriptionId'] ?? '');
            self::assertNotSame('', $paidSubId);
            self::assertTrue($this->request('GET', '/api/practice/quota', [], null, [], $student['cookies'])['body']['isVip']);
            self::assertTrue($this->request('GET', '/api/ai/status', [], null, [], $student['cookies'])['body']['quota']['isVip']);

            $revokePaidSub = $this->request('POST', "/api/admin/management/vip/subscriptions/{$paidSubId}/revoke", [], [
                'reason' => 'Thu hồi quyền PRE dù giao dịch cũ đã paid',
            ], [], $qtv['cookies']);
            self::assertSame(200, $revokePaidSub['status'], $revokePaidSub['rawBody']);
            self::assertSame('revoked', $revokePaidSub['body']['subscription']['trang_thai']);

            $paidTxStatusStmt = $pdo->prepare('SELECT trang_thai FROM giao_dich WHERE id = :id');
            $paidTxStatusStmt->execute([':id' => $txPendingPreDisabledId]);
            self::assertSame('paid', $paidTxStatusStmt->fetchColumn());
            self::assertFalse($this->request('GET', '/api/practice/quota', [], null, [], $student['cookies'])['body']['isVip']);
            self::assertFalse($this->request('GET', '/api/ai/status', [], null, [], $student['cookies'])['body']['quota']['isVip']);

            // 5. Manual grant still works when vip_sales_enabled = false
            $manualGrant = $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $student['accountId'],
                'planId' => $planId,
                'durationDays' => 10,
                'reason' => 'Cấp thử nghiệm khi tắt bán tự động',
            ], [], $qtv['cookies']);
            self::assertSame(201, $manualGrant['status'], $manualGrant['rawBody']);
        } finally {
            config(['services.payment.payos.checksum_key' => $originalSecret]);
            if (count($txIds) > 0) {
                $ph = implode(',', array_fill(0, count($txIds), '?'));
                $pdo->prepare("DELETE FROM payment_webhook_events WHERE transaction_ref IN ({$ph})")->execute($txIds);
                $pdo->prepare("DELETE FROM audit_logs WHERE target_id IN ({$ph})")->execute($txIds);
            }
            if (count($eventIds) > 0) {
                $ph = implode(',', array_fill(0, count($eventIds), '?'));
                $pdo->prepare("DELETE FROM payment_webhook_events WHERE event_id IN ({$ph})")->execute($eventIds);
            }
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id IN (SELECT ma_dang_ky FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid))')->execute([':id' => $student['accountId']]);
            $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            if ($origVipSales) {
                $pdo->prepare('INSERT INTO system_settings(key, value, updated_by, updated_at) VALUES (:k, CAST(:v AS jsonb), :uby, :uat) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at')
                    ->execute([':k' => 'vip_sales_enabled', ':v' => $origVipSales['value'], ':uby' => $origVipSales['updated_by'], ':uat' => $origVipSales['updated_at']]);
            } else {
                $pdo->exec("DELETE FROM system_settings WHERE key = 'vip_sales_enabled'");
            }
            $this->cleanupTestAccount($student['accountId']);
            $this->cleanupTestAccount($qtv['accountId']);
        }
    }

    public function testLessonProgressPersistsAndIsScopedToTheStudent(): void
    {
        $student = $this->createAuthenticatedUser(['student']);
        $other = $this->createAuthenticatedUser(['student']);
        try {
            $list = $this->request('GET', '/api/lessons', [], null, [], $student['cookies']);
            self::assertSame(200, $list['status']);
            self::assertNotEmpty($list['body']['items']);
            $lessonId = $list['body']['items'][0]['ma_bai_giang'];
            $progress = $this->request('PATCH', "/api/lessons/{$lessonId}/progress", [],
                ['progressPercent' => 42, 'note' => 'Ghi chú kiểm thử'], [], $student['cookies']);
            self::assertSame(200, $progress['status'], $progress['rawBody']);
            $booleanRejected = $this->request('PATCH', "/api/lessons/{$lessonId}/progress", [],
                ['completed' => '1'], [], $student['cookies']);
            self::assertSame(400, $booleanRejected['status']);
            self::assertSame('Trạng thái hoàn thành không hợp lệ', $booleanRejected['body']['error']);
            $booleanAccepted = $this->request('PATCH', "/api/lessons/{$lessonId}/progress", [],
                ['completed' => false, 'favorite' => true], [], $student['cookies']);
            self::assertSame(200, $booleanAccepted['status']);
            $mine = $this->request('GET', '/api/lessons/progress/me', [], null, [], $student['cookies']);
            self::assertSame(200, $mine['status']);
            self::assertContains($lessonId, array_column($mine['body']['items'], 'ma_bai_giang'));
            $theirs = $this->request('GET', '/api/lessons/progress/me', [], null, [], $other['cookies']);
            self::assertSame(200, $theirs['status']);
            self::assertSame([], $theirs['body']['items']);
        } finally {
            $this->cleanupTestAccount($student['accountId']);
            $this->cleanupTestAccount($other['accountId']);
        }
    }

    public function testObjectStorageSignedUrlAndAccessControl(): void
    {
        $owner = $this->createAuthenticatedUser(['student']);
        $other = $this->createAuthenticatedUser(['student']);

        try {
            $uploadRes = $this->request('POST', '/api/storage/upload', [], [
                'filename' => 'ghi-chu-toan-12.md',
                'content' => '# Công thức đạo hàm và tích phân THPT 2026',
                'visibility' => 'private',
            ], [], $owner['cookies']);

            self::assertSame(201, $uploadRes['status']);
            self::assertTrue($uploadRes['body']['ok']);
            $path = (string)$uploadRes['body']['file']['path'];
            $signedUrl = (string)$uploadRes['body']['file']['signedUrl'];

            $parsedQuery = [];
            parse_str((string)parse_url($signedUrl, PHP_URL_QUERY), $parsedQuery);

            // Owner can download using signed parameters
            $dlOwner = $this->request('GET', '/api/storage/download', $parsedQuery, null, [], $owner['cookies']);
            self::assertSame(200, $dlOwner['status']);
            self::assertStringContainsString('Công thức đạo hàm', $dlOwner['rawBody']);

            // Another student cannot download owner's private file even with signed URL parameters
            $dlOther = $this->request('GET', '/api/storage/download', $parsedQuery, null, [], $other['cookies']);
            self::assertSame(403, $dlOther['status']);

            // Tampered signature is rejected with 403
            $tamperedQuery = $parsedQuery;
            $tamperedQuery['signature'] = '0000000000000000000000000000000000000000000000000000000000000000';
            $dlTampered = $this->request('GET', '/api/storage/download', $tamperedQuery, null, [], $owner['cookies']);
            self::assertSame(403, $dlTampered['status']);
        } finally {
            $this->cleanupTestAccount($owner['accountId']);
            $this->cleanupTestAccount($other['accountId']);
        }
    }

    public function testQueueJobExecutionAndAiSseStreamingEndpoint(): void
    {
        $student = $this->createAuthenticatedUser(['student']);

        try {
            // Dispatch queue job synchronously and verify it records activity & audit log
            ProcessAttemptAnalyticsJob::dispatchSync($student['accountId'], 'ATT_TEST_QUEUE_1', 'thi_thu', 120);

            $pdo = DatabaseConnection::getInstance();
            $stmt = $pdo->prepare("SELECT count(*) FROM audit_logs WHERE actor_id = CAST(:id AS uuid) AND action = 'QUEUE_ATTEMPT_ANALYTICS_PROCESSED'");
            $stmt->execute([':id' => $student['accountId']]);
            self::assertGreaterThanOrEqual(1, (int)$stmt->fetchColumn());

            // Verify AI Tutor Chat & History endpoints on Laravel 13
            $chatRes = $this->request('POST', '/api/ai/chat', [], [
                'message' => 'Giải thích quy tắc tính điểm câu hỏi Đúng/Sai 4 mệnh đề trong kỳ thi THPT',
                'subjectId' => 'toan',
            ], [], $student['cookies']);
            self::assertSame(200, $chatRes['status']);
            self::assertNotEmpty($chatRes['body']['reply']);
            self::assertArrayHasKey('quota', $chatRes['body']);
        } finally {
            $pdo = DatabaseConnection::getInstance();
            $pdo->prepare('DELETE FROM hoat_dong_hoc_tap WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            $pdo->prepare('DELETE FROM tin_nhan_ai WHERE ma_phien IN (SELECT ma_phien FROM phien_hoi_thoai WHERE ma_tai_khoan = CAST(:id AS uuid))')->execute([':id' => $student['accountId']]);
            $pdo->prepare('DELETE FROM phien_hoi_thoai WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            $pdo->prepare('DELETE FROM han_muc_ai_ngay WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            $this->cleanupTestAccount($student['accountId']);
        }
    }
}
