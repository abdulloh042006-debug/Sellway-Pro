<?php

namespace App\Services\Telegram;

use App\Exceptions\TelegramApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class TelegramBotClient
{
    private function token(): string
    {
        $token = trim((string) config('services.telegram.bot_token'));

        if ($token === '') {
            throw new TelegramApiException('Telegram bot is not configured.');
        }

        return $token;
    }

    public function sendMessage(
        string $chatId,
        string $text,
        ?string $parseMode = null,
        ?array $replyMarkup = null,
    ): void {
        $payload = [
            'chat_id' => $chatId,
            'text' => $text,
            'disable_web_page_preview' => true,
        ];

        if ($parseMode !== null) {
            $payload['parse_mode'] = $parseMode;
        }

        if ($replyMarkup !== null) {
            $payload['reply_markup'] = $replyMarkup;
        }

        $this->request('sendMessage', $payload);
    }

    public function setWebhook(string $url, string $secret): array
    {
        return $this->request('setWebhook', [
            'url' => $url,
            'secret_token' => $secret,
            'allowed_updates' => ['message'],
            'drop_pending_updates' => false,
        ]);
    }

    public function webhookInfo(): array
    {
        return $this->request('getWebhookInfo');
    }

    private function request(string $method, array $payload = []): array
    {
        $token = $this->token();

        try {
            $response = Http::baseUrl('https://api.telegram.org/bot'.$token.'/')
                ->acceptJson()
                ->asJson()
                ->connectTimeout(5)
                ->timeout(12)
                ->post($method, $payload);
        } catch (ConnectionException) {
            Log::warning('Telegram Bot API connection failed', ['method' => $method]);
            throw new TelegramApiException('Could not connect to Telegram.');
        }

        $body = $response->json();

        if (! $response->successful() || ! is_array($body) || ($body['ok'] ?? false) !== true) {
            // Never log the URL, request headers, payload, Telegram token or response body.
            Log::warning('Telegram Bot API rejected a request', [
                'method' => $method,
                'status' => $response->status(),
            ]);
            throw new TelegramApiException;
        }

        return is_array($body['result'] ?? null) ? $body['result'] : [];
    }
}
