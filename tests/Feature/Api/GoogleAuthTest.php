<?php

namespace Tests\Feature\Api;

use App\Models\TelegramAccount;
use App\Models\TelegramLoginChallenge;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Google\GoogleIdTokenVerifier;
use App\Services\Telegram\TelegramLoginCodeService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    use RefreshDatabase;

    private function googleTestKey(): array
    {
        return [
            'kid' => 'sellway-test-signing-key',
            'kty' => 'RSA',
            'alg' => 'RS256',
            'use' => 'sig',
            'n' => 'iPjU6BcpuajKVLY13Mwxdzl5mQiMUzcW8Y1HYvEPxHJs2lT1T7AJ2Tiat-nyZ2QNq7eLXozVbnZUQ9o6KV0Qmp3WYNBDsh9OGQNPueKy4QnDpJunEEompkxtkrr_AnhDKLTcw3COdVX6UAgNBwOJFKbaS_CdRuAQltOw3EZqER8Fifo3umXqMAtn6wz1R9CmoiEYZjLvEXFC4a4itsepE6Psa5CIXUSh-AX33Cn3yTvXbd8-UPrF3U8L3tJg-EoaGOP030Im9w20gWwwkqpwfMTupOwD6bT1SoAKuxp0FU4RHxkeyN92M_WqaHKwIfghMBmWEimRATfYXoic4VwsWw',
            'e' => 'AQAB',
        ];
    }

    private function fakeGoogleKeys(): void
    {
        Cache::forget('google-oidc-public-keys');
        Http::fake([
            'https://www.googleapis.com/oauth2/v3/certs' => Http::response([
                'keys' => [$this->googleTestKey()],
            ], 200),
        ]);
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    /**
     * Sign a fresh Google-like ID token so the issued-at and expiry claims
     * stay valid regardless of when CI runs this test suite.
     */
    private function signedCredential(string $nonce, array $overrides = []): string
    {
        $now = time();
        $claims = array_merge([
            'iss' => 'https://accounts.google.com',
            'aud' => 'sellway-client-id.apps.googleusercontent.com',
            'sub' => 'google-user-subject-123',
            'email' => 'google-owner@example.test',
            'email_verified' => true,
            'name' => 'Google Owner',
            'iat' => $now,
            'exp' => $now + 3600,
            'nonce' => $nonce,
        ], $overrides);

        $header = $this->base64UrlEncode(json_encode([
            'alg' => 'RS256',
            'kid' => 'sellway-test-signing-key',
            'typ' => 'JWT',
        ], JSON_THROW_ON_ERROR));
        $payload = $this->base64UrlEncode(json_encode($claims, JSON_THROW_ON_ERROR));
        $unsigned = $header.'.'.$payload;

        $privateKey = openssl_pkey_get_private(<<<'PEM'
-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCI+NToFym5qMpU
tjXczDF3OXmZCIxTNxbxjUdi8Q/EcmzaVPVPsAnZOJq36fJnZA2rt4tejNVudlRD
2jopXRCandZg0EOyH04ZA0+54rLhCcOkm6cQSiamTG2Suv8CeEMotNzDcI51VfpQ
CA0HA4kUptpL8J1G4BCW07DcRmoRHwWJ+je6ZeowC2frDPVH0KaiIRhmMu8RcULh
riK2x6kTo+xrkIhdRKH4BffcKffJO9dt3z5Q+sXdTwve0mD4ShoY4/TfQib3DbSB
bDCSqnB8xO6k7APptPVKgAq7GnQVThEfGR7I33Yz9apocrAh+CEwGZYSKZEBN9he
iJzhXCxbAgMBAAECggEACxE1Ur4cYaNLxeXQcFNnY8oXEyW9AN71/Ep9YXc3iO3z
Rv46XAKjU76JHHcgs6NCn4SoaYQDnXXzf7qwRwtSqMuRY30wcGyrHhubDi/3uCCB
La8N+U5PKnyzwHlaMCmQyPHkLJPO+Zga2OtC8jV3lrLsodotOxQmWFQpJC3kVWxd
U9lO50yyGuZQobLTMn6osPYsUctsO2glg6ZJgdeNG8weJotYg5gFgeGdvZS32082
oRnYIjZ0ewA6VSvJguKLaTMcluf8/DyG3+Upav/754JU5FMmGuFn0F3Ml/yDllZq
PyySptpwKN9be/0jXxj+EwslcrA8d3BtaejrOaTLkQKBgQC83HnJRqc8aSp/ODEa
2g6bXL70ZZXAzoUk5SUOGM1UpRCqvF340MZa5cVAF5gET1hvAMfBQbO1hGlyYi1p
ZSQuYAPT+CJtpQ0YMl7Is5OoxdyRMHVFhQyxXxMc5Mqj/cZWH1JVZmvdSKBPFayL
TxjWo1Q9Cp0gXbLzyQdsHeWvXQKBgQC5qh57QAkgNi3toQ/knSy7Mt+99wWiuz/e
ogMUB92RN177jYq42p/Ow0Siyv5uVYvHS4SO8cJPBykWoaNjF7S3TALA247K3+ac
rNa+yXWnFyJLaCZwXSOjlpVlMaEVmjBkYr8PWcLl0f33BiqR8R5GlXp0XkL3DVFp
xdVBRSdnFwKBgQCKiA6tHS4+mcWaW9VpJNniDD3ldz5JlzMCxTJRDNBQbmOzWUh0
4m8c7b2qLaRMRQdRJPlhQJhZZS8TwAAfdxj7C2LDcReP5amdPhVYkqCVA82ukiTz
QYz17g9O+mPJtrRtJ7x0+BPW1RcB65wM84/8oQGBZO+sdg5109el7qgz4QKBgAQQ
uIgkV87PwOOyIiH0WxViQMntDb+JcBWU4JJgtbZHSxog+Eeh6dviJK+X2EhcMSpU
+fsTShjm5Dxtn6E81KUq0eidJhxFGMyXcEBPMvdMp2CVUDonn+8mDfFgS9GoRaT9
EIfqhDz6AyCUjvwRFoOfJEZGBhtYvE6fmVLLi9hTAoGBAKDiHIws9ZLMXxiqbUr8
KbFGsr95Dn42pJAqSyL2806/r581Fr4wLy7YlR3yZZjlGnvviJ46mAnR9hFBiNA/
HL0HuikSj42Z5o7M4IzyLi5JJ6vnt5kMuM/ip5GIt5MUsZFJoSmum66xAThZaktq
JL94gSzoZUrQac91KE/ESAib
-----END PRIVATE KEY-----
PEM);

        $this->assertNotFalse($privateKey);

        $signature = '';
        $this->assertTrue(openssl_sign($unsigned, $signature, $privateKey, OPENSSL_ALGO_SHA256));

        return $unsigned.'.'.$this->base64UrlEncode($signature);
    }

    public function test_google_login_reuses_the_matching_existing_google_account(): void
    {
        config([
            'services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com',
            'services.telegram.bot_username' => '',
            'services.telegram.bot_token' => '',
        ]);
        $this->fakeGoogleKeys();

        $existing = User::factory()->create([
            'email' => 'google-owner@example.test',
            'google_id' => 'google-user-subject-123',
            'email_verified_at' => now(),
        ]);
        $nonce = 'sellway-test-nonce-fixed-001';
        Cache::put('google-login-nonce:'.hash('sha256', $nonce), true, now()->addMinutes(5));

        $this->postJson('/api/auth/google', [
            'credential' => $this->signedCredential($nonce),
            'nonce' => $nonce,
        ])->assertOk()->assertJsonPath('user.id', $existing->id)->assertJsonCount(1, 'workspaces');

        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseHas('users', [
            'id' => $existing->id,
            'google_id' => 'google-user-subject-123',
        ]);
    }

    public function test_google_login_refuses_to_merge_two_distinct_existing_accounts(): void
    {
        config(['services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com']);
        $this->fakeGoogleKeys();

        User::factory()->create([
            'email' => 'another-owner@example.test',
            'google_id' => 'google-user-subject-123',
        ]);
        User::factory()->create([
            'email' => 'google-owner@example.test',
            'google_id' => null,
        ]);

        $nonce = 'sellway-test-nonce-fixed-001';
        Cache::put('google-login-nonce:'.hash('sha256', $nonce), true, now()->addMinutes(5));

        $this->postJson('/api/auth/google', [
            'credential' => $this->signedCredential($nonce),
            'nonce' => $nonce,
        ])->assertConflict();

        $this->assertDatabaseCount('users', 2);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_google_id_token_signature_and_audience_are_verified(): void
    {
        config(['services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com']);
        $this->fakeGoogleKeys();

        $claims = app(GoogleIdTokenVerifier::class)->verify($this->signedCredential('sellway-test-nonce-fixed-001'), 'sellway-test-nonce-fixed-001');

        $this->assertSame('google-user-subject-123', $claims['sub']);
        $this->assertSame('google-owner@example.test', $claims['email']);
    }

    public function test_auth_cutover_restricts_previously_issued_unrestricted_user_tokens(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $plainToken = $user->createToken('legacy-browser-session', ['*'])->plainTextToken;
        $storedToken = $user->tokens()->where('name', 'legacy-browser-session')->firstOrFail();

        $this->assertSame(['*'], $storedToken->abilities);

        $migration = require base_path('database/migrations/2026_12_08_140002_restrict_legacy_user_tokens.php');
        $migration->up();

        $this->assertSame(
            ['telegram:pending'],
            $storedToken->fresh()->abilities,
        );

        $this->withToken($plainToken)->getJson('/api/workspaces')->assertForbidden();
    }

    public function test_google_login_creates_a_verified_user_workspace_and_limited_pending_session(): void
    {
        config([
            'services.telegram.require_verification' => true,
            'services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com',
            'services.telegram.bot_username' => '',
            'services.telegram.bot_token' => '',
        ]);
        $this->fakeGoogleKeys();

        $nonce = 'sellway-test-nonce-fixed-001';
        Cache::put('google-login-nonce:'.hash('sha256', $nonce), true, now()->addMinutes(5));

        $response = $this->postJson('/api/auth/google', [
            'credential' => $this->signedCredential($nonce),
            'nonce' => $nonce,
        ])
            ->assertOk()
            ->assertJsonPath('email_verified', true)
            ->assertJsonPath('telegram_verified', false)
            ->assertJsonPath('telegram_linked', false)
            ->assertJsonPath('telegram.configured', false)
            ->assertJsonCount(0, 'workspaces')
            ->assertJsonMissingPath('user.google_id')->assertJsonStructure(['token', 'user' => ['id', 'email'], 'workspaces']);

        $user = User::where('email', 'google-owner@example.test')->firstOrFail();

        $this->assertSame('google-user-subject-123', $user->google_id);
        $this->assertNotNull($user->email_verified_at);
        $this->assertDatabaseHas('workspace_memberships', [
            'user_id' => $user->id,
            'role' => 'owner',
        ]);

        $this->assertSame(['telegram:pending'], $user->tokens()->firstOrFail()->abilities);

        $pendingToken = $response->json('token');
        $this->withToken($pendingToken)->getJson('/api/workspaces')->assertForbidden();

        // The same signed Google ID token cannot be replayed with its consumed nonce.
        $this->postJson('/api/auth/google', [
            'credential' => $this->signedCredential($nonce),
            'nonce' => $nonce,
        ])->assertUnprocessable();
    }

    public function test_google_login_nonce_endpoint_issues_short_lived_random_value(): void
    {
        $first = $this->getJson('/api/auth/google/nonce')
            ->assertOk()
            ->assertJsonPath('expires_in', 300);
        $second = $this->getJson('/api/auth/google/nonce')->assertOk();

        $this->assertSame(64, strlen($first->json('nonce')));
        $this->assertSame(64, strlen($second->json('nonce')));
        $this->assertNotSame($first->json('nonce'), $second->json('nonce'));
    }

    public function test_pending_google_session_cannot_read_workspace_details_from_me_or_telegram_status(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = Workspace::create([
            'name' => 'Private Seller Workspace',
            'slug' => 'private-seller-workspace',
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);
        $workspace->memberships()->create([
            'user_id' => $user->id,
            'role' => 'owner',
        ]);
        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700704',
            'chat_id' => '700704',
            'username' => 'private_telegram',
            'first_name' => 'Private Name',
            'linked_at' => now(),
        ]);

        $pendingToken = $user->createToken('google-session', ['telegram:pending'])->plainTextToken;

        $this->withToken($pendingToken)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('telegram_verified', false)
            ->assertJsonCount(0, 'workspaces');

        $this->withToken($pendingToken)
            ->getJson('/api/auth/telegram/status')
            ->assertOk()
            ->assertJsonPath('linked', true)
            ->assertJsonPath('account', null);
    }

    public function test_google_login_rejects_a_token_for_another_client_id(): void
    {
        config(['services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com']);
        $this->fakeGoogleKeys();

        $this->postJson('/api/auth/google', [
            'credential' => $this->signedCredential('sellway-test-nonce-fixed-001', ['aud' => 'another-client-id.apps.googleusercontent.com']),
            'nonce' => 'sellway-test-nonce-fixed-001',
        ])->assertUnprocessable();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_telegram_one_time_code_upgrades_pending_sanctum_token_after_verification(): void
    {
        config([
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
            'services.telegram.require_verification' => true,
        ]);

        $deliveredCode = null;
        Http::fake(function (ClientRequest $request) use (&$deliveredCode) {
            if (str_ends_with($request->url(), '/sendMessage')) {
                preg_match('/<code>(\d{6})<\/code>/', (string) ($request['text'] ?? ''), $matches);
                $deliveredCode = $matches[1] ?? null;
            }

            return Http::response(['ok' => true, 'result' => ['message_id' => 1]], 200);
        });

        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = Workspace::create([
            'name' => 'OTP Verified Workspace',
            'slug' => 'otp-verified-workspace',
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);
        $workspace->memberships()->create([
            'user_id' => $user->id,
            'role' => 'owner',
        ]);
        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700701',
            'chat_id' => '700701',
            'first_name' => 'Sellway QA',
            'linked_at' => now(),
        ]);

        $pendingToken = $user->createToken('google-session', ['telegram:pending'])->plainTextToken;
        $challenge = app(TelegramLoginCodeService::class)->sendFor($user);

        $this->assertNotNull($deliveredCode);

        Http::assertSent(function (ClientRequest $request) use ($deliveredCode): bool {
            $copyButton = $request['reply_markup']['inline_keyboard'][0][0] ?? [];

            return str_ends_with($request->url(), '/sendMessage')
                && ($request['parse_mode'] ?? null) === 'HTML'
                && ($copyButton['text'] ?? null) === '📋 Kodni nusxalash'
                && ($copyButton['copy_text']['text'] ?? null) === $deliveredCode;
        });

        $storedChallenge = TelegramLoginChallenge::firstOrFail();
        $this->assertNotSame($challenge['challenge_id'], $storedChallenge->challenge_hash);
        $this->assertNotSame($deliveredCode, $storedChallenge->code_hash);

        $this->withToken($pendingToken)
            ->postJson('/api/auth/telegram/verify-code', [
                'challenge_id' => $challenge['challenge_id'],
                'code' => $deliveredCode,
            ])
            ->assertOk()
            ->assertJsonPath('telegram_verified', true)
            ->assertJsonPath('workspaces.0.id', $workspace->id);

        $this->assertNotNull($storedChallenge->fresh()->consumed_at);
        $this->assertSame(['*'], $user->tokens()->firstOrFail()->abilities);
        $this->withToken($pendingToken)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('telegram_verified', true);
    }

    public function test_wrong_telegram_code_counts_toward_attempt_limit(): void
    {
        config(['services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN']);
        Http::fake([
            'https://api.telegram.org/*' => Http::response(['ok' => true, 'result' => ['message_id' => 1]], 200),
        ]);

        $user = User::factory()->create();
        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700702',
            'chat_id' => '700702',
            'linked_at' => now(),
        ]);
        $challenge = app(TelegramLoginCodeService::class)->sendFor($user);

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            try {
                app(TelegramLoginCodeService::class)->verify($user, $challenge['challenge_id'], '000000');
            } catch (ValidationException) {
                // Invalid codes increment the persistent attempt counter.
            }
        }

        $this->assertSame(5, TelegramLoginChallenge::firstOrFail()->fresh()->attempts);
        $this->expectException(ValidationException::class);
        app(TelegramLoginCodeService::class)->verify($user, $challenge['challenge_id'], '123456');
    }

    public function test_prune_command_removes_old_telegram_login_codes(): void
    {
        $user = User::factory()->create();

        $expired = TelegramLoginChallenge::create([
            'user_id' => $user->id,
            'challenge_hash' => str_repeat('e', 64),
            'code_hash' => 'hashed-code',
            'expires_at' => now()->subDays(2),
            'attempts' => 1,
        ]);
        $consumed = TelegramLoginChallenge::create([
            'user_id' => $user->id,
            'challenge_hash' => str_repeat('f', 64),
            'code_hash' => 'hashed-code',
            'expires_at' => now()->addMinutes(5),
            'attempts' => 1,
            'consumed_at' => now()->subDays(8),
        ]);
        $fresh = TelegramLoginChallenge::create([
            'user_id' => $user->id,
            'challenge_hash' => str_repeat('a', 64),
            'code_hash' => 'hashed-code',
            'expires_at' => now()->addMinutes(5),
            'attempts' => 0,
        ]);

        $this->artisan('telegram:prune-links')->assertExitCode(0);

        $this->assertDatabaseMissing('telegram_login_challenges', ['id' => $expired->id]);
        $this->assertDatabaseMissing('telegram_login_challenges', ['id' => $consumed->id]);
        $this->assertDatabaseHas('telegram_login_challenges', ['id' => $fresh->id]);
    }

    public function test_unlinking_telegram_invalidates_pending_code_and_downgrades_session(): void
    {
        config(['services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN']);
        Http::fake([
            'https://api.telegram.org/*' => Http::response(['ok' => true, 'result' => ['message_id' => 1]], 200),
        ]);

        $user = User::factory()->create(['email_verified_at' => now()]);
        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700703',
            'chat_id' => '700703',
            'linked_at' => now(),
        ]);
        $pendingToken = $user->createToken('google-session', ['telegram:pending'])->plainTextToken;
        $challenge = app(TelegramLoginCodeService::class)->sendFor($user);

        $this->withToken($pendingToken)
            ->getJson('/api/auth/telegram/status')
            ->assertOk()
            ->assertJsonPath('verified', true)
            ->assertJsonPath('login_verified', false);

        $this->withToken($pendingToken)
            ->deleteJson('/api/auth/telegram/link')
            ->assertOk();

        $this->assertNotNull(TelegramLoginChallenge::firstOrFail()->fresh()->consumed_at);
        $this->assertSame(['telegram:pending'], $user->tokens()->firstOrFail()->abilities);

        $this->expectException(ValidationException::class);
        app(TelegramLoginCodeService::class)->verify($user, $challenge['challenge_id'], '123456');
    }

    public function test_telegram_oidc_uses_provider_subject_and_rejects_replay(): void
    {
        config(['services.telegram.client_id' => '123456']);
        Http::fake(['https://oauth.telegram.org/.well-known/jwks.json' => Http::response(['keys' => [$this->googleTestKey()]])]);
        $user = User::factory()->create(['telegram_subject' => 'tg-sub']);
        $nonce = $this->getJson('/api/auth/telegram/nonce')->assertOk()->json('nonce');
        $credential = $this->signedCredential($nonce, ['iss' => 'https://oauth.telegram.org', 'aud' => 123456, 'sub' => 'tg-sub', 'email' => null]);
        $this->postJson('/api/auth/telegram/login', compact('credential', 'nonce'))->assertOk()
            ->assertJsonPath('user.id', $user->id)->assertJsonMissingPath('user.telegram_subject');
        $this->postJson('/api/auth/telegram/login', compact('credential', 'nonce'))->assertUnprocessable();
        $nonce = $this->getJson('/api/auth/telegram/nonce')->json('nonce');
        $credential = $this->signedCredential($nonce, ['aud' => '123456', 'sub' => 'tg-sub']);
        $this->postJson('/api/auth/telegram/login', compact('credential', 'nonce'))->assertUnprocessable();
    }

    public function test_google_email_match_requires_explicit_link(): void
    {
        config(['services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com']);
        $this->fakeGoogleKeys();
        $user = User::factory()->create(['email' => 'google-owner@example.test']);
        $nonce = $this->getJson('/api/auth/google/nonce')->json('nonce');
        $credential = $this->signedCredential($nonce);
        $this->postJson('/api/auth/google', compact('credential', 'nonce'))->assertConflict();
        $this->assertNull($user->refresh()->google_id);
        $nonce = $this->getJson('/api/auth/google/nonce')->json('nonce');
        $credential = $this->signedCredential($nonce);
        $this->withToken($user->createToken('session')->plainTextToken)
            ->postJson('/api/auth/google/link', compact('credential', 'nonce'))->assertOk();
        $this->assertSame('google-user-subject-123', $user->refresh()->google_id);
    }

    public function test_telegram_identity_binding_is_explicit_unique_and_revocable(): void
    {
        config(['services.telegram.client_id' => '123456']);
        Http::fake(['https://oauth.telegram.org/.well-known/jwks.json' => Http::response(['keys' => [$this->googleTestKey()]])]);
        $first = User::factory()->create();
        $other = User::factory()->create();
        $credentials = function (): array {
            $nonce = $this->getJson('/api/auth/telegram/nonce')->json('nonce');
            $credential = $this->signedCredential($nonce, ['iss' => 'https://oauth.telegram.org', 'aud' => '123456', 'sub' => 'telegram-owner']);

            return compact('credential', 'nonce');
        };
        $this->postJson('/api/auth/telegram/login', $credentials())->assertForbidden();
        $this->actingAs($first, 'sanctum')->postJson('/api/auth/telegram/identity', $credentials())->assertOk();
        $this->actingAs($other, 'sanctum')->postJson('/api/auth/telegram/identity', $credentials())->assertConflict();
        $this->assertNull($other->refresh()->telegram_subject);
        $this->postJson('/api/auth/telegram/login', $credentials())->assertOk()->assertJsonPath('user.id', $first->id);
        $this->actingAs($first, 'sanctum')->deleteJson('/api/auth/telegram/identity')->assertOk();
        $this->assertNull($first->refresh()->telegram_subject);
        $this->assertSame(0, $first->tokens()->count());
    }
}
