<?php

namespace Tests\Unit;

use App\Services\Uzum\UzumPayloadSanitizer;
use PHPUnit\Framework\TestCase;

class UzumPayloadSanitizerTest extends TestCase
{
    public function test_nested_customer_personal_data_is_removed_and_business_data_is_preserved(): void
    {
        $sanitizer = new UzumPayloadSanitizer();

        $result = $sanitizer->sanitize([
            'orderId' => 123,
            'sellerSkuCode' => 'SKU-1',
            'productTitle' => 'Sample product',
            'recipient' => [
                'firstName' => 'Buyer',
                'phoneNumber' => '+998900000000',
            ],
            'customer_email' => 'buyer@example.test',
            'deliveryAddress' => 'Private address',
            'items' => [[
                'productId' => 55,
                'quantity' => 2,
                'buyerInfo' => ['name' => 'Private name'],
            ]],
        ]);

        $this->assertSame([
            'orderId' => 123,
            'sellerSkuCode' => 'SKU-1',
            'productTitle' => 'Sample product',
            'items' => [[
                'productId' => 55,
                'quantity' => 2,
            ]],
        ], $result);
    }

    public function test_sanitizer_is_safe_for_empty_and_non_nested_payloads(): void
    {
        $sanitizer = new UzumPayloadSanitizer();

        $this->assertSame([], $sanitizer->sanitize([]));
        $this->assertSame(['productId' => 1], $sanitizer->sanitize(['productId' => 1]));
    }
}
