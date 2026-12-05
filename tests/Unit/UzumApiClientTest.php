<?php

namespace Tests\Unit;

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

    public function test_date_filters_are_sent_as_unix_milliseconds_to_shop_scoped_resources(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        $client = new UzumApiClient('read-only-uzum-api-token-123456789');
        $dateFrom = 1796428800000;
        $dateTo = 1796515200000;

        foreach (['orders', 'finance_orders', 'finance_expenses'] as $resource) {
            $client->page($resource, '12345', 0, 50, $dateFrom, $dateTo);
        }

        Http::assertSentCount(3);

        foreach ([
            '/v2/fbs/orders',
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
}
