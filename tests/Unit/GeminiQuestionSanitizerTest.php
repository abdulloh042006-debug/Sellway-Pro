<?php

namespace Tests\Unit;

use App\Services\Analytics\GeminiQuestionSanitizer;
use PHPUnit\Framework\TestCase;

class GeminiQuestionSanitizerTest extends TestCase
{
    public function test_sensitive_details_are_removed_before_a_question_is_sent_to_google(): void
    {
        $sanitizer = new GeminiQuestionSanitizer;

        $question = 'Mijoz email buyer@example.test, telefon +998 90 123 45 67. API key: AIza12345678901234567890123456789012345';

        $sanitized = $sanitizer->sanitize($question);

        $this->assertStringNotContainsString('buyer@example.test', $sanitized);
        $this->assertStringNotContainsString('+998 90 123 45 67', $sanitized);
        $this->assertStringNotContainsString('AIza12345678901234567890123456789012345', $sanitized);
        $this->assertSame(3, substr_count($sanitized, '[REDACTED]'));
    }

    public function test_nested_analytics_context_strings_are_sanitized(): void
    {
        $sanitizer = new GeminiQuestionSanitizer;

        $context = $sanitizer->sanitizeContext([
            'top_products' => [[
                'title' => 'Special offer buyer@example.test',
                'sku_title' => 'SKU +998901234567',
                'units' => 12,
            ]],
            'summary' => ['revenue_uzs' => 150000],
        ]);

        $this->assertStringNotContainsString(
            'buyer@example.test',
            $context['top_products'][0]['title']
        );
        $this->assertStringNotContainsString(
            '+998901234567',
            $context['top_products'][0]['sku_title']
        );
        $this->assertSame(12, $context['top_products'][0]['units']);
        $this->assertSame(150000, $context['summary']['revenue_uzs']);
    }

    public function test_ordinary_business_questions_are_preserved(): void
    {
        $sanitizer = new GeminiQuestionSanitizer;

        $question = 'Qaysi SKU bo‘yicha qoldiqni ko‘paytirish kerak?';

        $this->assertSame($question, $sanitizer->sanitize($question));
    }
}
