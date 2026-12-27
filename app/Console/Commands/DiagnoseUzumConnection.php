<?php

namespace App\Console\Commands;

use App\Exceptions\UzumApiException;
use App\Models\MarketplaceConnection;
use App\Services\Uzum\UzumApiClient;
use Illuminate\Console\Command;
use Throwable;

class DiagnoseUzumConnection extends Command
{
    protected $signature = 'uzum:diagnose-connection {connectionId}';

    protected $description = 'Run read-only Uzum API checks for a stored workspace connection without exposing its token or payloads';

    public function handle(): int
    {
        $connection = MarketplaceConnection::query()
            ->where('provider', 'uzum')
            ->find($this->argument('connectionId'));

        if (! $connection) {
            $this->error('Uzum connection was not found.');

            return self::FAILURE;
        }

        if (! $connection->is_read_only) {
            $this->error('Refusing to test a connection that is not explicitly read-only.');

            return self::FAILURE;
        }

        $this->info('Running read-only Uzum API checks.');
        $this->line('Connection ID: '.$connection->id);
        $this->line('Stored shop ID: '.$connection->shop_id);
        $this->line('Token value: [not displayed]');

        $client = new UzumApiClient($connection->api_token);

        try {
            $shops = $client->shops();
        } catch (UzumApiException $exception) {
            $this->error('GET /v1/shops failed: '.$exception->errorCode
                .' (HTTP '.($exception->httpStatus ?? 'network').').');

            return self::FAILURE;
        } catch (Throwable $exception) {
            $this->error('GET /v1/shops failed unexpectedly ('.$exception::class.').');

            return self::FAILURE;
        }

        if (! array_is_list($shops)) {
            $this->error('GET /v1/shops returned an unexpected response shape.');

            return self::FAILURE;
        }

        $selectedShop = collect($shops)->first(
            fn ($shop) => is_array($shop)
                && isset($shop['id'])
                && (string) $shop['id'] === (string) $connection->shop_id
        );

        $this->line('GET /v1/shops: OK; accessible shops: '.count($shops));
        $this->line('Selected shop accessible: '.($selectedShop !== null ? 'YES' : 'NO'));

        if ($selectedShop === null) {
            $this->error('The configured shop ID is not returned by this API key.');

            return self::FAILURE;
        }

        $failures = 0;

        foreach (['products', 'stocks', 'orders', 'finance_orders', 'finance_expenses'] as $resource) {
            try {
                $payload = $client->page($resource, (string) $connection->shop_id, 0, 1);
                $summary = $this->summarize($payload);
                $this->line(str_pad($resource, 18).' OK; '.$summary);
            } catch (UzumApiException $exception) {
                $failures++;
                $this->warn(str_pad($resource, 18).' FAILED; '.$exception->errorCode
                    .' (HTTP '.($exception->httpStatus ?? 'network').').');
            } catch (Throwable $exception) {
                $failures++;
                $this->warn(str_pad($resource, 18).' FAILED; unexpected error ('.$exception::class.').');
            }
        }

        $this->newLine();
        $this->info('Read-only diagnostic completed. No records or tokens were changed or printed.');

        return $failures === 0 ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Return response structure only; never print raw seller data.
     */
    private function summarize(array $payload): string
    {
        $parts = ['keys='.implode(',', array_slice(array_map('strval', array_keys($payload)), 0, 10))];

        foreach ($payload as $key => $value) {
            if (! is_array($value)) {
                continue;
            }

            $parts[] = $key.'='.(array_is_list($value) ? 'list('.count($value).')' : 'object');
        }

        return implode('; ', $parts);
    }
}
