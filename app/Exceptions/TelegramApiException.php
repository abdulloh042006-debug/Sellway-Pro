<?php

namespace App\Exceptions;

use RuntimeException;

class TelegramApiException extends RuntimeException
{
    public function __construct(string $safeMessage = 'Telegram Bot API request failed.')
    {
        parent::__construct($safeMessage);
    }
}
