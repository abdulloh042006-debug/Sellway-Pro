<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\WorkspaceResource;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function me(Request $request)
    {
        $user = $request->user();

        $telegramVerified = (bool) $user->currentAccessToken()?->can('*');

        return response()->json([
            'user' => $user,
            'telegram_login_enabled' => filled($user->telegram_subject),
            'google_login_enabled' => filled($user->google_id),
            'telegram_verified' => $telegramVerified,
            'telegram_linked' => $user->telegramAccount()->exists(),
            'workspaces' => WorkspaceResource::collection(
                $telegramVerified ? $user->workspaces : collect()
            ),
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logged out.']);
    }
}
