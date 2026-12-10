<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsExpenseItem;
use App\Models\AnalyticsOrderItem;
use App\Models\AnalyticsProductSnapshot;
use App\Models\MarketplaceConnection;
use Carbon\Carbon;

class UzumAnalyticsNormalizer
{
    public function normalize(MarketplaceConnection $connection, string $resource, array $body): void
    {
        match ($resource) {
            'finance_orders' => $this->normalizeFinanceOrders($connection, $body),
            'finance_expenses' => $this->normalizeFinanceExpenses($connection, $body),
            'products' => $this->normalizeProducts($connection, $body),
            default => null,
        };
    }

    private function normalizeFinanceOrders(MarketplaceConnection $connection, array $body): void
    {
        $items = data_get($body, 'orderItems')
            ?? data_get($body, 'payload.orderItems')
            ?? data_get($body, 'data.orderItems')
            ?? (array_is_list($body) ? $body : []);

        if (! is_array($items)) {
            return;
        }

        $timezone = $connection->workspace?->timezone ?: 'Asia/Tashkent';

        foreach ($items as $item) {
            if (! is_array($item) || ! isset($item['id'])) {
                continue;
            }

            $eventAt = $this->eventDate($item['date'] ?? $item['dateIssued'] ?? null);
            if (! $eventAt) {
                continue;
            }

            AnalyticsOrderItem::query()->updateOrCreate(
                [
                    'marketplace_connection_id' => $connection->id,
                    'external_item_id' => (string) $item['id'],
                ],
                [
                    'workspace_id' => $connection->workspace_id,
                    'order_id' => isset($item['orderId']) ? (string) $item['orderId'] : null,
                    'product_id' => isset($item['productId']) ? (string) $item['productId'] : null,
                    'seller_sku_code' => $item['sellerSkuCode'] ?? null,
                    'product_title' => $item['productTitle'] ?? null,
                    'sku_title' => $item['skuTitle'] ?? null,
                    'status' => $item['status'] ?? null,
                    'event_at' => $eventAt,
                    'event_date' => $eventAt->copy()->timezone($timezone)->toDateString(),
                    'quantity' => $this->integer($item['amount'] ?? 0),
                    'returned_quantity' => $this->integer($item['amountReturns'] ?? 0),
                    'cancelled_quantity' => $this->integer($item['cancelled'] ?? 0),
                    'seller_price' => $this->integer($item['sellPrice'] ?? $item['sellerPrice'] ?? 0),
                    'commission' => $this->integer($item['commission'] ?? 0),
                    'seller_profit' => $this->integer($item['sellerProfit'] ?? 0),
                    'purchase_price' => $this->integer($item['purchasePrice'] ?? 0),
                    'logistic_delivery_fee' => $this->integer($item['logisticDeliveryFee'] ?? 0),
                    'withdrawn_profit' => $this->integer($item['withdrawnProfit'] ?? 0),
                    'last_seen_at' => now(),
                ],
            );
        }
    }

    private function normalizeFinanceExpenses(MarketplaceConnection $connection, array $body): void
    {
        $payments = data_get($body, 'payload.payments');

        if (! is_array($payments) || ! array_is_list($payments)) {
            return;
        }

        $timezone = $connection->workspace?->timezone ?: 'Asia/Tashkent';
        $textSanitizer = app(GeminiQuestionSanitizer::class);

        foreach ($payments as $payment) {
            if (! is_array($payment) || ! isset($payment['id'])) {
                continue;
            }

            $createdAt = $this->eventDate($payment['dateCreated'] ?? null);
            $updatedAt = $this->eventDate($payment['dateUpdated'] ?? null);
            $serviceAt = $this->eventDate($payment['dateService'] ?? null);
            $eventAt = $serviceAt ?? $createdAt ?? $updatedAt;

            if (! $eventAt) {
                continue;
            }

            $name = isset($payment['name']) && is_string($payment['name'])
                ? $textSanitizer->sanitize($payment['name'])
                : null;
            $source = isset($payment['source']) && is_string($payment['source'])
                ? $textSanitizer->sanitize($payment['source'])
                : null;

            AnalyticsExpenseItem::query()->updateOrCreate(
                [
                    'marketplace_connection_id' => $connection->id,
                    'external_payment_id' => (string) $payment['id'],
                ],
                [
                    'workspace_id' => $connection->workspace_id,
                    'external_id' => isset($payment['externalId']) ? (string) $payment['externalId'] : null,
                    'code' => isset($payment['code']) ? (string) $payment['code'] : null,
                    'event_at' => $eventAt,
                    'event_date' => $eventAt->copy()->timezone($timezone)->toDateString(),
                    'date_created_at' => $createdAt,
                    'date_updated_at' => $updatedAt,
                    'name' => $name,
                    'source' => $source,
                    'shop_id' => isset($payment['shopId']) ? (string) $payment['shopId'] : $connection->shop_id,
                    'seller_id' => isset($payment['sellerId']) ? (string) $payment['sellerId'] : null,
                    'payment_price' => $this->integer($payment['paymentPrice'] ?? 0),
                    'amount' => $this->integer($payment['amount'] ?? 0),
                    'status' => $payment['status'] ?? null,
                    'payment_type' => $payment['type'] ?? null,
                    'last_seen_at' => now(),
                ],
            );
        }
    }

