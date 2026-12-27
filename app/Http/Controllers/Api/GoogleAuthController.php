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
use Illuminate\Validation\ValidationException;
use RuntimeException;

class GoogleAuthController extends Controller
{
    public function __invoke(
        Request $request,
        GoogleIdTokenVerifier $google,
        LoginSession $sessions,
    ): JsonResponse {
        $claims = $this->claims($request, $google);

        return $this->login($claims, $sessions);
    }

    public function link(Request $request, GoogleIdTokenVerifier $google): JsonResponse
    {
        $claims = $this->claims($request, $google);
        $user = $request->user();
        abort_unless(Str::lower($claims['email']) === $user->email, 409, 'Email manzillari bir xil bo‘lishi kerak.');
        abort_if(User::where('google_id', $claims['sub'])->exists(), 409);
        abort_unless(User::whereKey($user->id)->whereNull('google_id')->update(['google_id' => $claims['sub']]), 409);

        return response()->json(['message' => 'Google hisobi bog‘landi.']);
    }

    private function claims(Request $request, GoogleIdTokenVerifier $google): array
    {
        $validated = $request->validate([
            'credential' => ['required', 'string', 'max:8192'],
            'nonce' => ['required', 'string', 'min:16', 'max:128'],
        ]);

        try {
            $claims = $google->verify($validated['credential'], $validated['nonce']);
        } catch (RuntimeException|ConnectionException $exception) {
            abort(503, 'Google vaqtincha ishlamayapti.');
        }
        $key = 'google-login-nonce:'.hash('sha256', $validated['nonce']);
        $nonceWasIssued = Cache::lock($key.':lock', 10)->get(fn () => Cache::pull($key));
        if (! $nonceWasIssued) {
            throw ValidationException::withMessages([
                'nonce' => ['Google login sessiyasi eskirgan. Qayta urinib ko‘ring.'],
            ]);
        }

        return $claims;
    }

    private function login(array $claims, LoginSession $sessions): JsonResponse
    {
        $user = DB::transaction(function () use ($claims, $sessions) {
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
                abort(409, 'Bu Google hisobi boshqa SavdoPilot foydalanuvchisiga bog‘langan. Yordam xizmatiga murojaat qiling.');
            }

            abort_if(! $googleUser && $emailUser, 409, 'Avval mavjud hisobingizga kiring va profil orqali Google hisobini bog‘lang.');
            $user = $googleUser;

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
                    'google_id' => $claims['sub'],
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ])->save();
            }

            $sessions->ensureWorkspace($user);

            return $user;
        });

        return $sessions->issue($user, 'google');
    }
}
