<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireTelegramVerification
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('services.telegram.require_verification')) {
            return $next($request);
        }

        abort_unless(
            $request->user()?->telegramAccount()->exists(),
            403,
            'Telegram hisobingizni tasdiqlang va keyin qayta urinib ko‘ring.'
        );

        return $next($request);
    }
}