    private function normalizeProducts(MarketplaceConnection $connection, array $body): void
    {
        $products = data_get($body, 'productList')
            ?? data_get($body, 'payload.productList')
            ?? data_get($body, 'data.productList')
            ?? (array_is_list($body) ? $body : []);

        if (! is_array($products)) {
            return;
        }

        $snapshotDate = now()->timezone($connection->workspace?->timezone ?: 'Asia/Tashkent')->toDateString();

        foreach ($products as $product) {
            if (! is_array($product) || ! isset($product['productId'])) {
                continue;
            }

            $skuList = is_array($product['skuList'] ?? null) && count($product['skuList'])
                ? $product['skuList']
                : [$product];

            foreach ($skuList as $sku) {
                if (! is_array($sku)) {
                    continue;
                }

                $skuId = isset($sku['skuId']) ? (string) $sku['skuId'] : '';
                $rank = data_get($sku, 'rankInfo.rank')
                    ?? data_get($product, 'rankInfo.rank');
                $rating = $product['rating'] ?? null;

                AnalyticsProductSnapshot::query()->updateOrCreate(
                    [
                        'marketplace_connection_id' => $connection->id,
                        'snapshot_date' => $snapshotDate,
                        'product_id' => (string) $product['productId'],
                        'sku_id' => $skuId,
                    ],
                    [
                        'workspace_id' => $connection->workspace_id,
                        'product_title' => $product['title'] ?? $sku['productTitle'] ?? null,
                        'sku_title' => $sku['skuTitle'] ?? $sku['skuFullTitle'] ?? $product['skuTitle'] ?? null,
                        'category' => $product['category'] ?? null,
                        'rating' => is_numeric($rating) ? (float) $rating : null,
                        'product_status' => data_get($product, 'status.value') ?? null,
                        'marketplace_rank' => $rank,
                        'price' => $this->nullableInteger($sku['price'] ?? $sku['sellPrice'] ?? null),
                        'purchase_price' => $this->nullableInteger($sku['purchasePrice'] ?? null),
                        'quantity_active' => $this->integer($sku['quantityActive'] ?? $product['quantityActive'] ?? 0),
                        'quantity_fbs' => $this->integer($sku['quantityFbs'] ?? $product['quantityFbs'] ?? 0),
                        'quantity_sold' => $this->integer($sku['quantitySold'] ?? 0),
                        'quantity_returned' => $this->integer($sku['quantityReturned'] ?? 0),
                        'quantity_defected' => $this->integer($sku['quantityDefected'] ?? 0),
                        'turnover' => (float) ($sku['turnover'] ?? 0),
                        'average_daily_sales' => (float) ($sku['avgdsales'] ?? $sku['averageDailySales'] ?? 0),
                        'last_seen_at' => now(),
                    ],
                );
            }
        }
    }

    private function eventDate(mixed $value): ?Carbon
    {
        try {
            if (is_numeric($value)) {
                return Carbon::createFromTimestampMs((int) $value, 'UTC');
            }

            return is_string($value) && $value !== '' ? Carbon::parse($value, 'UTC') : null;
        } catch (\Throwable) {
            return null;
        }
    }

    private function integer(mixed $value): int
    {
        return is_numeric($value) ? (int) $value : 0;
    }

    private function nullableInteger(mixed $value): ?int
    {
        return is_numeric($value) ? (int) $value : null;
    }
}
