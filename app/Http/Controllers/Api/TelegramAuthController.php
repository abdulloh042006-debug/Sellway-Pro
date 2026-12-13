<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Google\GoogleIdTokenVerifier;
use App\Services\LoginSession;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class TelegramAuthController extends Controller
{
    public function nonce(): JsonResponse
    {
        abort_unless(config('services.telegram.client_id'), 503, 'Telegram Login sozlanmagan.');
        $nonce = Str::random(64);
        Cache::put('tg-oidc:'.hash('sha256', $nonce), true, 300);

        return response()->json(['nonce' => $nonce])->header('Cache-Control', 'no-store');
    }

    private function subject(Request $request, GoogleIdTokenVerifier $verifier): string
    {
        $data = $request->validate(['credential' => 'required|string|max:8192', 'nonce' => 'required|string|size:64']);
        $key = 'tg-oidc:'.hash('sha256', $data['nonce']);
        abort_unless(Cache::lock($key.':lock', 10)->get(fn () => Cache::pull($key)), 422, 'Qayta urinib ko‘ring.');
        try {
            return $verifier->verifyTelegram($data['credential'], $data['nonce'])['sub'];
        } catch (RuntimeException|ConnectionException) {
            abort(503, 'Telegram Login vaqtincha ishlamayapti.');
        }
    }

    public function link(Request $request, GoogleIdTokenVerifier $verifier): JsonResponse
    {
        $sub = $this->subject($request, $verifier);
        abort_if(User::whereTelegramSubject($sub)->exists(), 409, 'Telegram hisobi avval bog‘langan.');
        abort_unless(User::whereKey($request->user()->id)->whereNull('telegram_subject')->update(['telegram_subject' => $sub]), 409);

        return response()->json(['message' => 'Telegram orqali kirish yoqildi.']);
    }

    public function unlink(Request $request): JsonResponse
    {
        DB::transaction(function () use ($request): void {
            $user = User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $user->forceFill(['telegram_subject' => null])->save();
            $user->tokens()->where('name', 'Sellway Web telegram')->delete();
        });

        return response()->json(['message' => 'Telegram orqali kirish o‘chirildi.']);
    }

    public function login(Request $request, GoogleIdTokenVerifier $verifier, LoginSession $sessions): JsonResponse
    {
        $sub = $this->subject($request, $verifier);

        return DB::transaction(function () use ($sub, $sessions): JsonResponse {
            $user = User::whereTelegramSubject($sub)->lockForUpdate()->first();
            abort_unless($user, 403, 'Avval Google yoki email bilan kiring va profil sozlamalarida Telegram Login’ni bog‘lang.');

            return $sessions->issue($user, 'telegram');
        });
    }
}
