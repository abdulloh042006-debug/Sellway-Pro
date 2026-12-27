<?php

namespace App\Services\Uzum;

use App\Models\MarketplaceConnection;
use Carbon\Carbon;

class UzumSyncWindow
{
    /**
     * Return an inclusive, plan-bounded timestamp window in Unix milliseconds.
     *
     * The analytics add-on extends the Start plan's history allowance to 30 days.
     * A plan with no analytics history (Start) still syncs the current day so the
     * seller's own-shop workspace can show today's operational activity.
     *
     * @return array{dateFromMs:int,dateToMs:int,days:int}
     */
    public function forConnection(MarketplaceConnection $connection, ?Carbon $now = null): array
    {
        $workspace = $connection->workspace;
        $subscription = $workspace?->subscription;

        $planCode = $subscription?->plan_code ?? 'start';
        $plan = config('sellway.plans.'.$planCode, config('sellway.plans.start'));
        $days = max(1, (int) ($plan['history_days'] ?? 1));

        if ($subscription?->analytics_addon) {
            $addonDays = (int) config('sellway.addons.analytics.history_days', 30);
            $days = max($days, $addonDays);
        }

        $timezone = $workspace?->timezone ?: 'Asia/Tashkent';
        $to = ($now?->copy() ?? Carbon::now($timezone))->setTimezone($timezone);
        $from = $to->copy()->subDays($days - 1)->startOfDay();

        return [
            'dateFromMs' => $from->valueOf(),
            'dateToMs' => $to->valueOf(),
            'days' => $days,
        ];
    }
}
