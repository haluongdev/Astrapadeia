<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

class BadRequestException extends AppError
{
    /**
     * @param array<string, mixed>|null $details
     */
    public function __construct(
        string $message = 'Thông tin yêu cầu không hợp lệ',
        string $errorCode = 'BAD_REQUEST',
        ?array $details = null
    ) {
        parent::__construct($message, 400, $errorCode, $details);
    }
}
