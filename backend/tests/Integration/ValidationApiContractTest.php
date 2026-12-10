<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Scholyx\Tests\TestCaseHelper;

final class ValidationApiContractTest extends TestCaseHelper
{
    public function testRegistrationAndOtpActivationKeepOriginalContract(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $email = 'g5_' . bin2hex(random_bytes(8)) . '@example.test';
        $lookup = $pdo->prepare('SELECT id FROM accounts WHERE email = ?');
        try {
            $registered = $this->request('POST', '/api/auth/register', body: [
                'email' => ' ' . strtoupper($email) . ' ', 'fullName' => 'Học sinh kiểm thử', 'grade' => '12',
                'password' => 'StrongPass!2026', 'agreeTerms' => true, 'agreePrivacy' => true,
                'termsVersion' => '2026-01', 'privacyVersion' => '2026-01',
            ]);
            self::assertSame(201, $registered['status']);
            self::assertSame('pending', $registered['body']['status']);
            $lookup->execute([$email]);
            $id = $lookup->fetchColumn();
            self::assertIsString($id);
            // Seed a known leading-zero code through the existing repository, without exposing a dev inbox.
            (new \Scholyx\Modules\Auth\Repositories\OneTimeCodeRepository($pdo))->issue(
                $id, 'activate', \Scholyx\Shared\Security\Hash::hmacSha256('012345')
            );
            $activated = $this->request('POST', '/api/auth/activate', body: ['email' => $email, 'code' => '012345']);
            self::assertSame(200, $activated['status']);
            self::assertSame('active', $activated['body']['status']);
        } finally {
            $lookup->execute([$email]);
            if (($id = $lookup->fetchColumn()) !== false) {
                $this->cleanupTestAccount($id);
            }
        }
    }

    public function testOtpTypesPreserveDistinctActivationAndResetContracts(): void
    {
        $cases = ['123456', '012345', 123456, 123456.0, true, false, null, '', '12345',
            '1234567', '12a456', ' 123456 ', '１２３４５６'];
        foreach ($cases as $index => $code) {
            // Keep JSON float distinct from integer and avoid modifying any account.
            $payload = json_encode(['email' => 'g5-otp-' . bin2hex(random_bytes(10)) . '@example.test',
                'code' => $code, 'newPassword' => 'StrongPass!2026'], JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
            foreach (['activate', 'reset-password'] as $flow) {
                $request = \Illuminate\Http\Request::create('/api/auth/' . $flow, 'POST', [], [], [], [
                    'CONTENT_TYPE' => 'application/json', 'HTTP_X_REQUEST_ID' => 'otp-type-contract',
                ], $payload);
                $kernel = self::ensureBooted()->make(\Illuminate\Contracts\Http\Kernel::class);
                $response = $kernel->handle($request);
                $kernel->terminate($request, $response);
                $formatted = $index <= ($flow === 'activate' ? 3 : 2);
                $message = $flow === 'activate'
                    ? ($formatted ? 'Mã xác thực đã hết hạn hoặc không hợp lệ' : 'Mã xác thực không hợp lệ')
                    : ($formatted ? 'Mã khôi phục đã hết hạn hoặc không hợp lệ' : 'Thông tin đặt lại mật khẩu không hợp lệ');
                self::assertSame(400, $response->getStatusCode());
                self::assertSame(['error' => $message, 'code' => 'BAD_REQUEST'], json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR));
                self::assertSame([], $response->headers->all('Set-Cookie'));
                self::assertSame('otp-type-contract', $response->headers->get('X-Request-Id'));
            }
        }
    }

    public function testValidationErrorsKeepOriginalStatusAndBody(): void
    {
        $student = $this->createAuthenticatedUser();
        $admin = null;
        try {
            $admin = $this->createAuthenticatedUser(['qtv', 'qtnd']);
            $s = $student['cookies'];
            $a = $admin['cookies'];
            foreach ([
                ['POST', '/api/auth/register', ['grade' => '012'], [], [], 'Thông tin đăng ký không hợp lệ hoặc thiếu thỏa thuận'],
                ['POST', '/api/auth/activate', ['email' => $student['email'], 'code' => 12345], [], [], 'Mã xác thực không hợp lệ'],
                ['POST', '/api/auth/reset-password', ['email' => $student['email'], 'code' => '12345', 'newPassword' => 'StrongPass!2026'], [], [], 'Thông tin đặt lại mật khẩu không hợp lệ'],
                ['POST', '/api/auth/admin-password-link', ['token' => 'invalid'], [], [], 'Liên kết hoặc mật khẩu không hợp lệ'],
                ['PATCH', '/api/profile', ['grade' => '012'], [], $s, 'Khối lớp không hợp lệ'],
                ['POST', '/api/personalized-learning/roadmap', ['grade' => 9], [], $s, 'Khối lớp không hợp lệ'],
                ['POST', '/api/personalized-learning/roadmap', ['targetExamDate' => '2026-02-29'], [], $s, 'Ngày thi mục tiêu không hợp lệ (YYYY-MM-DD)'],
                ['POST', '/api/admin/accounts/not-an-id/reset-link', [], [], $a, 'ID không hợp lệ'],
                ['POST', '/api/admin/internal-invite', ['fullName' => 'Tên thử', 'email' => 'invalid', 'role' => 'qtnd'], [], $a, 'Họ tên, email hoặc vai trò không hợp lệ'],
                ['POST', '/api/admin/rbac/roles', ['id' => 'invalid.role', 'description' => 'Mô tả thử'], [], $a, 'Mã vai trò (a-z0-9_-) hoặc mô tả không hợp lệ'],
                ['POST', '/api/pre/transactions', ['planId' => 'invalid'], [], $s, 'Gói PRE không hợp lệ'],
                ['PUT', '/api/cms/lessons/bad.id', ['id' => 'bad.id', 'title' => 'Bài thử'], [], $a, 'CMS document invalid or too large'],
                ['DELETE', '/api/cms/lessons/bad.id', null, [], $a, 'Invalid CMS id'],
                ['GET', '/api/admin/sys/audit', null, ['start' => '2026-02-29'], $a, 'Khoảng ngày không hợp lệ'],
            ] as [$method, $uri, $body, $query, $cookies, $message]) {
                $response = $this->httpResponse($method, $uri, $query, $body, ['X-Request-Id' => 'g5-contract'], $cookies);
                self::assertSame(400, $response->getStatusCode(), $uri);
                self::assertSame(['error' => $message, 'code' => 'BAD_REQUEST'], json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR), $uri);
                self::assertSame('g5-contract', $response->headers->get('X-Request-Id'));
                self::assertSame('application/json', $response->headers->get('Content-Type'));
                self::assertSame([], $response->headers->all('Set-Cookie'));
            }
        } finally {
            if ($admin !== null) { $this->cleanupTestAccount($admin['accountId']); }
            $this->cleanupTestAccount($student['accountId']);
        }
    }
}
