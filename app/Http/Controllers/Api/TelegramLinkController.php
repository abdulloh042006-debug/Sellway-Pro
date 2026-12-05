<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Telegram\TelegramLinkService;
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
        $account = $request->user()->telegramAccount;

        return response()->json([
            'verified' => $account !== null,
            'account' => $account ? [
                'username' => $account->username,
                'first_name' => $account->first_name,
                'last_name' => $account->last_name,
                'linked_at' => $account->linked_at,
            ] : null,
        ]);
    }

    public function destroy(Request $request)
    {
        $user = $request->user();
        $user->telegramLinkTokens()->whereNull('used_at')->delete();
        $user->telegramAccount()->delete();

        return response()->json(['message' => 'Telegram account unlinked.']);
    }
}
