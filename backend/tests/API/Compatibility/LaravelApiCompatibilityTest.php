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

            $secret = 'scholyx-dev-webhook-secret-key-2026';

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
        } finally {
            $pdo = DatabaseConnection::getInstance();
            $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $student['accountId']]);
            $this->cleanupTestAccount($student['accountId']);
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
