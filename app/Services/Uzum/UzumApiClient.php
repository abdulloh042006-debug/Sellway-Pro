<?php

namespace App\Services\Uzum;

use App\Exceptions\UzumApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class UzumApiClient
{
    public const BASE_URL = 'https://api-seller.uzum.uz/api/seller-openapi';

    public function __construct(private readonly string $apiToken)
    {
        if (trim($apiToken) === '') {
            throw new UzumApiException('missing_token', 'Uzum API token is missing.');
        }
    }

    /** Returns the documented shops endpoint response. */
    public function shops(): array
    {
        return $this->get('/v1/shops');
    }

    /**
     * Fetch a documented read-only page.
     *
     * Uzum pages are zero-indexed. shopIds uses OpenAPI style=form, explode=false,
     * therefore it must be serialized as one comma-separated query value.
     */
    public function page(string $resource, string $shopId, int $page = 0, int $size = 50, ?int $dateFromMs = null, ?int $dateToMs = null): array
    {
        abort_unless($page >= 0, 422, 'Page must be zero or greater.');
        $maxSize = $resource === 'stocks' ? 100 : (in_array($resource, ['orders', 'fbs_orders'], true) ? 50 : 100);
        abort_unless($size >= 1 && $size <= $maxSize, 422, "Page size must be between 1 and {$maxSize}.");

        $pagination = ['page' => $page, 'size' => $size];

        return match ($resource) {
            'products' => $this->get('/v1/product/shop/'.rawurlencode($shopId), $pagination),
            'stocks' => $this->get('/v3/fbs/sku/stocks', $pagination),
            'orders' => $this->get('/v2/fbs/orders', $pagination + [
                'shopIds' => $this->shopIds($shopId),
                'status' => 'CREATED',
            ] + $this->dateRangeSeconds($dateFromMs, $dateToMs)),
            'fbs_orders' => $this->get('/v2/fbs/orders', $pagination + [
                'shopIds' => $this->shopIds($shopId),
                'scheme' => 'FBS',
            ] + $this->dateRangeSeconds($dateFromMs, $dateToMs)),
            'fbo_invoices' => $this->get('/v1/shop/'.rawurlencode($shopId).'/invoice', $pagination),
            'finance_orders' => $this->get('/v1/finance/orders', $pagination + [
                'shopIds' => $this->shopIds($shopId),
            ] + $this->dateRange($dateFromMs, $dateToMs)),
            'finance_expenses' => $this->get('/v1/finance/expenses', $pagination + [
                'shopIds' => $this->shopIds($shopId),
            ] + $this->dateRange($dateFromMs, $dateToMs)),
            default => throw new UzumApiException('unsupported_resource', 'Unsupported Uzum read resource.'),
        };
    }

    /**
     * Finance endpoints currently receive the millisecond timestamps produced by UzumSyncWindow.
     *
     * @return array{dateFrom?:int,dateTo?:int}
     */
    private function dateRange(?int $dateFromMs, ?int $dateToMs): array
    {
        if ($dateFromMs === null || $dateToMs === null) {
            return [];
        }

        abort_unless($dateFromMs > 0 && $dateToMs >= $dateFromMs, 422, 'Invalid Uzum date range.');

        return [
            'dateFrom' => $dateFromMs,
            'dateTo' => $dateToMs,
        ];
    }

    /**
     * The FBS orders OpenAPI schema explicitly defines dateFrom/dateTo as Unix seconds.
     * UzumSyncWindow supplies milliseconds, so convert only for this endpoint.
     *
     * @return array{dateFrom?:int,dateTo?:int}
     */
    private function dateRangeSeconds(?int $dateFromMs, ?int $dateToMs): array
    {
        if ($dateFromMs === null || $dateToMs === null) {
            return [];
        }

        abort_unless($dateFromMs > 0 && $dateToMs >= $dateFromMs, 422, 'Invalid Uzum date range.');

        return [
            'dateFrom' => intdiv($dateFromMs, 1000),
            'dateTo' => intdiv($dateToMs, 1000),
        ];
    }

    private function shopIds(string $shopId): string
    {
        // One selected shop per connection; multiple shops can be comma-joined in a future UI.
        return trim($shopId);
    }

    private function get(string $path, array $query = []): array
    {
        try {
            $response = Http::baseUrl(self::BASE_URL)
                ->acceptJson()
                // Uzum Seller expects the raw token value; do not prefix with "Bearer ".
                ->withHeaders(['Authorization' => $this->apiToken])
                ->connectTimeout(5)
                ->timeout(30)
                ->retry(3, 300, function ($exception): bool {
                    if ($exception instanceof ConnectionException) {
                        return true;
                    }

                    // Do not retry invalid-key, permission, or rate-limit responses.
                    return $exception instanceof RequestException
                        && ($exception->response?->serverError() ?? false);
                }, false)
                ->get($path, $query);
        } catch (ConnectionException) {
            Log::warning('Uzum API connection failed', ['path' => $path]);
            throw new UzumApiException('connection_failed', 'Could not connect to Uzum Seller API.');
        }

        if ($response->status() === 429) {
            $retryAfter = (int) ($response->header('Retry-After') ?: 60);
            Log::warning('Uzum API rate limited', ['path' => $path, 'retry_after' => $retryAfter]);
            throw new UzumApiException('rate_limited', 'Uzum API rate limit reached.', 429, $retryAfter);
        }

        if (! $response->successful()) {
            $status = $response->status();
            Log::warning('Uzum API returned an unsuccessful response', [
                'path' => $path,
                'status' => $status,
            ]);

            [$errorCode, $safeMessage] = match ($status) {
                401 => ['invalid_api_token', 'Uzum rejected this API key. Check that it is active and copied correctly.'],
                403 => ['insufficient_permissions', 'Uzum denied access. Check the key permissions and selected shop access.'],
                default => ['upstream_error', 'Uzum Seller API request failed.'],
            };

            throw new UzumApiException($errorCode, $safeMessage, $status);
        }

        $json = $response->json();
        if (! is_array($json)) {
            Log::warning('Uzum API returned a non-JSON response', ['path' => $path, 'status' => $response->status()]);
            throw new UzumApiException('invalid_json', 'Uzum Seller API returned an unexpected response.');
        }

        return $json;
    }
}
