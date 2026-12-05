<?php

namespace Tests\Feature\Api;

use App\Models\TelegramAccount;
use App\Models\TelegramLinkToken;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Telegram\TelegramLinkService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class TelegramBotTest extends TestCase
{
    use RefreshDatabase;

    private function workspaceFor(User $user): Workspace
    {
        $workspace = Workspace::create([
            'name' => 'Telegram QA',
            'slug' => 'telegram-qa-'.$user->id.'-'.Str::lower(Str::random(5)),
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);
        $workspace->memberships()->create(['user_id' => $user->id, 'role' => 'owner']);

        return $workspace;
    }

    private function fakeTelegramApi(): void
    {
        Http::fake([
            'https://api.telegram.org/*' => Http::response([
                'ok' => true,
                'result' => ['message_id' => 1],
            ], 200),
        ]);
    }

    public function test_registration_includes_a_one_time_telegram_deep_link_when_configured(): void
    {
        config([
            'services.telegram.bot_username' => 'SellwayProTestBot',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
            'services.telegram.link_ttl_minutes' => 15,
        ]);

        $this->fakeTelegramApi();

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Telegram Owner',
            'workspace_name' => 'Telegram Workspace',
            'email' => 'telegram-owner@example.test',
            'password' => 'StrongPass12345!',
            'password_confirmation' => 'StrongPass12345!',
            'device_name' => 'telegram-test',
        ])->assertCreated()
            ->assertJsonPath('telegram.configured', true)
            ->assertJsonPath('telegram.verified', false);

        $deepLink = $response->json('telegram.deep_link');
        $this->assertStringStartsWith('https://t.me/SellwayProTestBot?start=', $deepLink);

        parse_str((string) parse_url($deepLink, PHP_URL_QUERY), $query);
        $plainToken = $query['start'] ?? '';
        $storedHash = TelegramLinkToken::where('user_id', $response->json('user.id'))->value('token_hash');

        $this->assertSame(64, strlen($plainToken));
        $this->assertSame(hash('sha256', $plainToken), $storedHash);
        $this->assertNotSame($plainToken, $storedHash);
    }

    public function test_private_start_message_verifies_the_telegram_account(): void
    {
        config([
            'services.telegram.bot_username' => 'SellwayProTestBot',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
            'services.telegram.webhook_secret' => 'test-webhook-secret-value-0123456789',
        ]);

        $this->fakeTelegramApi();

        $user = User::factory()->create(['email_verified_at' => now()]);
        $link = app(TelegramLinkService::class)->createFor($user);
        parse_str((string) parse_url($link['deep_link'], PHP_URL_QUERY), $query);
        $plainToken = $query['start'];

        $this->postJson('/api/telegram/webhook', [
            'update_id' => 900001,
            'message' => [
                'message_id' => 1,
                'text' => '/start '.$plainToken,
                'chat' => ['id' => 700100, 'type' => 'private'],
                'from' => [
                    'id' => 700100,
                    'is_bot' => false,
                    'first_name' => 'QA Telegram',
                    'username' => 'qa_telegram_user',
                ],
            ],
        ], [
            'X-Telegram-Bot-Api-Secret-Token' => 'test-webhook-secret-value-0123456789',
        ])->assertOk()->assertJsonPath('ok', true);

        $this->assertDatabaseHas('telegram_accounts', [
            'user_id' => $user->id,
            'telegram_user_id' => '700100',
            'chat_id' => '700100',
            'username' => 'qa_telegram_user',
        ]);
        $this->assertNotNull($user->fresh()->telegramAccount->linked_at);
        $this->assertNotNull(TelegramLinkToken::firstOrFail()->used_at);
        $this->assertDatabaseHas('telegram_webhook_updates', ['update_id' => 900001]);

        Http::assertSent(function (ClientRequest $request) {
            return str_ends_with($request->url(), '/sendMessage')
                && ($request['chat_id'] ?? null) == 700100
                && str_contains((string) ($request['text'] ?? ''), 'muvaffaqiyatli bog‘landi');
        });
    }

    public function test_webhook_secret_is_required_and_invalid_secret_does_not_link_user(): void
    {
        config([
            'services.telegram.bot_username' => 'SellwayProTestBot',
            'services.telegram.webhook_secret' => 'correct-secret-value-123456789',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
        ]);

        $user = User::factory()->create();
        $link = app(TelegramLinkService::class)->createFor($user);
        parse_str((string) parse_url((string) $link['deep_link'], PHP_URL_QUERY), $query);

        $this->postJson('/api/telegram/webhook', [
            'update_id' => 900002,
            'message' => [
                'text' => '/start '.$query['start'],
                'chat' => ['id' => 700200, 'type' => 'private'],
                'from' => ['id' => 700200],
            ],
        ], [
            'X-Telegram-Bot-Api-Secret-Token' => 'wrong-secret',
        ])->assertForbidden();

        $this->assertDatabaseCount('telegram_accounts', 0);
        $this->assertDatabaseCount('telegram_webhook_updates', 0);
    }

    public function test_expired_link_is_rejected_without_linking(): void
    {
        config([
            'services.telegram.bot_username' => 'SellwayProTestBot',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
            'services.telegram.webhook_secret' => 'test-webhook-secret-value-0123456789',
        ]);
        $this->fakeTelegramApi();

        $user = User::factory()->create();
        $link = app(TelegramLinkService::class)->createFor($user);
        parse_str((string) parse_url((string) $link['deep_link'], PHP_URL_QUERY), $query);
        TelegramLinkToken::firstOrFail()->forceFill(['expires_at' => now()->subMinute()])->save();

        $this->postJson('/api/telegram/webhook', [
            'update_id' => 900003,
            'message' => [
                'text' => '/start '.$query['start'],
                'chat' => ['id' => 700300, 'type' => 'private'],
                'from' => ['id' => 700300, 'first_name' => 'Expired'],
            ],
        ], [
            'X-Telegram-Bot-Api-Secret-Token' => 'test-webhook-secret-value-0123456789',
        ])->assertOk();

        $this->assertDatabaseCount('telegram_accounts', 0);
        Http::assertSent(fn (ClientRequest $request) => str_contains((string) ($request['text'] ?? ''), 'muddati tugagan'));
    }

    public function test_replayed_webhook_update_is_acknowledged_without_sending_duplicate_message(): void
    {
        config([
            'services.telegram.webhook_secret' => 'test-webhook-secret-value-0123456789',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
        ]);
        $this->fakeTelegramApi();

        $payload = [
            'update_id' => 900004,
            'message' => [
                'text' => '/help',
                'chat' => ['id' => 700400, 'type' => 'private'],
                'from' => ['id' => 700400],
            ],
        ];
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => 'test-webhook-secret-value-0123456789'];

        $this->postJson('/api/telegram/webhook', $payload, $headers)->assertOk();
        $this->postJson('/api/telegram/webhook', $payload, $headers)
            ->assertOk()
            ->assertJsonPath('duplicate', true);

        Http::assertSentCount(1);
        $this->assertDatabaseCount('telegram_webhook_updates', 1);
    }

    public function test_failed_telegram_delivery_releases_update_for_retry(): void
    {
        config([
            'services.telegram.webhook_secret' => 'test-webhook-secret-value-0123456789',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
        ]);

        $sequence = Http::fakeSequence();
        $sequence->push(['ok' => false, 'description' => 'Temporary Telegram failure'], 500)
            ->push(['ok' => true, 'result' => ['message_id' => 2]], 200);

        $payload = [
            'update_id' => 900006,
            'message' => [
                'text' => '/help',
                'chat' => ['id' => 700800, 'type' => 'private'],
                'from' => ['id' => 700800],
            ],
        ];
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => 'test-webhook-secret-value-0123456789'];

        $this->postJson('/api/telegram/webhook', $payload, $headers)->assertStatus(503);
        $this->assertDatabaseMissing('telegram_webhook_updates', ['update_id' => 900006]);

        $this->postJson('/api/telegram/webhook', $payload, $headers)->assertOk();
        $this->assertDatabaseHas('telegram_webhook_updates', ['update_id' => 900006]);

        Http::assertSentCount(2);
    }

    public function test_same_telegram_identity_cannot_be_linked_to_two_sellway_users(): void
    {
        config([
            'services.telegram.bot_username' => 'SellwayProTestBot',
            'services.telegram.webhook_secret' => 'test-webhook-secret-value-0123456789',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
        ]);
        $this->fakeTelegramApi();

        $firstUser = User::factory()->create();
        TelegramAccount::create([
            'user_id' => $firstUser->id,
            'telegram_user_id' => '700500',
            'chat_id' => '700500',
            'username' => 'already_linked',
            'first_name' => 'First',
            'linked_at' => now(),
        ]);

        $secondUser = User::factory()->create();
        $link = app(TelegramLinkService::class)->createFor($secondUser);
        parse_str((string) parse_url((string) $link['deep_link'], PHP_URL_QUERY), $query);

        $this->postJson('/api/telegram/webhook', [
            'update_id' => 900005,
            'message' => [
                'text' => '/start '.$query['start'],
                'chat' => ['id' => 700500, 'type' => 'private'],
                'from' => ['id' => 700500, 'username' => 'already_linked'],
            ],
        ], [
            'X-Telegram-Bot-Api-Secret-Token' => 'test-webhook-secret-value-0123456789',
        ])->assertOk();

        $this->assertDatabaseCount('telegram_accounts', 1);
        $this->assertDatabaseHas('telegram_accounts', ['user_id' => $firstUser->id, 'chat_id' => '700500']);
        $this->assertDatabaseMissing('telegram_accounts', ['user_id' => $secondUser->id]);
    }

    public function test_unlink_revokes_unused_telegram_deep_links(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700700',
            'chat_id' => '700700',
            'first_name' => 'Linked',
            'linked_at' => now(),
        ]);
        TelegramLinkToken::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', 'unused-one-time-secret'),
            'expires_at' => now()->addMinutes(15),
        ]);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/auth/telegram/link')
            ->assertOk();

        $this->assertDatabaseMissing('telegram_accounts', ['user_id' => $user->id]);
        $this->assertDatabaseMissing('telegram_link_tokens', ['user_id' => $user->id]);
    }

    public function test_telegram_webhook_set_command_registers_https_endpoint(): void
    {
        config([
            'app.url' => 'https://sellway-pro.example.test',
            'services.telegram.bot_token' => '123456:FAKE_TEST_BOT_TOKEN',
            'services.telegram.webhook_secret' => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        ]);

        Http::fake([
            'https://api.telegram.org/*' => Http::response(['ok' => true, 'result' => true], 200),
        ]);

        $this->artisan('telegram:webhook:set')->assertExitCode(0);

        Http::assertSent(function (ClientRequest $request) {
            return str_ends_with($request->url(), '/setWebhook')
                && ($request['url'] ?? null) === 'https://sellway-pro.example.test/api/telegram/webhook'
                && ($request['secret_token'] ?? null) === config('services.telegram.webhook_secret');
        });
    }

    public function test_telegram_requirement_can_be_enabled_for_workspace_api_routes(): void
    {
        config(['services.telegram.require_verification' => true]);

        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/connections')
            ->assertForbidden();

        TelegramAccount::create([
            'user_id' => $user->id,
            'telegram_user_id' => '700600',
            'chat_id' => '700600',
            'first_name' => 'Verified',
            'linked_at' => now(),
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/connections')
            ->assertOk();
    }
}
