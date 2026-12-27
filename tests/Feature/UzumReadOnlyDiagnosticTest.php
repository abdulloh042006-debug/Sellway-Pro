<?php

namespace Tests\Feature;

use App\Models\MarketplaceConnection;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Uzum\UzumApiClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class UzumReadOnlyDiagnosticTest extends TestCase
{
    use RefreshDatabase;

    private function connection(bool $readOnly = true, string $shopId = '129332'): MarketplaceConnection
    {
        $user = User::factory()->create();
        $workspace = Workspace::create([
            'name' => 'Diagnostic workspace',
            'slug' => 'diagnostic-'.Str::lower(Str::random(8)),
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);

        return MarketplaceConnection::query()->create([
            'workspace_id' => $workspace->id,
            'provider' => 'uzum',
            'name' => 'BazarMix diagnostic',
            'shop_id' => $shopId,
            'api_token' => 'diagnostic-only-secret-token',
            'status' => 'pending',
            'is_read_only' => $readOnly,
            'settings' => ['page_size' => 50],
            'created_by' => $user->id,
        ]);
    }

    public function test_diagnostic_checks_shops_and_five_read_resources_without_exposing_token_or_payloads(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([
                ['id' => 129332, 'name' => 'BazarMix'],
            ], 200),
        ]);

        $connection = $this->connection();

        $exitCode = Artisan::call('uzum:diagnose-connection', [
            'connectionId' => (string) $connection->id,
        ]);
        $output = Artisan::output();

        $this->assertSame(0, $exitCode);
        $this->assertStringContainsString('Selected shop accessible: YES', $output);
        $this->assertStringContainsString('products', $output);
        $this->assertStringContainsString('finance_expenses', $output);
        $this->assertStringNotContainsString('diagnostic-only-secret-token', $output);
        $this->assertStringNotContainsString('BazarMix', $output);
        Http::assertSentCount(6);
    }

    public function test_diagnostic_refuses_non_read_only_connections_before_calling_api(): void
    {
        Http::preventStrayRequests();
        Http::fake();

        $connection = $this->connection(readOnly: false);

        $exitCode = Artisan::call('uzum:diagnose-connection', [
            'connectionId' => (string) $connection->id,
        ]);

        $this->assertSame(1, $exitCode);
        Http::assertNothingSent();
    }

    public function test_diagnostic_stops_when_configured_shop_is_not_accessible(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([
                ['id' => 99999, 'name' => 'Other shop'],
            ], 200),
        ]);

        $connection = $this->connection(shopId: '129332');

        $exitCode = Artisan::call('uzum:diagnose-connection', [
            'connectionId' => (string) $connection->id,
        ]);

        $this->assertSame(1, $exitCode);
        Http::assertSentCount(1);
    }
}
