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
            'n' => 'xEu6be9iTZqF_Gm2pnLXTXOmtO-M9DXP3G0Q5kGVJfXLKWOcAyvlGtxLkTFzYXn6TqJT22n_4vTM0s7BFHPL43Z44sJCU5Qt0KUaaPcE_TNgtgZ8wX16Mcgpyn8Mn8R0_rM7hcrtUoOiJ0lL5zYmqR6Bud2Py148nnaAAo9SAYhpCntpv5e7SCwuAOJN5ltH9cF06RLGKw3qE7pH7sgYRWcZ_01sdwPpJVm_z-tzPUdhkRcK5eZV2NDz7gvXT2RSqi1tqhTWEDQZQb-H4UuppXN0x7ENU6k4yJdc9sR_XNGN7GK3wGP0u0_3dC4Zg3ZFFTDAftJSbzTJ5TlJ_hq2bw',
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

    private function validCredential(): string
    {
        return 'eyJhbGciOiJSUzI1NiIsImtpZCI6InNlbGx3YXktdGVzdC1zaWduaW5nLWtleSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FjY291bnRzLmdvb2dsZS5jb20iLCJhdWQiOiJzZWxsd2F5LWNsaWVudC1pZC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbSIsInN1YiI6Imdvb2dsZS11c2VyLXN1YmplY3QtMTIzIiwiZW1haWwiOiJnb29nbGUtb3duZXJAZXhhbXBsZS50ZXN0IiwiZW1haWxfdmVyaWZpZWQiOnRydWUsIm5hbWUiOiJHb29nbGUgT3duZXIiLCJpYXQiOjE3OTY3MjI4ODYsImV4cCI6MjA1MTIyMjQwMCwibm9uY2UiOiJzZWxsd2F5LXRlc3Qtbm9uY2UtZml4ZWQtMDAxIn0.AKvXyNQTG8e5zR1IlRGzkXfT-WtdH9Hs8zl41DpsNaUQOZkHJJ1znTN1KOt5bGvRPTBhDkgLVln32zfWrNhcfMxWPBp9yCQYYBbQkG1wwiyHLhPh5ELTUkv5Bbz__TYiBKPyJt2xpmF5CX43VYwvX4KY-jU3bQxxDBAJeKr52VAnEF_Tr0oVZXoSXrJSi8QEanQQuA_rH7HKP9eqSkvbwuK1RoJFFvKLl9rTC-cT4lWkJnZ4aZvierzLW88oCawULgwtm7oVhHAAPCMk5sz3RdQiG6sgC0sQmrZbR3INPLUffgO9iSIA6I1usfzh-6_rs8OPT6pwi8-lZw_uzNVe1Q';
    }

    private function wrongAudienceCredential(): string
    {
        return 'eyJhbGciOiJSUzI1NiIsImtpZCI6InNlbGx3YXktdGVzdC1zaWduaW5nLWtleSIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FjY291bnRzLmdvb2dsZS5jb20iLCJhdWQiOiJhbm90aGVyLWNsaWVudC1pZC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbSIsInN1YiI6Imdvb2dsZS11c2VyLXN1YmplY3QtMTIzIiwiZW1haWwiOiJnb29nbGUtb3duZXJAZXhhbXBsZS50ZXN0IiwiZW1haWxfdmVyaWZpZWQiOnRydWUsIm5hbWUiOiJHb29nbGUgT3duZXIiLCJpYXQiOjE3OTY3MjI4ODYsImV4cCI6MjA1MTIyMjQwMCwibm9uY2UiOiJzZWxsd2F5LXRlc3Qtbm9uY2UtZml4ZWQtMDAxIn0.jHecJcXSOTry_TUMPzGFa_nHLm2yLmtvCaqu91NlUIOVSfA-F8tI6RYBWsy5wKcekM6zEAboNyFZwZ4_ENWqLLSdiuQVFi05v7cv0ZLfiEnv4seESH_e2wUzsO98wYFs9GzgbFEV_i0qh0JghEcX6G_rJfnTHhlKEjBKeli9zK7S_AMr1tnDGS3TSncalNnNrWzN5kiRNVJL9uH9ahkYT5bSxZ3lwV3N0zHCXc-xihyc9_fffmz1xuyxMz72MHBg2dkkftJNypLVdVl6hILw7_WxAH2VHeyle37mhGzsjsgmzWypPLbbUY5_UXkM5EIAm1FoK83bebEvdRYFr7J1-g';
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
            'credential' => $this->validCredential(),
            'nonce' => $nonce,
        ])->assertOk()->assertJsonPath('user.id', $existing->id);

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
            'credential' => $this->validCredential(),
            'nonce' => $nonce,
        ])->assertConflict();

        $this->assertDatabaseCount('users', 2);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_google_id_token_signature_and_audience_are_verified(): void
    {
        config(['services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com']);
        $this->fakeGoogleKeys();

        $claims = app(GoogleIdTokenVerifier::class)->verify($this->validCredential(), 'sellway-test-nonce-fixed-001');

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
            'services.google.client_id' => 'sellway-client-id.apps.googleusercontent.com',
            'services.telegram.bot_username' => '',
            'services.telegram.bot_token' => '',
        ]);
        $this->fakeGoogleKeys();

        $nonce = 'sellway-test-nonce-fixed-001';
        Cache::put('google-login-nonce:'.hash('sha256', $nonce), true, now()->addMinutes(5));

        $response = $this->postJson('/api/auth/google', [
            'credential' => $this->validCredential(),
            'nonce' => $nonce,
        ])
            ->assertOk()
            ->assertJsonPath('email_verified', true)
            ->assertJsonPath('telegram_verified', false)
            ->assertJsonPath('telegram_linked', false)
            ->assertJsonPath('telegram.configured', false)
            ->assertJsonCount(0, 'workspaces')
            ->assertJsonStructure(['token', 'user' => ['id', 'email', 'google_id'], 'workspaces']);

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
            'credential' => $this->validCredential(),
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
            'credential' => $this->wrongAudienceCredential(),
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
                preg_match('/kirish kodi: (\d{6})/', (string) ($request['text'] ?? ''), $matches);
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
}
