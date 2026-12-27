<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * OtpMailSender — Dịch vụ nội bộ gửi mã OTP 6 chữ số do Backend sinh ra.
 *
 * Bảo mật:
 * - Không bao giờ nhận `otpCode` từ client HTTP request (ngăn Open Email Relay).
 * - Không bao giờ ghi cleartext `otpCode` ra log ở bất kỳ môi trường nào.
 * - Timeout ngắn (3s) & bắt toàn bộ lỗi transport để máy local/staging chưa cấu hình SMTP/Resend
 *   không bao giờ bị crash 500 trong luồng `register` / `resend-otp` / `forgot-password`.
 */
final class OtpMailSender
{
    /**
     * @return array{deliveryMode: 'gmail_sent'|'local_preview', message: string}
     */
    public static function send(string $email, string $fullName, string $otpCode, string $purpose = 'activate'): array
    {
        $cleanEmail = strtolower(trim($email));
        $safeName = trim($fullName) !== '' ? trim($fullName) : 'Học sinh';
        $isReset = $purpose === 'reset';

        $subject = $isReset
            ? '[Astrapeidia] Mã OTP đặt lại mật khẩu của bạn'
            : '[Astrapeidia] Mã OTP xác thực đăng ký tài khoản học sinh';

        $htmlBody = sprintf(
            '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">'
            . '<h2 style="color:#4f46e5;margin:0 0 12px;">Astrapeidia — Xác thực tài khoản</h2>'
            . '<p>Xin chào <strong>%s</strong>,</p>'
            . '<p>Mã OTP xác thực %s của bạn là:</p>'
            . '<div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;background:#f1f5f9;padding:16px;text-align:center;border-radius:10px;margin:16px 0;">%s</div>'
            . '<p style="color:#475569;font-size:13px;">Mã có hiệu lực trong <strong>10 phút</strong>. Không chia sẻ mã này cho bất kỳ ai.</p>'
            . '</div>',
            e($safeName),
            $isReset ? 'đặt lại mật khẩu' : 'đăng ký tài khoản',
            e($otpCode)
        );

        $resendKey = trim((string) config('services.resend.key', ''));
        $fromAddress = trim((string) config('services.resend.from', ''));
        if ($fromAddress === '') {
            $fromAddress = 'noreply@astrapeidia.edu.vn';
        }

        if ($resendKey !== '') {
            try {
                $resp = Http::timeout(3.0)
                    ->withToken($resendKey)
                    ->post('https://api.resend.com/emails', [
                        'from' => "Astrapeidia <{$fromAddress}>",
                        'to' => [$cleanEmail],
                        'subject' => $subject,
                        'html' => $htmlBody,
                    ]);

                if ($resp->successful()) {
                    return [
                        'deliveryMode' => 'gmail_sent',
                        'message' => "Đã gửi mã OTP 6 chữ số tới email {$cleanEmail}. Vui lòng kiểm tra Hộp thư đến (hoặc Spam).",
                    ];
                }
                Log::warning('Resend OTP delivery returned non-2xx', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'status' => $resp->status(),
                ]);
            } catch (\Throwable $e) {
                Log::warning('Resend OTP delivery failed', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $mailer = trim((string) config('mail.default', 'log'));
        $smtpHost = trim((string) config('mail.mailers.smtp.host', ''));
        if ($mailer === 'smtp' && $smtpHost !== '') {
            try {
                Mail::html($htmlBody, static function ($message) use ($cleanEmail, $subject): void {
                    $message->to($cleanEmail)->subject($subject);
                });

                return [
                    'deliveryMode' => 'gmail_sent',
                    'message' => "Đã gửi mã OTP 6 chữ số tới email {$cleanEmail}. Vui lòng kiểm tra Hộp thư đến.",
                ];
            } catch (\Throwable $e) {
                Log::warning('SMTP OTP delivery failed', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[Astrapeidia OTP Mail Local Preview]', [
            'to' => self::maskEmail($cleanEmail),
            'purpose' => $purpose,
            'deliveryMode' => 'local_preview',
        ]);

        return [
            'deliveryMode' => 'local_preview',
            'message' => "Mã OTP đã được tạo cho {$cleanEmail}. Máy chủ đang ở chế độ thử nghiệm (chưa cấu hình SMTP/Resend).",
        ];
    }

    private static function maskEmail(string $email): string
    {
        $parts = explode('@', $email, 2);
        if (count($parts) !== 2) {
            return '***';
        }
        $local = $parts[0];
        $visible = mb_substr($local, 0, min(2, mb_strlen($local)));
        return $visible . '***@' . $parts[1];
    }
}
