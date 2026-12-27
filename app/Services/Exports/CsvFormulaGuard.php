<?php

namespace App\Services\Exports;

class CsvFormulaGuard
{
    /**
     * Prevent spreadsheet applications from evaluating untrusted text as formulas.
     * Numeric values stay numeric; only string cells are prefixed.
     *
     * @param  array<int, mixed>  $row
     * @return array<int, mixed>
     */
    public function sanitizeRow(array $row): array
    {
        return array_map(static function (mixed $value): mixed {
            if (! is_string($value)) {
                return $value;
            }

            return preg_match('/^[\x00-\x20]*[=+\-@]/u', $value) === 1
                ? "'".$value
                : $value;
        }, $row);
    }
}
