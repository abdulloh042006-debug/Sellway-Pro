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

    public function test_ordinary_business_questions_are_preserved(): void
    {
        $sanitizer = new GeminiQuestionSanitizer;

        $question = 'Qaysi SKU bo‘yicha qoldiqni ko‘paytirish kerak?';

        $this->assertSame($question, $sanitizer->sanitize($question));
    }
}
