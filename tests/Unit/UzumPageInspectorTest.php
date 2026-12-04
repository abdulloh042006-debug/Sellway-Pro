<?php

namespace Tests\Unit;

use App\Services\Uzum\UzumPageInspector;
use PHPUnit\Framework\TestCase;

class UzumPageInspectorTest extends TestCase
{
    public function test_products_and_orders_use_documented_total_fields(): void
    {
        $inspector = new UzumPageInspector;

        $products = $inspector->inspect('products', [
            'productList' => [['productId' => 1], ['productId' => 2]],
            'totalProductsAmount' => 45,
        ], 0, 20);

        $this->assertSame(['item_count' => 2, 'has_more' => true], $products);

        $orders = $inspector->inspect('orders', [
            'payload' => [
                'orders' => [['orderId' => 1]],
                'totalAmount' => 1,
            ],
        ], 0, 20);

        $this->assertSame(['item_count' => 1, 'has_more' => false], $orders);
    }

    public function test_finance_orders_uses_total_elements(): void
    {
        $result = (new UzumPageInspector)->inspect('finance_orders', [
            'orderItems' => [['id' => 1], ['id' => 2]],
            'totalElements' => 25,
        ], 1, 10);

        $this->assertSame(['item_count' => 2, 'has_more' => true], $result);
    }

    public function test_stocks_and_expenses_use_zero_based_full_page_fallback(): void
    {
        $inspector = new UzumPageInspector;

        $stocks = $inspector->inspect('stocks', [
            'payload' => ['skuAmountList' => array_fill(0, 10, ['skuId' => 1])],
        ], 0, 10);

        $expenses = $inspector->inspect('finance_expenses', [
            'payload' => ['payments' => []],
        ], 2, 10);

        $this->assertSame(['item_count' => 10, 'has_more' => true], $stocks);
        $this->assertSame(['item_count' => 0, 'has_more' => false], $expenses);
    }

    public function test_undocumented_response_shape_stops_pagination(): void
    {
        $result = (new UzumPageInspector)->inspect('products', [
            'unknownList' => [['id' => 1]],
        ], 0, 20);

        $this->assertSame(['item_count' => null, 'has_more' => null], $result);
    }
}
