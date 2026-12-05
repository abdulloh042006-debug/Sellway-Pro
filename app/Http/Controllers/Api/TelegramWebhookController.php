<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\TelegramApiException;
use App\Http\Controllers\Controller;
use App\Services\Telegram\TelegramBotClient;
use App\Services\Telegram\TelegramLinkService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TelegramWebhookController extends Controller
{
    public function __invoke(
        Request $request,
        TelegramBotClient $bot,
        TelegramLinkService $links,
    ): JsonResponse {
        $expectedSecret = (string) config('services.telegram.webhook_secret');
        $providedSecret = (string) $request->header('X-Telegram-Bot-Api-Secret-Token', '');

        abort_if($expectedSecret === '', 503, 'Telegram webhook is not configured.');
        abort_unless(hash_equals($expectedSecret, $providedSecret), 403, 'Invalid Telegram webhook secret.');

        $update = $request->json()->all();
        $updateId = filter_var($update['update_id'] ?? null, FILTER_VALIDATE_INT);

        abort_if($updateId === false || $updateId === null || $updateId < 0, 400, 'Invalid Telegram update.');

        // Claim the unique update ID before processing. This closes the race where
        // two concurrent webhook requests both pass an exists() check.
        $claimed = DB::table('telegram_webhook_updates')->insertOrIgnore([
            'update_id' => $updateId,
            'processed_at' => now(),
        ]);

        if ($claimed === 0) {
            return response()->json(['ok' => true, 'duplicate' => true]);
        }

        $message = $update['message'] ?? null;
        $reply = is_array($message) ? $this->replyFor($message, $links) : null;

        try {
            if ($reply !== null) {
                $chatId = (string) data_get($message, 'chat.id');
                $bot->sendMessage($chatId, $reply);
            }
        } catch (TelegramApiException) {
            // Release the claim so Telegram's retry can deliver the response later.
            DB::table('telegram_webhook_updates')->where('update_id', $updateId)->delete();

            return response()->json(['ok' => false, 'message' => 'Telegram delivery temporarily failed.'], 503);
        }

        return response()->json(['ok' => true]);
    }

    private function replyFor(array $message, TelegramLinkService $links): ?string
    {
        $chatId = data_get($message, 'chat.id');
        $chatType = data_get($message, 'chat.type');
        $from = data_get($message, 'from');
        $text = trim((string) data_get($message, 'text', ''));

        if (
            $chatId === null
            || $chatType !== 'private'
            || ! is_array($from)
            || ! isset($from['id'])
            || ($from['is_bot'] ?? false) === true
            || $text === ''
        ) {
            return null;
        }

        if (preg_match('/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([A-Za-z0-9_-]{1,64}))?$/u', $text, $matches) === 1) {
            $plainToken = $matches[1] ?? null;

            if (! $plainToken) {
                return 'Assalomu alaykum! Sellway Pro hisobingizni Telegram orqali tasdiqlash uchun saytdagi Profil → Telegram bo‘limidan bir martalik havola oling va shu botga qayting.';
            }

            $result = $links->consume(
                $plainToken,
                (string) $chatId,
                (string) $from['id'],
                isset($from['username']) ? (string) $from['username'] : null,
                isset($from['first_name']) ? (string) $from['first_name'] : null,
                isset($from['last_name']) ? (string) $from['last_name'] : null,
            );

            return match ($result) {
                'linked' => '✅ Telegram hisobingiz Sellway Pro bilan muvaffaqiyatli bog‘landi. Endi saytga qaytishingiz mumkin.',
                'already_linked' => '✅ Bu Telegram hisobi allaqachon Sellway Pro hisobingizga bog‘langan.',
                'expired' => 'Bu tasdiqlash havolasining muddati tugagan. Saytdan yangi havola oling.',
                'linked_elsewhere' => 'Sellway Pro hisobingiz boshqa Telegram hisobiga bog‘langan. Avval saytdagi Profil → Telegram bo‘limidan uni uzing.',
                'account_conflict' => 'Bu Telegram hisobi boshqa Sellway Pro foydalanuvchisiga bog‘langan. Yordam xizmatiga murojaat qiling.',
                default => 'Tasdiqlash havolasi yaroqsiz yoki ishlatib bo‘lingan. Saytdan yangi havola oling.',
            };
        }

        if (preg_match('/^\/status(?:@[A-Za-z0-9_]+)?$/u', $text) === 1) {
            $account = $links->statusForChat((string) $chatId, (string) $from['id']);

            return $account
                ? "✅ Telegram tasdiqlangan. Sellway Pro hisobi: {$account->user->name}."
                : 'Bu Telegram hali Sellway Pro hisobiga bog‘lanmagan. Saytdan tasdiqlash havolasini oling.';
        }

        if (preg_match('/^\/help(?:@[A-Za-z0-9_]+)?$/u', $text) === 1) {
            return "Sellway Pro tasdiqlash botiga xush kelibsiz.\n\n/start — bir martalik havola orqali Telegramni bog‘lash\n/status — bog‘lanish holatini tekshirish\n/help — yordam";
        }

        return 'Men Sellway Pro hisobini tasdiqlash botiman. Buyruqlar uchun /help ni yuboring.';
    }
}
