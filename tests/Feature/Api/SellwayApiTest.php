<?php

namespace Tests\Feature\Api;

use App\Jobs\SyncUzumResourceJob;
use App\Models\MarketplaceConnection;
use App\Models\MarketplaceRecord;
use App\Models\SyncRun;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceSubscription;
use App\Services\Uzum\UzumApiClient;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Tests\TestCase;

class SellwayApiTest extends TestCase
{
    use RefreshDatabase;

    private function workspaceFor(User $user, string $role = 'owner'): Workspace
    {
        $workspace = Workspace::create([
            'name' => 'Workspace '.$user->id,
            'slug' => 'workspace-'.$user->id.'-'.Str::lower(Str::random(5)),
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);
        $workspace->memberships()->create(['user_id' => $user->id, 'role' => $role]);

        return $workspace;
    }

    public function test_unauthenticated_api_request_without_accept_header_returns_json_401(): void
    {
        $this->get('/api/plans')
            ->assertUnauthorized()
            ->assertJson(['message' => 'Unauthenticated.']);
    }

    public function test_local_frontend_preflight_allows_bearer_and_workspace_headers(): void
    {
        config([
            'cors.allowed_origins' => ['http://localhost:4173'],
            'cors.allowed_headers' => [
                'Accept',
                'Authorization',
                'Content-Type',
                'X-Workspace-ID',
                'X-Requested-With',
            ],
        ]);

        $this->call('OPTIONS', '/api/auth/register', [], [], [], [
            'HTTP_ORIGIN' => 'http://localhost:4173',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
            'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'authorization,content-type,x-workspace-id',
        ])
            ->assertNoContent()
            ->assertHeader('access-control-allow-origin', 'http://localhost:4173');
    }

    public function test_subscription_exposes_effective_history_days_for_the_current_plan(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        WorkspaceSubscription::create([
            'workspace_id' => $workspace->id,
            'plan_code' => 'start',
            'analytics_addon' => true,
            'status' => 'active',
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Workspace-ID' => (string) $workspace->id])
            ->getJson('/api/subscription')
            ->assertOk()
            ->assertJsonPath('data.plan_code', 'start')
            ->assertJsonPath('data.history_days', 30);
    }

    public function test_registration_creates_owner_workspace_and_sanctum_token(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Demo Owner',
            'workspace_name' => 'Demo Company',
            'email' => 'owner@example.test',
            'password' => 'StrongPass12345!',
            'password_confirmation' => 'StrongPass12345!',
            'device_name' => 'feature-test',
        ]);

        $response->assertCreated()
            ->assertJsonStructure(['user' => ['id', 'email'], 'token', 'token_type', 'workspaces' => []]);

        $user = User::where('email', 'owner@example.test')->firstOrFail();
        $this->assertDatabaseHas('workspace_memberships', ['user_id' => $user->id, 'role' => 'owner']);
        $this->assertDatabaseHas('workspaces', ['owner_id' => $user->id, 'name' => 'Demo Company']);
        $this->assertCount(1, $user->tokens);
    }

    public function test_database_rejects_cross_workspace_connection_references(): void
    {
        $ownerA = User::factory()->create();
        $ownerB = User::factory()->create();
        $workspaceA = $this->workspaceFor($ownerA);
        $workspaceB = $this->workspaceFor($ownerB);

        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspaceA->id,
            'provider' => 'uzum',
            'name' => 'Store A',
            'shop_id' => '1001',
            'api_token' => 'test-token-that-is-long-enough-to-encrypt',
            'status' => 'connected',
            'is_read_only' => true,
            'created_by' => $ownerA->id,
        ]);

        try {
            SyncRun::create([
                'workspace_id' => $workspaceB->id,
                'marketplace_connection_id' => $connection->id,
                'resource' => 'products',
                'status' => 'queued',
                'idempotency_key' => 'cross-tenant-sync',
            ]);
            $this->fail('Database must reject a connection/workspace mismatch.');
        } catch (QueryException) {
            $this->assertDatabaseCount('sync_runs', 0);
        }

