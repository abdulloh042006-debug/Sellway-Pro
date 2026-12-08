<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\WorkspaceResource;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Google\GoogleIdTokenVerifier;
use App\Services\Telegram\TelegramLinkService;
use App\Services\Telegram\TelegramLoginCodeService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class GoogleAuthController extends Controller
{
    public function __invoke(
        Request $request,
        GoogleIdTokenVerifier $google,
        TelegramLinkService $telegramLinks,
        TelegramLoginCodeService $telegramCodes,
    ) {
        $validated = $request->validate([
            'credential' => ['required', 'string', 'max:8192'],
            'nonce' => ['required', 'string', 'min:16', 'max:128'],
        ]);

        try {
            $claims = $google->verify($validated['credential'], $validated['nonce']);
        } catch (RuntimeException|ConnectionException $exception) {
            report($exception);

            return response()->json([
                'message' => 'Google orqali kirish hozircha sozlanmagan yoki vaqtincha ishlamayapti.',
            ], 503);
        }

        $nonceWasIssued = Cache::pull('google-login-nonce:'.hash('sha256', $validated['nonce']));
        if (! $nonceWasIssued) {
            throw ValidationException::withMessages([
                'nonce' => ['Google login sessiyasi eskirgan. Qayta urinib ko‘ring.'],
            ]);
        }

        [$user, $workspace] = DB::transaction(function () use ($claims) {
            $email = Str::lower(trim($claims['email']));
            $googleUser = User::query()
                ->where('google_id', $claims['sub'])
                ->lockForUpdate()
                ->first();
            $emailUser = User::query()
                ->where('email', $email)
                ->lockForUpdate()
                ->first();

            if ($googleUser && $emailUser && $googleUser->isNot($emailUser)) {
                abort(409, 'Bu Google hisobi boshqa Sellway foydalanuvchisiga bog‘langan. Yordam xizmatiga murojaat qiling.');
            }

            $user = $googleUser ?? $emailUser;

            if ($user && $user->google_id && ! hash_equals($user->google_id, $claims['sub'])) {
                abort(409, 'Bu email boshqa Google hisobiga bog‘langan. Yordam xizmatiga murojaat qiling.');
            }

            if (! $user) {
                $displayName = trim((string) ($claims['name'] ?? ''));
                if ($displayName === '') {
                    $displayName = Str::before($email, '@');
                }

                $user = User::create([
                    'name' => $displayName,
                    'email' => $email,
                    'password' => Str::random(64),
                    'google_id' => $claims['sub'],
                ]);
                $user->forceFill(['email_verified_at' => now()])->save();
            } else {
                $user->forceFill([
                    'email' => $email,
                    'google_id' => $claims['sub'],
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ])->save();
            }

            $workspace = $user->workspaces()->first();

            if (! $workspace) {
                $baseName = trim((string) ($claims['name'] ?? '')) ?: 'Mening do‘konim';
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

            return [$user, $workspace];
        });

        $token = $user->createToken('Sellway Web', ['telegram:pending'])->plainTextToken;
        $telegramLinked = $user->telegramAccount()->exists();
        $telegramLink = $telegramLinked ? null : $telegramLinks->createFor($user);
        $challenge = null;
        $codeSent = false;

        if ($telegramLinked) {
            try {
                $challenge = $telegramCodes->sendFor($user);
                $codeSent = true;
            } catch (\Throwable $exception) {
                report($exception);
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
            'workspaces' => WorkspaceResource::collection(collect([$workspace])),
        ]);
    }
}
