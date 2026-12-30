<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Gateways;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Security\Hash;

/**
 * PaymentWebhookService — Application webhook envelope verifier
 * for provider-specific secrets. Native provider callback formats require separate adapters.
 *
 * Guarantees:
 * - Strict separation between Simulation and paid activation (`giao_dich` + `dang_ky_pre`).
 * - HMAC-SHA256 signature verification per provider (`PAYOS_CHECKSUM_KEY`, `VNPAY_HASH_SECRET`, `MOMO_SECRET_KEY`).
 * - Exact amount verification (`amount_vnd`) against the pending `giao_dich` record.
 * - Replay & Duplicate webhook protection via `payment_webhook_events` unique `(provider, event_id)` constraint + `FOR UPDATE` row lock.
 * - Server-authoritative PRE/VIP subscription activation in `dang_ky_pre` inside an ACID PostgreSQL transaction with `audit_logs`.
 */
final class PaymentWebhookService
{
    public const SUPPORTED_PROVIDERS = ['payos', 'vnpay', 'momo'];

    public static function getProviderSecret(string $provider): string
    {
        $provider = strtolower(trim($provider));
        $configured = match ($provider) {
            'payos' => config('services.payment.payos.checksum_key'),
            'vnpay' => config('services.payment.vnpay.hash_secret'),
            'momo'  => config('services.payment.momo.secret_key'),
            default => null,
        };
        return in_array($provider, self::SUPPORTED_PROVIDERS, true)
            ? (string)($configured ?: config('services.payment.webhook_secret', ''))
            : '';
    }

    public static function computeSignature(string $rawPayload, string $secret): string
    {
        return hash_hmac('sha256', $rawPayload, $secret);
    }

