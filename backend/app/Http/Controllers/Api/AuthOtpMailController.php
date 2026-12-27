<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;

/**
 * AuthOtpMailController — Đã ngừng sử dụng endpoint công khai `/api/auth/send-otp-mail`
 * để chặn lỗ hổng Open Email Relay (client tự truyền `otpCode`).
 * Việc gửi email OTP hiện do `Scholyx\Modules\Auth\Services\OtpMailSender` xử lý nội bộ
 * ngay trong `/api/auth/register`, `/api/auth/resend-otp` và `/api/auth/forgot-password`.
 */
final class AuthOtpMailController
{
    public function sendOtpMail(): JsonResponse
    {
        return response()->json([
            'error' => 'Endpoint gửi OTP trực tiếp đã bị vô hiệu hóa vì lý do bảo mật.',
            'code' => 'ENDPOINT_DISABLED',
        ], 410);
    }
}
