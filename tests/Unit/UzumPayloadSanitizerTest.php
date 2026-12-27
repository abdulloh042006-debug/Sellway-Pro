<?php

namespace Tests\Unit;

use App\Services\Uzum\UzumPayloadSanitizer;
use PHPUnit\Framework\TestCase;

class UzumPayloadSanitizerTest extends TestCase
{
    public function test_nested_customer_personal_data_is_removed_and_business_data_is_preserved(): void
    {
        $sanitizer = new UzumPayloadSanitizer;

        $result = $sanitizer->sanitize([
            'orderId' => 123,
            'sellerSkuCode' => 'SKU-1',
            'productTitle' => 'Sample product',
            'deliveryInfo' => [
                'customerFullname' => 'Private buyer',
                'customerPhone' => '+998900000000',
                'deliveryAddress' => 'Private address',
                'deliveryComment' => 'Call me at +998900000000',
            ],
            'customer_email' => 'buyer@example.test',
            'comment' => 'Buyer phone +998900000000',
            'returnCause' => 'Please call the buyer +998900000000',
            'cancelReason' => 'Private cancel note',
            'items' => [[
                'productId' => 55,
                'quantity' => 2,
                'buyerInfo' => ['name' => 'Private name'],
            ]],
        ]);

        $this->assertArrayNotHasKey('comment', $result);
        $this->assertArrayNotHasKey('returnCause', $result);
        $this->assertArrayNotHasKey('cancelReason', $result);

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
        $sanitizer = new UzumPayloadSanitizer;

        $this->assertSame([], $sanitizer->sanitize([]));
        $this->assertSame(['productId' => 1], $sanitizer->sanitize(['productId' => 1]));
    }
}
