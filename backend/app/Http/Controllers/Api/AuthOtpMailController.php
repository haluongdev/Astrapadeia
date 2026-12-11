<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * AuthOtpMailController — Gửi mã OTP 6 chữ số ngẫu nhiên tới Gmail học sinh (không phụ thuộc PostgreSQL).
 *
 * Ưu tiên theo thứ tự cấu hình trong backend/.env:
 *  1. RESEND_API_KEY (gửi email HTML thật qua Resend API, timeout 2.5s)
 *  2. MAIL_MAILER=smtp (gửi qua SMTP Gmail / nhà cung cấp mail đã cấu hình)
 *  3. Local preview (ghi log chuẩn và phản hồi ngay < 50ms để luồng đăng ký luôn < 1s)
 */
final class AuthOtpMailController
{
    public function sendOtpMail(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $fullName = trim((string) $request->input('fullName', 'Học sinh'));
        $otpCode = trim((string) $request->input('otpCode', ''));
        $purpose = (string) $request->input('purpose', 'activate');

        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return response()->json(['ok' => false, 'message' => 'Địa chỉ email không hợp lệ.'], 422);
        }

        if (!preg_match('/^\d{6}$/', $otpCode)) {
            $otpCode = (string) random_int(100000, 999999);
        }

        $subject = $purpose === 'reset'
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
            e($fullName),
            $purpose === 'reset' ? 'đặt lại mật khẩu' : 'đăng ký tài khoản',
            e($otpCode)
        );

        $resendKey = trim((string) env('RESEND_API_KEY', ''));
        $fromAddress = trim((string) env('SCHOLYX_MAIL_FROM', 'noreply@astrapeidia.edu.vn'));

        if ($resendKey !== '') {
            try {
                $resp = Http::timeout(2.5)
                    ->withToken($resendKey)
                    ->post('https://api.resend.com/emails', [
                        'from' => "Astrapeidia <{$fromAddress}>",
                        'to' => [$email],
                        'subject' => $subject,
                        'html' => $htmlBody,
                    ]);

                if ($resp->successful()) {
                    return response()->json([
                        'ok' => true,
                        'deliveryMode' => 'gmail_sent',
                        'message' => "Đã gửi mã OTP 6 chữ số tới Gmail {$email}. Vui lòng kiểm tra Hộp thư đến (hoặc Spam).",
                    ]);
                }
            } catch (\Throwable $e) {
                Log::warning('Resend OTP email failed: ' . $e->getMessage());
            }
        }

        $mailer = trim((string) env('MAIL_MAILER', 'log'));
        if ($mailer === 'smtp' && trim((string) env('MAIL_HOST', '')) !== '') {
            try {
                Mail::html($htmlBody, static function ($message) use ($email, $subject): void {
                    $message->to($email)->subject($subject);
                });

                return response()->json([
                    'ok' => true,
                    'deliveryMode' => 'gmail_sent',
                    'message' => "Đã gửi mã OTP 6 chữ số tới Gmail {$email}. Vui lòng kiểm tra Hộp thư đến.",
                ]);
            } catch (\Throwable $e) {
                Log::warning('SMTP OTP email failed: ' . $e->getMessage());
            }
        }

        Log::info('[Astrapeidia OTP Mail Local]', [
            'to' => $email,
            'fullName' => $fullName,
            'purpose' => $purpose,
            'otpCode' => $otpCode,
        ]);

        return response()->json([
            'ok' => true,
            'deliveryMode' => 'local_preview',
            'message' => "Đã tạo mã OTP ngẫu nhiên gửi tới {$email}. Vì máy chủ đang ở chế độ Local (chưa cấu hình SMTP Gmail), bạn có thể xem mã ngay trong Hộp thư OTP nhanh.",
        ]);
    }
}
