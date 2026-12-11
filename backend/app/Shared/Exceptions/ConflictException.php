<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

class ConflictException extends AppError
{
    public function __construct(
        string $message = 'Dữ liệu đã tồn tại hoặc xảy ra xung đột',
        string $errorCode = 'CONFLICT'
    ) {
        parent::__construct($message, 409, $errorCode);
    }
}
