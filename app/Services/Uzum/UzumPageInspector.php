<?php

namespace App\Services\Uzum;

/**
 * Maps only documented collection envelopes. Unknown or malformed structures
 * stop pagination instead of guessing a response shape.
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
            case 'fbs_orders':
                $items = data_get($body, 'payload.orders');
                $total = data_get($body, 'payload.totalAmount');
                break;
            case 'fbo_invoices':
                $items = array_is_list($body) ? $body : data_get($body, 'payload.invoices');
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

        // FBO invoices, finance expenses and FBS stocks expose arrays without
        // total counts. A full page indicates another page may exist.
        return [
            'item_count' => $count,
            'has_more' => $count === $pageSize,
        ];
    }
}
