<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\TelegramApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\WorkspaceResource;
use App\Services\Telegram\TelegramLinkService;
use App\Services\Telegram\TelegramLoginCodeService;
use Illuminate\Http\Request;

class TelegramLinkController extends Controller
{
    public function store(Request $request, TelegramLinkService $links)
    {
        return response()->json([
            'telegram' => $links->createFor($request->user()),
        ]);
    }

    public function status(Request $request)
    {
        $user = $request->user();
        $account = $user->telegramAccount;

        return response()->json([
            'verified' => $account !== null,
            'linked' => $account !== null,
            'login_verified' => (bool) $user->currentAccessToken()?->can('*'),
            'account' => $account && $user->currentAccessToken()?->can('*') ? [
                'username' => $account->username,
                'first_name' => $account->first_name,
                'last_name' => $account->last_name,
                'linked_at' => $account->linked_at,
            ] : null,
        ]);
    }

    public function sendCode(Request $request, TelegramLoginCodeService $codes)
    {
        try {
            return response()->json([
                'challenge' => $codes->sendFor($request->user()),
                'message' => 'Tasdiqlash kodi Telegram botga yuborildi.',
            ]);
        } catch (TelegramApiException) {
            return response()->json([
                'message' => 'Telegram bot xabar yubora olmadi. Bot sozlamalarini tekshiring.',
            ], 503);
        }
    }

    public function verifyCode(Request $request, TelegramLoginCodeService $codes)
    {
        $validated = $request->validate([
            'challenge_id' => ['required', 'string', 'size:64'],
            'code' => ['required', 'digits:6'],
        ]);

        $codes->verify($request->user(), $validated['challenge_id'], $validated['code']);

        $accessToken = $request->user()->currentAccessToken();
        if (! $accessToken || ! method_exists($accessToken, 'forceFill')) {
            abort(401, 'Sessiyani yangilash uchun qayta Google orqali kiring.');
        }

        $accessToken->forceFill(['abilities' => ['*'], 'expires_at' => now()->addDays(7)])->save();

        return response()->json([
            'message' => 'Telegram tasdiqlandi. Sellway Pro hisobingizga xush kelibsiz.',
            'user' => $request->user(),
            'telegram_verified' => true,
            'telegram_linked' => true,
            'workspaces' => WorkspaceResource::collection($request->user()->workspaces),
        ]);
    }

    public function destroy(Request $request)
    {
        $user = $request->user();
        $accessToken = $user->currentAccessToken();
        $requiresOtp = config('services.telegram.require_verification');
        abort_if($requiresOtp && ! $accessToken?->can('*'), 403);
        $user->telegramLinkTokens()->whereNull('used_at')->delete();
        $user->telegramAccount()->delete();
        $user->telegramLoginChallenges()->whereNull('consumed_at')->update(['consumed_at' => now()]);

        if ($requiresOtp && $accessToken && method_exists($accessToken, 'forceFill')) {
            $accessToken->forceFill(['abilities' => ['telegram:pending']])->save();
        }

        return response()->json(['message' => 'Telegram account unlinked.', 'telegram_verified' => ! $requiresOtp && (bool) $accessToken?->can('*')]);
    }
}
