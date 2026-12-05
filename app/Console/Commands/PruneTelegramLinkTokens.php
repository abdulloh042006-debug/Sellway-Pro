<?php

namespace App\Console\Commands;

use App\Models\TelegramLinkToken;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PruneTelegramLinkTokens extends Command
{
    protected $signature = 'telegram:prune-links';

    protected $description = 'Remove expired Telegram link tokens and old webhook deduplication records';

    public function handle(): int
    {
        $tokens = TelegramLinkToken::query()
            ->where(function ($query) {
                $query->where('expires_at', '<', now()->subDay())
                    ->orWhere('used_at', '<', now()->subDays(7));
            })
            ->delete();

        $updates = DB::table('telegram_webhook_updates')
            ->where('processed_at', '<', now()->subDays(30))
            ->delete();

        $this->info("Removed {$tokens} expired Telegram link tokens and {$updates} old webhook update IDs.");

        return self::SUCCESS;
    }
}
