<?php

namespace App\Jobs;

use App\Exceptions\UzumApiException;
use App\Models\MarketplaceConnection;
use App\Models\MarketplaceRecord;
use App\Models\SyncRun;
use App\Services\Analytics\UzumAnalyticsNormalizer;
use App\Services\Uzum\UzumApiClient;
use App\Services\Uzum\UzumPageInspector;
use App\Services\Uzum\UzumPayloadSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Throwable;

class SyncUzumResourceJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 8;

    public int $timeout = 120;

    public function __construct(
        public readonly int $syncRunId,
        public readonly int $connectionId,
        public readonly string $resource,
        public readonly int $page = 0,
        public readonly ?int $dateFromMs = null,
        public readonly ?int $dateToMs = null,
    ) {}

    public function backoff(): array
    {
        return [30, 60, 180, 300, 600, 900];
    }

    public function middleware(): array
    {
        return [
            (new WithoutOverlapping("uzum:{$this->connectionId}:{$this->resource}"))
                ->expireAfter(300)
                ->releaseAfter(20),
        ];
    }

    public function handle(
        UzumPageInspector $inspector,
        UzumAnalyticsNormalizer $normalizer,
        UzumPayloadSanitizer $payloadSanitizer,
    ): void {
        $run = SyncRun::query()->find($this->syncRunId);
        $connection = MarketplaceConnection::query()->find($this->connectionId);

        if (! $run || $run->resource !== $this->resource || ! $connection || $run->marketplace_connection_id !== $connection->id
            || $run->workspace_id !== $connection->workspace_id) {
            return;
        }

        $run->forceFill(['status' => 'running', 'started_at' => $run->started_at ?? now()])->save();

        try {
            $size = (int) ($connection->settings['page_size'] ?? config('services.uzum.page_size', 50));
            $body = (new UzumApiClient($connection->api_token))
                ->page($this->resource, $connection->shop_id, $this->page, $size, $this->dateFromMs, $this->dateToMs);

            $pageInfo = $inspector->inspect($this->resource, $body, $this->page, $size);

            MarketplaceRecord::query()->updateOrCreate(
                [
                    'marketplace_connection_id' => $connection->id,
                    'record_type' => $this->resource,
                    'external_key' => 'page:'.$this->page,
                ],
                [
                    'workspace_id' => $connection->workspace_id,
                    'page_number' => $this->page,
                    'payload' => $payloadSanitizer->sanitize($body),
                    'fetched_at' => now(),
                ],
            );

            $normalizer->normalize($connection, $this->resource, $body);

            $run->increment('pages_processed');
            if ($pageInfo['item_count'] !== null) {
                $run->increment('records_processed', $pageInfo['item_count']);
            }

            $maxPages = (int) config('services.uzum.max_pages_per_run', 500);
            if ($pageInfo['has_more'] === true && $this->page + 1 < $maxPages) {
                self::dispatch(
                    $this->syncRunId,
                    $this->connectionId,
                    $this->resource,
                    $this->page + 1,
                    $this->dateFromMs,
                    $this->dateToMs
                )->onQueue('integrations');

                return;
            }

            if ($pageInfo['has_more'] === null) {
                $cursor = $connection->sync_cursor ?? [];
                $cursor[$this->resource] = [
                    'last_page_fetched' => $this->page,
                    'state' => 'needs_schema_mapping',
                    'updated_at' => now()->toIso8601String(),
                ];
                $connection->forceFill(['sync_cursor' => $cursor])->save();

                $run->forceFill([
                    'status' => 'needs_mapping',
                    'completed_at' => now(),
                    'safe_error' => 'Raw page stored. Verify the documented response collection before enabling pagination.',
                ])->save();

                return;
            }

            if ($pageInfo['has_more'] === true && $this->page + 1 >= $maxPages) {
                $cursor = $connection->sync_cursor ?? [];
                $cursor[$this->resource] = [
                    'last_page_fetched' => $this->page,
                    'state' => 'page_limit_reached',
                    'updated_at' => now()->toIso8601String(),
                ];
                $connection->forceFill(['sync_cursor' => $cursor])->save();

                $run->forceFill([
                    'status' => 'partial',
                    'completed_at' => now(),
                    'safe_error' => 'Configured page limit reached. Increase the limit or resume this resource manually.',
                ])->save();

                return;
            }

            $cursor = $connection->sync_cursor ?? [];
            $cursor[$this->resource] = [
                'last_page_fetched' => $this->page,
                'state' => 'complete',
                'updated_at' => now()->toIso8601String(),
            ];

            $connection->forceFill([
                'sync_cursor' => $cursor,
                'last_successful_sync_at' => now(),
                'status' => 'connected',
            ])->save();

            // Only an empty first and final page proves a zero for the requested window.
            $empty = $this->page === 0 && $pageInfo['item_count'] === 0
                && in_array($this->resource, ['finance_orders', 'finance_expenses'], true)
                && ($this->resource !== 'finance_orders' || in_array($body['totalElements'] ?? 0, [0, '0'], true));
            $run->forceFill([
                'status' => 'succeeded',
                'completed_at' => now(),
                'empty_from_ms' => $empty ? $this->dateFromMs : null,
                'empty_to_ms' => $empty ? $this->dateToMs : null,
            ])->save();
        } catch (UzumApiException $exception) {
            if ($exception->httpStatus === 429) {
                $this->release(max(5, min($exception->retryAfterSeconds ?? 60, 3600)));

                return;
            }

            if (in_array($exception->httpStatus, [400, 401, 403, 404, 422], true)) {
                if (in_array($exception->httpStatus, [401, 403], true)) {
                    $connection->forceFill(['status' => 'error'])->save();
                }

                $run->forceFill([
                    'status' => 'failed',
                    'completed_at' => now(),
                    'error_code' => $exception->errorCode,
                    'safe_error' => 'Uzum rejected this request. Check key permissions, shop selection and current endpoint schema.',
                ])->save();

                Log::warning('Uzum sync rejected by upstream API', [
                    'sync_run_id' => $run->id,
                    'connection_id' => $connection->id,
                    'resource' => $this->resource,
                    'page' => $this->page,
                    'status' => $exception->httpStatus,
                    'error_code' => $exception->errorCode,
                ]);

                return;
            }

            throw $exception;
        }
    }

    public function failed(Throwable $exception): void
    {
        $run = SyncRun::query()->find($this->syncRunId);
        if (! $run) {
            return;
        }

        $code = $exception instanceof UzumApiException ? $exception->errorCode : 'sync_failed';
        $run->forceFill([
            'status' => 'failed',
            'completed_at' => now(),
            'error_code' => $code,
            'safe_error' => 'Uzum sync failed. Check connection and retry; no upstream payload or credentials are stored in logs.',
        ])->save();

        Log::warning('Uzum sync job failed', [
            'sync_run_id' => $this->syncRunId,
            'connection_id' => $this->connectionId,
            'resource' => $this->resource,
            'page' => $this->page,
            'error_code' => $code,
        ]);
    }
}
