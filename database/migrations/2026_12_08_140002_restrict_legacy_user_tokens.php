<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Force existing browser/API sessions through the new Google + Telegram
        // verification flow; their previous unrestricted abilities are no longer valid.
        DB::table('personal_access_tokens')
            ->where('tokenable_type', (new User)->getMorphClass())
            ->update([
                'abilities' => json_encode(['telegram:pending'], JSON_THROW_ON_ERROR),
            ]);
    }

    public function down(): void
    {
        // Intentionally irreversible: the previous per-token abilities cannot be
        // reconstructed safely after this security cutover.
    }
};
