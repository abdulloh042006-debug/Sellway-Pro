<?php

namespace App\Services\Telegram;

use App\Exceptions\TelegramApiException;
use App\Models\TelegramLoginChallenge;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class TelegramLoginCodeService
{
    public function __construct(private readonly TelegramBotClient $bot) {}

    public function sendFor(User $user): array
    {
        $account = $user->telegramAccount;
        if (! $account) {
            throw ValidationException::withMessages([
                'telegram' => ['Avval Sellway Pro hisobingizga Telegram botni ulang.'],
            ]);
        }

        $plainChallenge = bin2hex(random_bytes(32));
        $code = (string) random_int(100000, 999999);
        $expiresAt = now()->addMinutes(5);

        $challenge = DB::transaction(function () use ($user, $plainChallenge, $code, $expiresAt) {
            TelegramLoginChallenge::query()
                ->where('user_id', $user->id)
                ->whereNull('consumed_at')
                ->update(['consumed_at' => now()]);

            return TelegramLoginChallenge::create([
                'user_id' => $user->id,
                'challenge_hash' => hash('sha256', $plainChallenge),
                'code_hash' => Hash::make($code),
                'expires_at' => $expiresAt,
                'attempts' => 0,
            ]);
        });

        try {
            $this->bot->sendMessage(
                $account->chat_id,
                "🔐 <b>Sellway Pro kirish kodi:</b>\n\n<code>{$code}</code>\n\n⏳ Amal qilish muddati: <b>5 daqiqa</b>.\n🔒 Xavfsizlik uchun bu kodni hech kimga bermang.",
                'HTML',
                [
                    'inline_keyboard' => [
                        [
                            [
                                'text' => '📋 Kodni nusxalash',
                                'copy_text' => ['text' => $code],
                            ],
                        ],
                    ],
                ],
            );
        } catch (TelegramApiException $exception) {
            $challenge->delete();
            throw $exception;
        }

        return [
            'challenge_id' => $plainChallenge,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }

    public function verify(User $user, string $plainChallenge, string $code): void
    {
        if (! $user->telegramAccount()->exists()) {
            throw ValidationException::withMessages([
                'telegram' => ['Telegram hisobingiz ulangan emas. Qayta ulang va yangi kod so‘rang.'],
            ]);
        }

        $result = DB::transaction(function () use ($user, $plainChallenge, $code) {
            $challenge = TelegramLoginChallenge::query()
                ->where('user_id', $user->id)
                ->where('challenge_hash', hash('sha256', $plainChallenge))
                ->lockForUpdate()
                ->first();

            if (! $challenge || $challenge->consumed_at || $challenge->expires_at->isPast() || $challenge->attempts >= 5) {
                return 'expired';
            }

            $challenge->increment('attempts');

            if (! Hash::check($code, $challenge->code_hash)) {
                return 'incorrect';
            }

            $challenge->forceFill(['consumed_at' => now()])->save();

            return 'verified';
        });

        if ($result !== 'verified') {
            throw ValidationException::withMessages([
                'code' => [$result === 'expired'
                    ? 'Kod eskirgan yoki urinishlar soni tugagan. Yangi kod so‘rang.'
                    : 'Tasdiqlash kodi noto‘g‘ri.'],
            ]);
        }
    }
}
