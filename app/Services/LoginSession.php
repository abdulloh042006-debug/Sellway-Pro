<?php

namespace App\Services;

use App\Http\Resources\WorkspaceResource;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Telegram\TelegramLinkService;
use App\Services\Telegram\TelegramLoginCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class LoginSession
{
    public function __construct(private TelegramLinkService $telegramLinks, private TelegramLoginCodeService $telegramCodes) {}

    public function ensureWorkspace(User $user): void
    {
        $workspace = $user->workspaces()->first();

        if (! $workspace) {
            $baseName = trim((string) $user->name) ?: 'Mening do‘konim';
            $workspaceName = $baseName.' — Sellway';
            $baseSlug = Str::slug($workspaceName) ?: 'sellway';
            $slug = $baseSlug;

            while (Workspace::query()->where('slug', $slug)->exists()) {
                $slug = $baseSlug.'-'.Str::lower(Str::random(5));
            }

            $workspace = Workspace::create([
                'name' => $workspaceName,
                'slug' => $slug,
                'owner_id' => $user->id,
                'timezone' => 'Asia/Tashkent',
            ]);

            $workspace->memberships()->create([
                'user_id' => $user->id,
                'role' => 'owner',
            ]);
        }

    }

    public function issue(User $user, string $method): JsonResponse
    {
        abort_unless($user->hasVerifiedEmail(), 403);
        if (! config('services.telegram.require_verification')) {
            return response()->json([
                'user' => $user,
                'token' => $user->createToken('Sellway Web '.$method, ['*'])->plainTextToken,
                'token_type' => 'Bearer',
                'email_verified' => true,
                'telegram_verified' => true,
                'telegram_linked' => $user->telegramAccount()->exists(),
                'workspaces' => WorkspaceResource::collection($user->workspaces),
            ])->header('Cache-Control', 'no-store');
        }
        $token = $user->createToken('Sellway Web '.$method, ['telegram:pending'], now()->addMinutes(15))->plainTextToken;
        $telegramLinked = $user->telegramAccount()->exists();
        $telegramLink = $telegramLinked ? null : $this->telegramLinks->createFor($user);
        $challenge = null;
        $codeSent = false;

        if ($telegramLinked) {
            try {
                $challenge = $this->telegramCodes->sendFor($user);
                $codeSent = true;
            } catch (\Throwable) {
                $codeSent = false;
            }
        }

        return response()->json([
            'user' => $user,
            'token' => $token,
            'token_type' => 'Bearer',
            'email_verified' => true,
            'telegram_verified' => false,
            'telegram_linked' => $telegramLinked,
            'telegram_code_sent' => $codeSent,
            'telegram_challenge' => $challenge,
            'telegram' => $telegramLink,
            'workspaces' => WorkspaceResource::collection(collect()),
        ])->header('Cache-Control', 'no-store');
    }
}
