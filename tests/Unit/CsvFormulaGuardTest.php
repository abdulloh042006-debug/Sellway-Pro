<?php

namespace Tests\Unit;

use App\Services\Exports\CsvFormulaGuard;
use PHPUnit\Framework\TestCase;

class CsvFormulaGuardTest extends TestCase
{
    public function test_formula_like_text_is_escaped_without_changing_numeric_values(): void
    {
        $guard = new CsvFormulaGuard();

        $this->assertSame([
            "'=HYPERLINK(\"https://example.test\",\"open\")",
            "'  +SUM(A1:A2)",
            "'-123",
            "'@SUM(A1:A2)",
            -123,
            456,
            12.5,
            null,
        ], $guard->sanitizeRow([
            '=HYPERLINK("https://example.test","open")',
            '  +SUM(A1:A2)',
            '-123',
            '@SUM(A1:A2)',
            -123,
            456,
            12.5,
            null,
        ]));
    }
}
