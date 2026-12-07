<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

class UnauthorizedException extends AppError
{
    public function __construct(
        string $message = 'Vui lòng đăng nhập để tiếp tục',
        string $errorCode = 'UNAUTHORIZED'
    ) {
        parent::__construct($message, 401, $errorCode);
    }
}
