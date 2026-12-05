<?php

namespace App\Console\Commands;

use App\Jobs\SyncUzumResourceJob;
use App\Models\MarketplaceConnection;
use App\Models\SyncRun;
use App\Services\Uzum\UzumSyncWindow;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class QueueUzumSyncs extends Command
{
    protected $signature = 'sellway:sync-scheduled';

    protected $description = 'Queue read-only syncs for active Uzum Seller connections';

    private const RESOURCES = ['products', 'orders', 'finance_orders', 'finance_expenses'];

    public function handle(UzumSyncWindow $syncWindow): int
    {
        MarketplaceConnection::query()
            ->where('provider', 'uzum')
            ->where('status', 'connected')
            ->where('is_read_only', true)
            ->chunkById(100, function ($connections) use ($syncWindow) {
                foreach ($connections as $candidate) {
                    DB::transaction(function () use ($candidate, $syncWindow) {
                        // Serialize scheduled and manual batches per connection. A slow
                        // free worker must not accumulate new 15-minute sync batches.
                        $connection = MarketplaceConnection::query()
                            ->whereKey($candidate->id)
                            ->lockForUpdate()
                            ->first();

                        if (! $connection || $connection->status !== 'connected' || ! $connection->is_read_only) {
                            return;
                        }

                        $minimumInterval = max(1, (int) config('services.uzum.sync_min_interval_minutes', 60));
                        if ($connection->last_successful_sync_at?->greaterThan(now()->subMinutes($minimumInterval))) {
                            return;
                        }

                        $hasActiveRuns = SyncRun::query()
                            ->where('marketplace_connection_id', $connection->id)
                            ->whereIn('status', ['queued', 'running'])
                            ->exists();

                        if ($hasActiveRuns) {
                            return;
                        }

                        $window = $syncWindow->forConnection($connection);

                        foreach (self::RESOURCES as $resource) {
                            $resourceState = data_get($connection->sync_cursor, $resource.'.state');
                            if (in_array($resourceState, ['needs_schema_mapping', 'page_limit_reached'], true)) {
                                continue;
                            }

                            $key = 'scheduled:'.$resource.':'.now()->format('YmdHi');
                            $run = SyncRun::firstOrCreate(
                                [
                                    'marketplace_connection_id' => $connection->id,
                                    'idempotency_key' => $key,
                                ],
                                [
                                    'workspace_id' => $connection->workspace_id,
                                    'resource' => $resource,
                                    'status' => 'queued',
                                ]
                            );

                            if ($run->wasRecentlyCreated) {
                                SyncUzumResourceJob::dispatch(
                                    $run->id,
                                    $connection->id,
                                    $resource,
                                    0,
                                    $window['dateFromMs'],
                                    $window['dateToMs']
                                )->onQueue('integrations')->afterCommit();
                            }
                        }
                    });
                }
            });

        $this->info('Read-only Uzum sync jobs queued.');

        return self::SUCCESS;
    }
}
