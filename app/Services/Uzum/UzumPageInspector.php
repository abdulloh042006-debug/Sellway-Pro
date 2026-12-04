<?php

namespace App\Services\Uzum;

/**
 * Maps only collection envelopes defined by the current Uzum Seller OpenAPI.
 * Unknown or malformed structures return has_more=null and stop pagination.
 */
class UzumPageInspector
{
    /** @return array{item_count: int|null, has_more: bool|null} */
    public function inspect(string $resource, array $body, int $page, int $pageSize): array
    {
        $items = null;
        $total = null;

        switch ($resource) {
            case 'products':
                $items = $body['productList'] ?? null;
                $total = $body['totalProductsAmount'] ?? null;
                break;
            case 'orders':
                $items = data_get($body, 'payload.orders');
                $total = data_get($body, 'payload.totalAmount');
                break;
            case 'finance_orders':
                $items = $body['orderItems'] ?? null;
                $total = $body['totalElements'] ?? null;
                break;
            case 'finance_expenses':
                $items = data_get($body, 'payload.payments');
                break;
            case 'stocks':
                $items = data_get($body, 'payload.skuAmountList');
                break;
        }

        if (! is_array($items) || ! array_is_list($items)) {
            return ['item_count' => null, 'has_more' => null];
        }

        $count = count($items);
        if (is_numeric($total)) {
            return [
                'item_count' => $count,
                'has_more' => (($page + 1) * $pageSize) < (int) $total,
            ];
        }

        // Finance expenses and FBS/DBS stocks expose arrays without total counts.
        // A full page indicates that another zero-indexed page may exist.
        return [
            'item_count' => $count,
            'has_more' => $count === $pageSize,
        ];
    }
}
