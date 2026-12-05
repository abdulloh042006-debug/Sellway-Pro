<?php

namespace App\Services\Telegram;

use App\Models\TelegramAccount;
use App\Models\TelegramLinkToken;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class TelegramLinkService
{
    public function createFor(User $user): array
    {
        $username = ltrim(trim((string) config('services.telegram.bot_username')), '@');

        $botToken = trim((string) config('services.telegram.bot_token'));

        if ($username === '' || $botToken === '' || ! preg_match('/^[A-Za-z0-9_]{5,32}$/', $username)) {
            return [
                'configured' => false,
                'verified' => $user->telegramAccount()->exists(),
                'deep_link' => null,
                'expires_at' => null,
            ];
        }

        // 32 random bytes produce a Telegram-compatible 64-character deep-link parameter.
        $plainToken = bin2hex(random_bytes(32));
        $expiresAt = now()->addMinutes(max(5, (int) config('services.telegram.link_ttl_minutes', 15)));

        DB::transaction(function () use ($user, $plainToken, $expiresAt) {
            TelegramLinkToken::query()
                ->where('user_id', $user->id)
                ->whereNull('used_at')
                ->delete();

            TelegramLinkToken::create([
                'user_id' => $user->id,
                'token_hash' => hash('sha256', $plainToken),
                'expires_at' => $expiresAt,
            ]);
        });

        return [
            'configured' => true,
            'verified' => $user->telegramAccount()->exists(),
            'bot_username' => $username,
            'deep_link' => 'https://t.me/'.$username.'?start='.$plainToken,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }

    /**
     * Consume a one-time link token. The plaintext value is never stored.
     *
     * @return 'linked'|'already_linked'|'expired'|'invalid'|'linked_elsewhere'|'account_conflict'
     */
    public function consume(
        string $plainToken,
        string $chatId,
        string $telegramUserId,
        ?string $username,
        ?string $firstName,
        ?string $lastName,
    ): string {
        if (! preg_match('/^[A-Za-z0-9_-]{32,64}$/', $plainToken)) {
            return 'invalid';
        }

        return DB::transaction(function () use (
            $plainToken,
            $chatId,
            $telegramUserId,
            $username,
            $firstName,
            $lastName,
        ) {
            $token = TelegramLinkToken::query()
                ->where('token_hash', hash('sha256', $plainToken))
                ->lockForUpdate()
                ->first();

            if (! $token) {
                return 'invalid';
            }

            if ($token->used_at !== null) {
                $linked = TelegramAccount::query()
                    ->where('user_id', $token->user_id)
                    ->where('chat_id', $chatId)
                    ->exists();

                return $linked ? 'already_linked' : 'invalid';
            }

            if ($token->expires_at->isPast()) {
                return 'expired';
            }

            $accountForUser = TelegramAccount::query()
                ->where('user_id', $token->user_id)
                ->lockForUpdate()
                ->first();

            if ($accountForUser && $accountForUser->chat_id !== $chatId) {
                return 'linked_elsewhere';
            }

            $accountForTelegram = TelegramAccount::query()
                ->where(function ($query) use ($chatId, $telegramUserId) {
                    $query->where('chat_id', $chatId)
                        ->orWhere('telegram_user_id', $telegramUserId);
                })
                ->lockForUpdate()
                ->first();

            if ($accountForTelegram && $accountForTelegram->user_id !== $token->user_id) {
                return 'account_conflict';
            }

            if ($accountForUser) {
                $accountForUser->forceFill([
                    'telegram_user_id' => $telegramUserId,
                    'chat_id' => $chatId,
                    'username' => $username,
                    'first_name' => $firstName,
                    'last_name' => $lastName,
                    'linked_at' => now(),
                ])->save();
            } else {
                TelegramAccount::create([
                    'user_id' => $token->user_id,
                    'telegram_user_id' => $telegramUserId,
                    'chat_id' => $chatId,
                    'username' => $username,
                    'first_name' => $firstName,
                    'last_name' => $lastName,
                    'linked_at' => now(),
                ]);
            }

            $token->forceFill(['used_at' => now()])->save();

            return 'linked';
        });
    }

    public function statusForChat(string $chatId, string $telegramUserId): ?TelegramAccount
    {
        return TelegramAccount::query()
            ->with('user:id,name')
            ->where('chat_id', $chatId)
            ->where('telegram_user_id', $telegramUserId)
            ->first();
    }
}