        try {
            MarketplaceRecord::create([
                'workspace_id' => $workspaceB->id,
                'marketplace_connection_id' => $connection->id,
                'record_type' => 'products',
                'external_key' => 'page:0',
                'page_number' => 0,
                'payload' => ['productList' => []],
                'fetched_at' => now(),
            ]);
            $this->fail('Database must reject a record/connection workspace mismatch.');
        } catch (QueryException) {
            $this->assertDatabaseCount('marketplace_records', 0);
        }
    }

    public function test_workspace_header_cannot_be_used_to_read_another_tenants_records(): void
    {
        $owner = User::factory()->create(['email_verified_at' => now()]);
        $other = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($owner);
        $otherWorkspace = $this->workspaceFor($other);

        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'Store',
            'shop_id' => '100',
            'api_token' => 'test-token-that-is-long-enough-to-encrypt',
            'status' => 'connected',
            'is_read_only' => true,
            'created_by' => $owner->id,
        ]);

        MarketplaceRecord::create([
            'workspace_id' => $workspace->id,
            'marketplace_connection_id' => $connection->id,
            'record_type' => 'products',
            'external_key' => 'page:0',
            'page_number' => 0,
            'payload' => ['data' => [['example' => 'private']]],
            'fetched_at' => now(),
        ]);

        $this->actingAs($other, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/records/products')
            ->assertNotFound();

        $this->actingAs($owner, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/records/products')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_foreign_workspace_cannot_test_sync_or_delete_another_workspace_connection(): void
    {
        $ownerA = User::factory()->create(['email_verified_at' => now()]);
        $ownerB = User::factory()->create(['email_verified_at' => now()]);
        $workspaceA = $this->workspaceFor($ownerA);
        $workspaceB = $this->workspaceFor($ownerB);

        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspaceA->id,
            'provider' => 'uzum',
            'name' => 'Private Store A',
            'shop_id' => '1111',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-111111',
            'status' => 'connected',
            'is_read_only' => true,
            'created_by' => $ownerA->id,
        ]);

        $headers = ['X-Workspace-ID' => (string) $workspaceB->id];

        $this->actingAs($ownerB, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/test')
            ->assertNotFound();

        $this->actingAs($ownerB, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/sync')
            ->assertNotFound();

        $this->actingAs($ownerB, 'sanctum')
            ->withHeaders($headers)
            ->deleteJson('/api/connections/'.$connection->id)
            ->assertNotFound();

        $this->assertDatabaseHas('marketplace_connections', ['id' => $connection->id]);
        $this->assertSame(0, SyncRun::count());
    }

    public function test_connection_token_is_encrypted_at_rest_and_never_returned(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        $plain = 'uzum-demo-token-value-that-is-not-real-123456';

        Http::fake([
            UzumApiClient::BASE_URL.'/v1/shops' => Http::response([
                ['id' => 555, 'name' => 'Demo Uzum Shop'],
            ], 200),
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->postJson('/api/connections', [
                'name' => 'Uzum demo shop',
                'shop_id' => '555',
                'api_token' => $plain,
                'read_only' => true,
            ]);

        $response->assertCreated()
            ->assertJsonMissing(['api_token' => $plain])
            ->assertJsonPath('data.read_only', true);

        $stored = DB::table('marketplace_connections')->value('api_token');
        $this->assertNotSame($plain, $stored);
        $this->assertSame($plain, MarketplaceConnection::firstOrFail()->api_token);
    }

    public function test_connection_cannot_attach_a_shop_not_returned_by_the_api_key(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        Http::fake([
            UzumApiClient::BASE_URL.'/v1/shops' => Http::response([
                ['id' => 777, 'name' => 'Other Shop'],
            ], 200),
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->postJson('/api/connections', [
                'name' => 'Unrelated shop',
                'shop_id' => '555',
                'api_token' => 'uzum-demo-token-value-that-is-not-real-123456',
                'read_only' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'shop_not_accessible');

        $this->assertDatabaseCount('marketplace_connections', 0);
    }

    public function test_uzum_token_permission_and_rate_limit_errors_are_actionable(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        Http::fake(function (ClientRequest $request) {
            $token = $request->header('Authorization')[0] ?? '';

            return match ($token) {
                'uzum-invalid-token-123456789' => Http::response([], 401),
                'uzum-no-permissions-12345678' => Http::response([], 403),
                default => Http::response([], 429, ['Retry-After' => '30']),
            };
        });

        $headers = ['X-Workspace-ID' => (string) $workspace->id];

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/marketplaces/uzum/discover', [
                'api_token' => 'uzum-invalid-token-123456789',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'invalid_api_token');

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/marketplaces/uzum/discover', [
                'api_token' => 'uzum-no-permissions-12345678',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'insufficient_permissions');

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/marketplaces/uzum/discover', [
                'api_token' => 'uzum-rate-limited-123456789',
            ])
            ->assertStatus(429)
            ->assertHeader('Retry-After', '30')
            ->assertJsonPath('code', 'rate_limited');
    }

    public function test_start_plan_enforces_shop_limit_and_rejects_duplicate_shop(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        WorkspaceSubscription::create([
            'workspace_id' => $workspace->id,
            'plan_code' => 'start',
            'analytics_addon' => false,
            'status' => 'active',
        ]);

        Http::fake(function (ClientRequest $request) {
            $token = $request->header('Authorization')[0] ?? '';
            $shopId = match ($token) {
                'uzum-shop-token-one-123456789' => '555',
                'uzum-shop-token-duplicate-123456' => '555',
                default => '666',
            };

            return Http::response([['id' => (int) $shopId, 'name' => 'Uzum shop '.$shopId]], 200);
        });

        $headers = ['X-Workspace-ID' => (string) $workspace->id];
        $makeConnection = fn (string $name, string $shopId, string $token) => [
            'name' => $name,
            'shop_id' => $shopId,
            'api_token' => $token,
            'read_only' => true,
        ];

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections', $makeConnection(
                'First shop',
                '555',
                'uzum-shop-token-one-123456789'
            ))
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections', $makeConnection(
                'Duplicate shop',
                '555',
                'uzum-shop-token-duplicate-123456'
            ))
            ->assertConflict()
            ->assertJsonPath('code', 'shop_already_connected');

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections', $makeConnection(
                'Second shop',
                '666',
                'uzum-shop-token-three-123456789'
            ))
            ->assertStatus(402)
            ->assertJsonPath('code', 'shop_limit_reached')
            ->assertJsonPath('shop_limit', 1)
            ->assertJsonPath('shops_used', 1);

        $this->assertDatabaseCount('marketplace_connections', 1);
    }

    public function test_owner_can_test_and_queue_read_only_sync_for_a_connection(): void
    {
        // Other tests reuse SQLite user IDs; isolate this business-logic test from
        // the route throttle bucket so it can assert the duplicate-sync 409 path.
        $this->withoutMiddleware(ThrottleRequests::class);
        Bus::fake();

        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'QA Store',
            'shop_id' => '888',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-998877',
            'status' => 'pending',
            'is_read_only' => true,
            'created_by' => $user->id,
        ]);

        Http::fake([
            UzumApiClient::BASE_URL.'/v1/shops' => Http::response([
                ['id' => 888, 'name' => 'QA Store'],
            ], 200),
        ]);

        $headers = ['X-Workspace-ID' => (string) $workspace->id];

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/test')
            ->assertOk()
            ->assertJsonPath('connection.status', 'connected')
            ->assertJsonMissing(['api_token' => $connection->api_token]);

        $this->assertDatabaseHas('audit_events', [
            'workspace_id' => $workspace->id,
            'event' => 'marketplace.connection.tested',
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/sync')
            ->assertAccepted();

        $this->actingAs($user, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/sync')
            ->assertConflict()
            ->assertJsonPath('code', 'sync_already_running');

        $this->assertSame(4, SyncRun::where('marketplace_connection_id', $connection->id)->count());
        $this->assertDatabaseMissing('sync_runs', [
            'marketplace_connection_id' => $connection->id,
            'resource' => 'stocks',
        ]);
        Bus::assertDispatchedTimes(SyncUzumResourceJob::class, 4);
        Bus::assertDispatched(SyncUzumResourceJob::class, fn ($job) => $job->page === 0 && $job->connectionId === $connection->id);

        $this->assertDatabaseHas('audit_events', [
            'workspace_id' => $workspace->id,
            'event' => 'marketplace.sync.queued',
        ]);
    }

    public function test_discovery_uses_raw_authorization_header_and_does_not_persist_token(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        $token = 'uzum-demo-token-value-that-is-not-real-987654';

        Http::fake([
            UzumApiClient::BASE_URL.'/v1/shops' => Http::response([
                ['id' => 12345, 'name' => 'Demo Uzum Shop'],
            ], 200),
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->postJson('/api/marketplaces/uzum/discover', ['api_token' => $token])
            ->assertOk()
            ->assertJsonPath('shops.0.id', '12345');

        Http::assertSent(function (ClientRequest $request) use ($token) {
            $authorization = $request->header('Authorization')[0] ?? '';

            return $authorization === $token && ! Str::startsWith($authorization, 'Bearer ');
        });

        $this->assertDatabaseCount('marketplace_connections', 0);
    }

    public function test_orders_and_finance_use_zero_based_pages_and_comma_joined_shop_ids(): void
    {
        $token = 'uzum-demo-token-value-that-is-not-real-112233';
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response(['payload' => []], 200),
        ]);

        $client = new UzumApiClient($token);
        $client->page('orders', '12345', 0, 20);
        $client->page('finance_orders', '12345', 0, 20);
        $client->page('finance_expenses', '12345', 0, 20);

        foreach ([
            '/v2/fbs/orders',
            '/v1/finance/orders',
            '/v1/finance/expenses',
        ] as $path) {
            Http::assertSent(function (ClientRequest $request) use ($path, $token) {
                parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

                return str_ends_with((string) parse_url($request->url(), PHP_URL_PATH), $path)
                    && ($query['shopIds'] ?? null) === '12345'
                    && ($query['page'] ?? null) === '0'
                    && ($query['size'] ?? null) === '20'
                    && ($query['status'] ?? 'CREATED') === 'CREATED'
                    && ($request->header('Authorization')[0] ?? '') === $token;
            });
        }
    }

    public function test_sync_job_saves_opaque_page_snapshot_idempotently(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'Store',
            'shop_id' => '42',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-246810',
            'status' => 'connected',
            'is_read_only' => true,
            'settings' => ['page_size' => 2],
            'created_by' => $user->id,
        ]);

        $run = SyncRun::create([
            'workspace_id' => $workspace->id,
            'marketplace_connection_id' => $connection->id,
            'resource' => 'products',
            'status' => 'queued',
            'idempotency_key' => 'test:products:one',
        ]);

        Http::fake([
            UzumApiClient::BASE_URL.'/v1/product/shop/42*' => Http::response([
                'productList' => [['productId' => 42]],
                'totalProductsAmount' => 1,
                'deliveryInfo' => [
                    'customerFullname' => 'Private buyer',
                    'customerPhone' => '+998900000000',
                    'deliveryAddress' => 'Private home address',
                    'deliveryComment' => 'Private delivery note',
                ],
                'customer_email' => 'private@example.test',
            ], 200),
        ]);

        SyncUzumResourceJob::dispatchSync($run->id, $connection->id, 'products', 0);

        $this->assertDatabaseHas('marketplace_records', [
            'marketplace_connection_id' => $connection->id,
            'record_type' => 'products',
            'external_key' => 'page:0',
        ]);

        $storedPayload = MarketplaceRecord::query()->firstOrFail()->payload;
        $this->assertArrayNotHasKey('deliveryInfo', $storedPayload);
        $this->assertArrayNotHasKey('customer_email', $storedPayload);
        $this->assertStringNotContainsString('Private buyer', json_encode($storedPayload));
        $this->assertStringNotContainsString('+998900000000', json_encode($storedPayload));
        $this->assertStringNotContainsString('Private home address', json_encode($storedPayload));
        $this->assertSame('succeeded', $run->fresh()->status);
        $this->assertSame(1, MarketplaceRecord::count());

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/sync-runs')
            ->assertOk()
            ->assertJsonPath('data.0.resource', 'products');

        Http::assertSent(fn (ClientRequest $request) => ($request->header('Authorization')[0] ?? '') === $connection->api_token);
    }

    public function test_signed_email_verification_link_works_without_sanctum_token(): void
    {
        $user = User::factory()->unverified()->create();
        $url = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(30),
            ['id' => $user->id, 'hash' => sha1($user->getEmailForVerification())],
        );

        $this->getJson($url)->assertOk()->assertJsonPath('message', 'Email verified.');
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_login_returns_sanctum_token_and_logout_revokes_it(): void
    {
        $user = User::factory()->create(['password' => 'password']);

        $login = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'feature-test',
        ])->assertOk()->assertJsonStructure(['token', 'user' => ['id', 'email']]);

        $token = $login->json('token');
        $otherDeviceToken = $user->createToken('second-device')->plainTextToken;

        $this->withToken($token)->getJson('/api/auth/me')->assertOk();
        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->withToken($otherDeviceToken)->getJson('/api/auth/me')->assertOk();

        // Logging out on device one must not revoke device two's token.
        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'name' => 'second-device',
        ]);
    }

    public function test_password_reset_notification_uses_frontend_url_and_token_resets_password(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        $existingResponse = $this->postJson('/api/auth/forgot-password', ['email' => $user->email])
            ->assertOk();
        $unknownResponse = $this->postJson('/api/auth/forgot-password', ['email' => 'unknown@example.test'])
            ->assertOk();

        $this->assertSame($existingResponse->json(), $unknownResponse->json());
        Notification::assertSentTo($user, ResetPassword::class);
        $notification = Notification::sent($user, ResetPassword::class)->first();
        $this->assertNotNull($notification);

        $mail = $notification->toMail($user);
        $this->assertStringStartsWith(config('app.frontend_url').'/reset-password?token=', $mail->actionUrl);
        $this->assertStringContainsString('email='.urlencode($user->email), $mail->actionUrl);

        $oldToken = $user->createToken('before-reset')->plainTextToken;
        $oldRememberToken = $user->remember_token;

        $this->postJson('/api/auth/reset-password', [
            'token' => $notification->token,
            'email' => strtoupper($user->email),
            'password' => 'NewStrongPassword123!',
            'password_confirmation' => 'NewStrongPassword123!',
        ])->assertOk();

        $this->assertTrue(Hash::check('NewStrongPassword123!', $user->fresh()->password));
        $this->assertNotSame($oldRememberToken, $user->fresh()->remember_token);
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->withToken($oldToken)->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_unverified_user_cannot_create_an_additional_workspace(): void
    {
        $user = User::factory()->unverified()->create();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/workspaces', ['name' => 'Blocked Workspace'])
            ->assertForbidden();

        $this->assertDatabaseCount('workspaces', 0);
    }

    public function test_registration_rejects_oversized_device_name(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Demo Owner',
            'workspace_name' => 'Demo Company',
            'email' => 'device-name@example.test',
            'password' => 'StrongPass12345!',
            'password_confirmation' => 'StrongPass12345!',
            'device_name' => str_repeat('x', 301),
        ]);

        $response->assertUnprocessable();
        $this->assertDatabaseMissing('users', ['email' => 'device-name@example.test']);
    }

    public function test_scheduled_sync_is_idempotent_and_skips_unmapped_resources(): void
    {
        Bus::fake();
        $this->travelTo(now()->startOfMinute());

        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'Scheduled QA Store',
            'shop_id' => '1002',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-111222',
            'status' => 'connected',
            'is_read_only' => true,
            'sync_cursor' => [
                'products' => ['state' => 'needs_schema_mapping'],
                'stocks' => ['state' => 'page_limit_reached'],
            ],
            'created_by' => $user->id,
        ]);

        Artisan::call('sellway:sync-scheduled');

        $this->assertSame(3, SyncRun::count());
        Bus::assertDispatchedTimes(SyncUzumResourceJob::class, 3);

        Artisan::call('sellway:sync-scheduled');

        $this->assertSame(3, SyncRun::count());
        Bus::assertDispatchedTimes(SyncUzumResourceJob::class, 3);

        $this->travelBack();
    }

    public function test_scheduled_sync_respects_minimum_interval_after_success(): void
    {
        Bus::fake();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);
        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'Recently Synced Store',
            'shop_id' => '1003',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-333444',
            'status' => 'connected',
            'is_read_only' => true,
            'last_successful_sync_at' => now()->subMinutes(20),
            'created_by' => $user->id,
        ]);

        Artisan::call('sellway:sync-scheduled');

        $this->assertSame(0, SyncRun::where('marketplace_connection_id', $connection->id)->count());
        Bus::assertNothingDispatched();
    }

    public function test_operator_can_sync_but_cannot_test_or_delete_connections(): void
    {
        Bus::fake();

        $owner = User::factory()->create(['email_verified_at' => now()]);
        $operator = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($owner);
        $workspace->memberships()->create(['user_id' => $operator->id, 'role' => 'operator']);

        $connection = MarketplaceConnection::create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'Operator Store',
            'shop_id' => '999',
            'api_token' => 'uzum-demo-token-value-that-is-not-real-999999',
            'status' => 'connected',
            'is_read_only' => true,
            'created_by' => $owner->id,
        ]);

        $headers = ['X-Workspace-ID' => (string) $workspace->id];

        $this->actingAs($operator, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/sync')
            ->assertAccepted();

        $this->actingAs($operator, 'sanctum')
            ->withHeaders($headers)
            ->postJson('/api/connections/'.$connection->id.'/test')
            ->assertForbidden();

        $this->actingAs($operator, 'sanctum')
            ->withHeaders($headers)
            ->deleteJson('/api/connections/'.$connection->id)
            ->assertForbidden();

        $this->assertSame(4, SyncRun::where('marketplace_connection_id', $connection->id)->count());
        Bus::assertDispatchedTimes(SyncUzumResourceJob::class, 4);
        $this->assertDatabaseHas('marketplace_connections', ['id' => $connection->id]);
    }

    public function test_analyst_cannot_manage_workspace_members_or_create_connections(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user, 'analyst');

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->getJson('/api/workspace/members')
            ->assertForbidden();

        $this->actingAs($user, 'sanctum')
            ->withHeader('X-Workspace-ID', (string) $workspace->id)
            ->postJson('/api/connections', [
                'name' => 'Not allowed',
                'shop_id' => 'shop-123',
                'api_token' => 'fake-token-long-enough-for-validation-123456',
                'read_only' => true,
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('marketplace_connections', 0);
    }
}
