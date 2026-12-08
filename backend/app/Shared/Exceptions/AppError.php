<?php

declare(strict_types=1);

namespace Scholyx\Shared\Exceptions;

use RuntimeException;

/**
 * Base operational error mapped to HTTP status codes and JSON {"error": ..., "code": ...}.
 */
class AppError extends RuntimeException
{
    public readonly int $statusCode;
    public readonly bool $isOperational;
    public readonly string $errorCode;
    /** @var array<string, mixed>|null */
    public readonly ?array $details;

    /**
     * @param array<string, mixed>|null $details
     */
    public function __construct(
        string $message,
        int $statusCode = 500,
        string $errorCode = 'APP_ERROR',
        ?array $details = null
    ) {
        parent::__construct($message, $statusCode);
        $this->statusCode = $statusCode;
        $this->isOperational = true;
        $this->errorCode = $errorCode;
        $this->details = $details;
    }
}
