<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

class ForbiddenException extends AppError
{
    public function __construct(
        string $message = 'Không có quyền truy cập',
        string $errorCode = 'FORBIDDEN'
    ) {
        parent::__construct($message, 403, $errorCode);
    }
}
