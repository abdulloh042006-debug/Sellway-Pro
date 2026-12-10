<?php

namespace Tests\Unit;

use App\Exceptions\UzumApiException;
use App\Services\Uzum\UzumApiClient;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class UzumApiClientTest extends TestCase
{
    public function test_shop_scoped_resources_send_shop_ids_and_raw_authorization_header(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        $client = new UzumApiClient('read-only-uzum-api-token-123456789');

        foreach (['orders', 'finance_orders', 'finance_expenses'] as $resource) {
            $client->page($resource, '12345', 2, 25);
        }

        Http::assertSentCount(3);

        foreach ([
            '/v2/fbs/orders',
            '/v1/finance/orders',
            '/v1/finance/expenses',
        ] as $expectedPath) {
            Http::assertSent(function (ClientRequest $request) use ($expectedPath): bool {
                $parts = parse_url($request->url());
                parse_str($parts['query'] ?? '', $query);

                return str_ends_with($parts['path'] ?? '', $expectedPath)
                    && ($query['shopIds'] ?? null) === '12345'
                    && ($query['page'] ?? null) === '2'
                    && ($query['size'] ?? null) === '25'
                    && $request->hasHeader('Authorization', 'read-only-uzum-api-token-123456789')
                    && ! str_starts_with((string) ($request->header('Authorization')[0] ?? ''), 'Bearer ');
            });
        }
    }

    public function test_finance_date_filters_preserve_the_millisecond_window_from_sync(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        $client = new UzumApiClient('read-only-uzum-api-token-123456789');
        $dateFrom = 1796428800000;
        $dateTo = 1796515200000;

        foreach (['finance_orders', 'finance_expenses'] as $resource) {
            $client->page($resource, '12345', 0, 50, $dateFrom, $dateTo);
        }

        Http::assertSentCount(2);

        foreach ([
            '/v1/finance/orders',
            '/v1/finance/expenses',
        ] as $expectedPath) {
            Http::assertSent(function (ClientRequest $request) use ($expectedPath, $dateFrom, $dateTo): bool {
                $parts = parse_url($request->url());
                parse_str($parts['query'] ?? '', $query);

                return str_ends_with($parts['path'] ?? '', $expectedPath)
                    && ($query['dateFrom'] ?? null) === (string) $dateFrom
                    && ($query['dateTo'] ?? null) === (string) $dateTo
                    && ($query['shopIds'] ?? null) === '12345';
            });
        }
    }

    public function test_fbs_order_date_filters_are_converted_from_milliseconds_to_unix_seconds(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        $dateFromMs = 1796428800000;
        $dateToMs = 1796515200000;

        (new UzumApiClient('read-only-uzum-api-token-123456789'))
            ->page('orders', '12345', 0, 50, $dateFromMs, $dateToMs);

        Http::assertSent(function (ClientRequest $request) use ($dateFromMs, $dateToMs): bool {
            $parts = parse_url($request->url());
            parse_str($parts['query'] ?? '', $query);

            return str_ends_with($parts['path'] ?? '', '/v2/fbs/orders')
                && ($query['dateFrom'] ?? null) === (string) intdiv($dateFromMs, 1000)
                && ($query['dateTo'] ?? null) === (string) intdiv($dateToMs, 1000)
                && ($query['shopIds'] ?? null) === '12345'
                && ($query['status'] ?? null) === 'CREATED';
        });
    }

    public function test_stocks_endpoint_uses_only_documented_pagination_parameters(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        (new UzumApiClient('read-only-uzum-api-token-123456789'))
            ->page('stocks', '12345', 2, 25);

        Http::assertSent(function (ClientRequest $request): bool {
            $parts = parse_url($request->url());
            parse_str($parts['query'] ?? '', $query);

            return str_ends_with($parts['path'] ?? '', '/v3/fbs/sku/stocks')
                && ($query['page'] ?? null) === '2'
                && ($query['size'] ?? null) === '25'
                && ! array_key_exists('shopIds', $query)
                && $request->hasHeader('Authorization', 'read-only-uzum-api-token-123456789');
        });
    }

    public function test_product_endpoint_keeps_shop_id_in_path(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        (new UzumApiClient('read-only-uzum-api-token-123456789'))
            ->page('products', '12345', 0, 50);

        Http::assertSent(function (ClientRequest $request): bool {
            return str_ends_with(
                parse_url($request->url(), PHP_URL_PATH) ?: '',
                '/v1/product/shop/12345'
            ) && $request->hasHeader('Authorization', 'read-only-uzum-api-token-123456789');
        });
    }

    public function test_invalid_api_token_response_is_not_retried(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::sequence()
                ->push(['message' => 'Unauthorized'], 401)
                ->push([['id' => 12345, 'name' => 'Unexpected retry']], 200),
        ]);

        try {
            (new UzumApiClient('read-only-uzum-api-token-123456789'))->shops();
            $this->fail('An invalid Uzum API key should be rejected.');
        } catch (UzumApiException $exception) {
            $this->assertSame('invalid_api_token', $exception->errorCode);
        }

        Http::assertSentCount(1);
    }

    public function test_uzum_rate_limit_response_is_not_retried(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::sequence()
                ->push(['message' => 'Rate limited'], 429, ['Retry-After' => '45'])
                ->push([['id' => 12345, 'name' => 'Unexpected retry']], 200),
        ]);

        try {
            (new UzumApiClient('read-only-uzum-api-token-123456789'))->shops();
            $this->fail('A rate-limited Uzum API response should be returned to the caller.');
        } catch (UzumApiException $exception) {
            $this->assertSame('rate_limited', $exception->errorCode);
            $this->assertSame(45, $exception->retryAfterSeconds);
        }

        Http::assertSentCount(1);
    }

    public function test_fulfillment_resources_use_read_only_documented_endpoints(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response(['payload' => ['orders' => [], 'totalAmount' => 0]], 200),
        ]);

        $client = new UzumApiClient('read-only-uzum-api-token-123456789');
        $fromMs = 1796428800000;
        $toMs = 1796515200000;
        $client->page('fbs_orders', '12345', 0, 50, $fromMs, $toMs);
        $client->page('fbo_invoices', '12345', 2, 25);

        Http::assertSentCount(2);
        Http::assertSent(function (ClientRequest $request) use ($fromMs, $toMs): bool {
            $parts = parse_url($request->url());
            parse_str($parts['query'] ?? '', $query);

            return str_ends_with($parts['path'] ?? '', '/v2/fbs/orders')
                && ($query['shopIds'] ?? null) === '12345'
                && ($query['scheme'] ?? null) === 'FBS'
                && ! array_key_exists('status', $query)
                && ($query['dateFrom'] ?? null) === (string) intdiv($fromMs, 1000)
                && ($query['dateTo'] ?? null) === (string) intdiv($toMs, 1000)
                && $request->hasHeader('Authorization', 'read-only-uzum-api-token-123456789');
        });
        Http::assertSent(function (ClientRequest $request): bool {
            $parts = parse_url($request->url());
            parse_str($parts['query'] ?? '', $query);

            return str_ends_with($parts['path'] ?? '', '/v1/shop/12345/invoice')
                && ($query['page'] ?? null) === '2'
                && ($query['size'] ?? null) === '25'
                && $request->hasHeader('Authorization', 'read-only-uzum-api-token-123456789');
        });
    }
}
