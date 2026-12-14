<?php

namespace App\Console\Commands;

use App\Models\MarketplaceRecord;
use App\Services\Analytics\UzumAnalyticsNormalizer;
use Illuminate\Console\Command;

class BackfillUzumAnalytics extends Command
{
    protected $signature = 'sellway:analytics-backfill
        {--workspace= : Limit backfill to one workspace ID}
        {--connection= : Limit backfill to one marketplace connection ID}';

    protected $description = 'Normalize previously synchronized Uzum finance orders and product pages into analytics tables.';

    public function handle(UzumAnalyticsNormalizer $normalizer): int
    {
        $query = MarketplaceRecord::query()
            ->with(['connection.workspace'])
            ->whereIn('record_type', ['finance_orders', 'products'])
            ->whereHas('connection');

        if ($this->option('workspace')) {
            $query->where('workspace_id', (int) $this->option('workspace'));
        }

        if ($this->option('connection')) {
            $query->where('marketplace_connection_id', (int) $this->option('connection'));
        }

        $processed = 0;
        $skipped = 0;

        $query->chunkById(100, function ($records) use ($normalizer, &$processed, &$skipped): void {
            foreach ($records as $record) {
                if (! $record->connection || ! is_array($record->payload)) {
                    $skipped++;

                    continue;
                }

                $normalizer->normalize($record->connection, $record->record_type, $record->payload);
                $processed++;
            }
        });

        $this->info("Analytics backfill complete. Pages processed: {$processed}; skipped: {$skipped}.");

        return self::SUCCESS;
    }
}
