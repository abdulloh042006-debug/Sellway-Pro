<?php

namespace App\Exceptions;

use RuntimeException;

class UzumApiException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $safeMessage,
        public readonly ?int $httpStatus = null,
        public readonly ?int $retryAfterSeconds = null,
    ) {
        parent::__construct($safeMessage);
    }
}
