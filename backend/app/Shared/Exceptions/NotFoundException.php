<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

class NotFoundException extends AppError
{
    public function __construct(
        string $message = 'Tài nguyên yêu cầu không tồn tại',
        string $errorCode = 'NOT_FOUND'
    ) {
        parent::__construct($message, 404, $errorCode);
    }
}
