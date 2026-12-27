<?php

namespace App\Services\Analytics;

class GeminiQuestionSanitizer
{
    public function sanitizeContext(array $context): array
    {
        foreach ($context as $key => $value) {
            if (is_string($value)) {
                $context[$key] = $this->sanitize($value);
            } elseif (is_array($value)) {
                $context[$key] = $this->sanitizeContext($value);
            }
        }

        return $context;
    }

    public function sanitize(string $question): string
    {
        return preg_replace([
            '/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu',
            '/(?<!\d)\+?998[\s().-]?(?:\d[\s().-]?){9}(?!\d)/u',
            '/\bAIza[0-9A-Za-z_-]{20,}\b/u',
            '/\bBearer\s+[A-Za-z0-9._~+\/=\-]+/iu',
            '/\b(?:password|passwd|parol|api[_ -]?key|token|authorization)\s*[:=]\s*[^\s,;]+/iu',
        ], '[REDACTED]', $question) ?? $question;
    }
}
