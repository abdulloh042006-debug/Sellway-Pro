<?php

namespace App\Console\Commands;

use App\Exceptions\TelegramApiException;
use App\Services\Telegram\TelegramBotClient;
use Illuminate\Console\Command;

class SetTelegramWebhook extends Command
{
    protected $signature = 'telegram:webhook:set';

    protected $description = 'Register the Sellway Pro Telegram webhook with Telegram';

    public function handle(TelegramBotClient $bot): int
    {
        $appUrl = rtrim((string) config('app.url'), '/');
        $secret = (string) config('services.telegram.webhook_secret');

        if (
            ! str_starts_with($appUrl, 'https://')
            || ! preg_match('/^[A-Za-z0-9_-]{32,256}$/', $secret)
        ) {
            $this->error('Set APP_URL to the public HTTPS URL and configure TELEGRAM_WEBHOOK_SECRET first.');

            return self::FAILURE;
        }

        try {
            $bot->setWebhook($appUrl.'/api/telegram/webhook', $secret);
        } catch (TelegramApiException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info('Telegram webhook successfully registered.');

        return self::SUCCESS;
    }
}
