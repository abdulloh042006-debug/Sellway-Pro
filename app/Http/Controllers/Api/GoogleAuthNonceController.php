<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class GoogleAuthNonceController extends Controller
{
    public function __invoke()
    {
        $nonce = Str::random(64);

        Cache::put(
            'google-login-nonce:'.hash('sha256', $nonce),
            true,
            now()->addMinutes(5),
        );

        return response()->json([
            'nonce' => $nonce,
            'expires_in' => 300,
        ])->header('Cache-Control', 'no-store');
    }
}
