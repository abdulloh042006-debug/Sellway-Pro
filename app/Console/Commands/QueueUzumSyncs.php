<?php

namespace App\Console\Commands;

use App\Jobs\SyncUzumResourceJob;
use App\Models\MarketplaceConnection;
use App\Models\SyncRun;
use Illuminate\Console\Command;

class QueueUzumSyncs extends Command
{
    protected $signature = 'sellway:sync-scheduled';

    protected $description = 'Queue read-only syncs for active Uzum Seller connections';

    private const RESOURCES = ['products', 'stocks', 'orders', 'finance_orders', 'finance_expenses'];

    public function handle(): int
    {
        MarketplaceConnection::query()
            ->where('provider', 'uzum')
            ->where('status', 'connected')
            ->where('is_read_only', true)
            ->chunkById(100, function ($connections) {
                foreach ($connections as $connection) {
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
                            SyncUzumResourceJob::dispatch($run->id, $connection->id, $resource, 0)
                                ->onQueue('integrations');
                        }
                    }
                }
            });

        $this->info('Read-only Uzum sync jobs queued.');

        return self::SUCCESS;
    }
}
