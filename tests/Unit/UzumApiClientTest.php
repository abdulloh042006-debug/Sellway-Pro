<?php

namespace Tests\Unit;

use App\Services\Uzum\UzumApiClient;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\TestCase;

class UzumApiClientTest extends TestCase
{
    public function test_shop_scoped_resources_send_shop_ids_and_raw_authorization_header(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            UzumApiClient::BASE_URL.'/*' => Http::response([], 200),
        ]);

        $client = new UzumApiClient('read-only-uzum-api-token-123456789');

        foreach (['stocks', 'orders', 'finance_orders', 'finance_expenses'] as $resource) {
            $client->page($resource, '12345', 2, 25);
        }

        Http::assertSentCount(4);

        foreach ([
            '/v3/fbs/sku/stocks',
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
