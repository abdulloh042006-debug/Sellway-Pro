<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireTelegramVerification
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        // Google sessions are issued with telegram:pending and cannot access
        // workspace data until the one-time Telegram code upgrades the token.
        if ($token && ! $token->can('*')) {
            abort(403, 'Telegram orqali yuborilgan tasdiqlash kodini kiriting.');
        }

        if (config('services.telegram.require_verification')) {
            abort_unless(
                $user?->telegramAccount()->exists(),
                403,
                'Telegram hisobingizni ulang va tasdiqlang.'
            );
        }

        return $next($request);
    }
}