    /**
     * Processes an incoming payment webhook from PayOS, VNPay, or MoMo.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function handleWebhook(string $provider, string $rawPayload, ?string $signatureHeader, array $payload): array
    {
        $provider = strtolower(trim($provider));
        if (!in_array($provider, self::SUPPORTED_PROVIDERS, true)) {
            throw new BadRequestException('Cổng thanh toán không được hỗ trợ: ' . $provider, 'INVALID_PROVIDER');
        }

        $secret = self::getProviderSecret($provider);
        if ($secret === '') {
            throw new ForbiddenException('Chưa cấu hình khóa xác thực Webhook cho cổng ' . strtoupper($provider), 'WEBHOOK_SECRET_MISSING');
        }

        $providedSig = trim((string)($signatureHeader ?? ($payload['signature'] ?? '')));
        if ($providedSig === '') {
            throw new ForbiddenException('Thiếu chữ ký xác thực Webhook', 'INVALID_WEBHOOK_SIGNATURE');
        }

        // Verify HMAC-SHA256 over canonical payload or raw body
        $expectedRawSig = self::computeSignature($rawPayload, $secret);
        $canonicalData = sprintf(
            '%s|%s|%s|%s',
            (string)($payload['eventId'] ?? $payload['event_id'] ?? ''),
            (string)($payload['transactionId'] ?? $payload['transaction_id'] ?? ''),
            (string)($payload['amountVnd'] ?? $payload['amount'] ?? 0),
            (string)($payload['status'] ?? 'paid')
        );
        $expectedCanonicalSig = self::computeSignature($canonicalData, $secret);

        $legacySignatureAllowed = Env::isDevelopment() && config('services.payment.mode') === 'simulation';
        $rawSignatureVerified = Hash::safeCompare($expectedRawSig, $providedSig);
        if (!$rawSignatureVerified
            && !($legacySignatureAllowed && Hash::safeCompare($expectedCanonicalSig, $providedSig))) {
            throw new ForbiddenException('Chữ ký Webhook không hợp lệ', 'INVALID_WEBHOOK_SIGNATURE');
        }

        // Timestamp replay check (if timestamp provided, must be within 10 minutes)
        if (isset($payload['timestamp']) && is_numeric($payload['timestamp'])) {
            $ts = (int)$payload['timestamp'];
            if (abs(time() - $ts) > 600) {
                throw new ForbiddenException('Webhook đã quá hạn (Replay Attack Detected)', 'WEBHOOK_REPLAY_DETECTED');
            }
        }

        $eventId = trim((string)($payload['eventId'] ?? $payload['event_id'] ?? ''));
        $txId = trim((string)($payload['transactionId'] ?? $payload['transaction_id'] ?? ''));
        $amountVnd = isset($payload['amountVnd']) ? (int)$payload['amountVnd'] : (isset($payload['amount']) ? (int)$payload['amount'] : -1);
        $status = strtolower(trim((string)($payload['status'] ?? 'paid')));

        if ($eventId === '' || strlen($eventId) > 160 || !ScholyxFormat::matches($txId, ScholyxFormat::UUID) || $amountVnd <= 0) {
            throw new BadRequestException('Dữ liệu Webhook thiếu eventId, transactionId hoặc amountVnd hợp lệ', 'BAD_REQUEST');
        }

        return UnitOfWork::withTransaction(function (PDO $pdo) use (
            $provider,
            $eventId,
            $txId,
            $amountVnd,
            $status,
            $providedSig,
            $payload,
            $rawSignatureVerified
        ): array {
            // Serialize duplicate event IDs even if they name different transactions.
            UnitOfWork::acquireAdvisoryLock($pdo, 20261202, UnitOfWork::hashStringToInt($provider . ':' . $eventId));

            // Check duplicate eventId (Idempotency)
            $dupStmt = $pdo->prepare('SELECT id, status, transaction_ref, amount_vnd FROM payment_webhook_events WHERE provider = :prov AND event_id = :ev');
            $dupStmt->execute([':prov' => $provider, ':ev' => $eventId]);
            $existingEvent = $dupStmt->fetch(PDO::FETCH_ASSOC);
            if ($existingEvent !== false) {
                if ($existingEvent['transaction_ref'] !== $txId || (int)$existingEvent['amount_vnd'] !== $amountVnd) {
                    throw new ConflictException('Mã sự kiện đã được dùng cho dữ liệu khác');
                }
                return [
                    'ok' => true,
                    'idempotentReplay' => true,
                    'provider' => $provider,
                    'eventId' => $eventId,
                    'transactionId' => $txId,
                    'status' => $existingEvent['status'],
                ];
            }

            // Lock transaction row FOR UPDATE (chặn tuyệt đối pre_demo & giao dịch đã simulated;
            // chỉ cho phép giao dịch thật hoặc phiên checkout pending `scholyx_demo` chờ xác nhận từ cổng thanh toán thật)
            $txStmt = $pdo->prepare(
                "SELECT gd.trang_thai AS status, gd.so_tien_vnd AS amount_vnd, gd.ma_tai_khoan AS account_id,
                        gd.nha_cung_cap AS provider, gp.ma_goi, gp.so_ngay AS duration_days
                 FROM giao_dich gd JOIN goi_pre gp ON gp.id = gd.goi_id
                 WHERE gd.id = CAST(:id AS uuid)
                   AND gd.ma_tham_chieu_client IS NULL
                   AND (
                     NOT gd.la_demo
                     OR (gd.nha_cung_cap = 'scholyx_demo' AND gd.trang_thai IN ('pending', 'processing', 'khoi_tao', 'cho_thanh_toan'))
                   )
                 FOR UPDATE OF gd"
            );
            $txStmt->execute([':id' => $txId]);
            $txRow = $txStmt->fetch(PDO::FETCH_ASSOC);

            if ($txRow === false) {
                throw new NotFoundException('Không tìm thấy giao dịch thanh toán tương ứng', 'TRANSACTION_NOT_FOUND');
            }

            if (!in_array($txRow['provider'], [$provider, 'scholyx_demo', 'scholyx'], true)) {
                throw new ForbiddenException('Giao dịch không thuộc cổng thanh toán này', 'INVALID_PROVIDER');
            }
            $expectedAmount = (int)$txRow['amount_vnd'];
            if ($amountVnd !== $expectedAmount) {
                throw new BadRequestException(
                    sprintf('Số tiền thanh toán không khớp (nhận %d VND, yêu cầu %d VND)', $amountVnd, $expectedAmount),
                    'WEBHOOK_AMOUNT_MISMATCH'
                );
            }

            // Record webhook event
            $insEvent = $pdo->prepare(
                'INSERT INTO payment_webhook_events (provider, event_id, transaction_ref, amount_vnd, signature_hash, payload, status)
                 VALUES (:prov, :ev, :tx, :amt, :sig, CAST(:payload AS jsonb), :st)'
            );
            $insEvent->execute([
                ':prov' => $provider,
                ':ev' => $eventId,
                ':tx' => $txId,
                ':amt' => $amountVnd,
                ':sig' => Hash::sha256($providedSig),
                ':payload' => json_encode($payload, JSON_UNESCAPED_UNICODE) ?: '{}',
                ':st' => $status,
            ]);

            if (in_array($txRow['status'], ['paid', 'thanh_cong'], true)) {
                return [
                    'ok' => true,
                    'idempotentReplay' => true,
                    'provider' => $provider,
                    'eventId' => $eventId,
                    'transactionId' => $txId,
                    'status' => 'paid',
                ];
            }

            $accountId = (string)$txRow['account_id'];
            $audit = new AuditLogRepository($pdo);

            if ($status === 'paid' || $status === 'success') {
                if (!in_array($txRow['status'], ['pending','processing','khoi_tao','cho_thanh_toan'], true)) {
                    throw new ConflictException('Giao dịch không còn chờ thanh toán');
                }
                $providerTxId = (string)(($rawSignatureVerified ? ($payload['providerTransactionId'] ?? null) : null) ?? $eventId);
                $durationDays = (int)$txRow['duration_days'];
                $maGoi = (string)$txRow['ma_goi'];
                // Serialize renewals across different transactions for the same account.
                UnitOfWork::acquireAdvisoryLock($pdo, 20261203, UnitOfWork::hashUuidToInt($accountId));
                $expiry = $pdo->prepare("SELECT max(ngay_het_han) FROM dang_ky_pre
                    WHERE ma_tai_khoan=:acc AND trang_thai='active' AND ngay_het_han>now()");
                $expiry->execute([':acc' => $accountId]);
                $previousExpiry = $expiry->fetchColumn() ?: null;
                $maDangKy = 'SUB_' . strtoupper(bin2hex(random_bytes(6)));
                $insSub = $pdo->prepare(
                    "INSERT INTO dang_ky_pre(ma_dang_ky,ma_tai_khoan,ma_goi,ngay_bat_dau,ngay_het_han,trang_thai,nguon_kich_hoat)
                     SELECT :id,:acc,:goi,window_start,window_start + make_interval(days => CAST(:days AS int)), 'active','thanh_toan'
                     FROM (SELECT greatest(now(), CAST(:expiry AS timestamptz)) AS window_start) w"
                );
                $insSub->execute([':id'=>$maDangKy, ':acc'=>$accountId, ':goi'=>$maGoi,
                    ':days'=>$durationDays, ':expiry'=>$previousExpiry]);
                $pdo->prepare("UPDATE giao_dich SET trang_thai='paid', la_demo=false, nha_cung_cap=:prov, ma_tham_chieu_cong=:ref,
                    paid_at=now(),completed_at=now(),updated_at=now(),ma_dang_ky=:sub,da_kich_hoat=true,loai_giao_dich=:kind
                    WHERE id=:id")->execute([':prov'=>$provider, ':ref'=>$providerTxId, ':sub'=>$maDangKy,
                        ':kind'=>$previousExpiry === null ? 'mua_goi' : 'gia_han', ':id'=>$txId]);

                $audit->record($accountId, 'VIP_PAYMENT_CONFIRMED', $txId, [
                    'provider' => $provider,
                    'eventId' => $eventId,
                    'amountVnd' => $amountVnd,
                    'subscriptionId' => $maDangKy,
                    'planCode' => $maGoi,
                ]);

                return [
                    'ok' => true,
                    'idempotentReplay' => false,
                    'provider' => $provider,
                    'eventId' => $eventId,
                    'transactionId' => $txId,
                    'status' => 'paid',
                    'subscriptionActivated' => true,
                    'subscriptionId' => $maDangKy,
                    'planCode' => $maGoi,
                ];
            }

            $failedStatus = in_array($status, ['canceled', 'cancelled'], true) ? 'cancelled' : 'failed';
            $pdo->prepare("UPDATE giao_dich SET trang_thai=:st,updated_at=now() WHERE id=:id AND trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan')")
                ->execute([':st' => $failedStatus, ':id' => $txId]);

            $audit->record($accountId, 'VIP_PAYMENT_FAILED', $txId, [
                'provider' => $provider,
                'eventId' => $eventId,
                'status' => $failedStatus,
            ]);

            return [
                'ok' => true,
                'idempotentReplay' => false,
                'provider' => $provider,
                'eventId' => $eventId,
                'transactionId' => $txId,
                'status' => $failedStatus,
                'subscriptionActivated' => false,
            ];
        });
    }
}
