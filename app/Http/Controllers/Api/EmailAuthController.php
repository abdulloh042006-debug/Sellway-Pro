<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\LoginSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class EmailAuthController extends Controller
{
    private function email(Request $request): string
    {
        return Str::lower($request->validate(['email' => 'required|string|email:rfc|max:254'])['email']);
    }

    public function register(Request $request): JsonResponse
    {
        return $this->sendLink($this->email($request), 'verify');
    }

    public function forgot(Request $request): JsonResponse
    {
        return $this->sendLink($this->email($request), 'reset');
    }

    private function sendLink(string $email, string $purpose): JsonResponse
    {
        $frontend = rtrim(config('app.frontend_url'), '/');
        $driver = config('mail.mailers.'.config('mail.default').'.transport');
        abort_unless((app()->runningUnitTests() && $driver === 'array') ||
            (in_array($driver, ['smtp', 'ses', 'postmark', 'resend', 'sendmail'], true)
                && (str_starts_with($frontend, 'https://') || app()->isLocal())), 503, 'Email yuborish xizmati sozlanmagan.');

        $response = response()->json(['message' => 'So‘rov mos bo‘lsa, emailingizga 20 daqiqalik havola yuboriladi.'], 202);
        $user = User::whereEmail($email)->first();
        if (($purpose === 'verify' && $user) || ($purpose === 'reset' && ! $user?->hasVerifiedEmail())) {
            return $response;
        }
        if (! Cache::add('mail-cooldown:'.hash('sha256', $purpose.$email), true, 60)) {
            return $response;
        }
        $token = Str::random(64);
        $key = $purpose.':'.hash('sha256', $token);
        Cache::put($key, ['email' => $email, 'version' => $user ? hash('sha256', $user->password) : null], now()->addMinutes(20));
        $link = $frontend.'/login#'.$purpose.'='.$token;
        $title = $purpose === 'verify' ? 'Emailni tasdiqlash' : 'Parolni tiklash';
        try {
            Mail::raw("$title\n$link\nHavola 20 daqiqa amal qiladi. So‘rov sizdan bo‘lmasa, havolani ochmang.",
                fn (Message $message) => $message->to($email)->subject('Sellway Pro · '.$title));
        } catch (\Throwable) {
            Cache::forget($key);
            abort(503, 'Xat yuborilmadi. Keyinroq qayta urinib ko‘ring.');
        }

        return $response;
    }

    private function consume(Request $request, string $purpose): array
    {
        $validated = $request->validate([
            'token' => 'required|string|size:64',
            'password' => ['required', 'string', 'min:12', 'confirmed', function (string $attribute, mixed $value, \Closure $fail): void {
                if (is_string($value) && (strlen($value) > 72 || str_contains($value, "\0"))) {
                    $fail('Parol ko‘pi bilan 72 bayt bo‘lishi kerak.');
                }
            }],
        ]);
        $key = $purpose.':'.hash('sha256', $validated['token']);
        $data = Cache::lock($key.':lock', 10)->get(fn () => Cache::pull($key));
        abort_unless(is_array($data), 422, 'Havola eskirgan yoki ishlatilgan.');

        return $data;
    }

    public function verify(Request $request, LoginSession $sessions): JsonResponse
    {
        $name = $request->validate(['name' => 'required|string|max:100'])['name'];
        $data = $this->consume($request, 'verify');
        DB::transaction(function () use ($request, $name, $data, $sessions): void {
            abort_if(User::whereEmail($data['email'])->exists(), 409, 'Hisob mavjud.');
            $user = User::create(['name' => $name, 'email' => $data['email'], 'password' => Hash::make($request->input('password'))]);
            $user->markEmailAsVerified();
            $sessions->ensureWorkspace($user);
        });

        return response()->json(['message' => 'Email tasdiqlandi. Endi hisobingizga kiring.'], 201);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $this->consume($request, 'reset');
        DB::transaction(function () use ($request, $data): void {
            $user = User::whereEmail($data['email'])->lockForUpdate()->first();
            abort_unless($user && hash_equals($data['version'], hash('sha256', $user->password)), 422, 'Havola eskirgan.');
            $user->forceFill(['password' => Hash::make($request->input('password')), 'remember_token' => null])->save();
            $user->tokens()->delete();
            $user->telegramLinkTokens()->whereNull('used_at')->delete();
            $user->telegramLoginChallenges()->whereNull('consumed_at')->update(['consumed_at' => now()]);
        });

        return response()->json(['message' => 'Parol yangilandi. Yangi parol bilan kiring.']);
    }

    public function login(Request $request, LoginSession $sessions): JsonResponse
    {
        $email = $this->email($request);
        $password = $request->validate(['password' => 'required|string|max:255'])['password'];
        $user = User::whereEmail($email)->first();
        if (! $user?->hasVerifiedEmail() || strlen($password) > 72 || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages(['email' => 'Email yoki parol noto‘g‘ri.']);
        }

        return DB::transaction(function () use ($user, $sessions): JsonResponse {
            $current = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            abort_unless(hash_equals($user->password, $current->password), 401);
            $sessions->ensureWorkspace($current);

            return $sessions->issue($current, 'email');
        });
    }
}
