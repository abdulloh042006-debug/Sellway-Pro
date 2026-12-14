<?php

namespace Tests\Unit;

use App\Models\MarketplaceConnection;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceSubscription;
use App\Services\Uzum\UzumSyncWindow;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UzumSyncWindowTest extends TestCase
{
    use RefreshDatabase;

    public function test_sync_window_follows_workspace_plan_history_allowance(): void
    {
        $now = Carbon::parse('2026-12-05 12:30:00', 'Asia/Tashkent');
        $cases = [
            ['start', false, 1],
            ['start', true, 30],
            ['growth', false, 90],
            ['business', false, 365],
        ];

        foreach ($cases as $index => [$planCode, $analyticsAddon, $expectedDays]) {
            $user = User::factory()->create();
            $workspace = Workspace::create([
                'name' => 'Sync window '.$index,
                'slug' => 'sync-window-'.$index,
                'owner_id' => $user->id,
                'timezone' => 'Asia/Tashkent',
            ]);

            WorkspaceSubscription::create([
                'workspace_id' => $workspace->id,
                'plan_code' => $planCode,
                'analytics_addon' => $analyticsAddon,
                'status' => 'active',
            ]);

            $connection = MarketplaceConnection::create([
                'workspace_id' => $workspace->id,
                'provider' => 'uzum',
                'name' => 'Shop '.$index,
                'shop_id' => (string) (1000 + $index),
                'api_token' => 'sync-window-demo-token-'.$index,
                'status' => 'connected',
                'is_read_only' => true,
                'created_by' => $user->id,
            ]);

            $window = (new UzumSyncWindow)->forConnection($connection, $now);

            $expectedFrom = $now->copy()
                ->subDays($expectedDays - 1)
                ->startOfDay()
                ->valueOf();

            $this->assertSame($expectedDays, $window['days']);
            $this->assertSame($expectedFrom, $window['dateFromMs']);
            $this->assertSame($now->valueOf(), $window['dateToMs']);
            $this->assertGreaterThan(1_000_000_000_000, $window['dateFromMs']);
            $this->assertGreaterThanOrEqual($window['dateFromMs'], $window['dateToMs']);
        }
    }
}
