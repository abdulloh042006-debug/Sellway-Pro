<?php

namespace App\Services;

class SubscriptionPricing
{
    /**
     * Calculate a subscription price using configured plan prices.
     *
     * Null months means lifetime. A lifetime plan is unavailable until an
     * explicit, positive lifetime price is configured for that plan.
     */
    public function amountFor(string $planCode, ?int $months): ?int
    {
        $plan = config('sellway.plans.'.$planCode);

        if (! is_array($plan)) {
            return null;
        }

        if ($months === null) {
            $lifetimePrice = (int) ($plan['lifetime_price_uzs'] ?? 0);

            return $lifetimePrice > 0 ? $lifetimePrice : null;
        }

        if ($months < 1 || $months > 1200) {
            return null;
        }

        $monthlyPrice = (int) ($plan['price_uzs'] ?? 0);
        if ($monthlyPrice <= 0) {
            return null;
        }

        $yearlyChargedMonths = (int) config('sellway.marketing.annual_billing_months_charged', 10);
        if ($yearlyChargedMonths < 1 || $yearlyChargedMonths > 12) {
            $yearlyChargedMonths = 10;
        }

        $fullYears = intdiv($months, 12);
        $remainderMonths = $months % 12;
        $billableMonths = ($fullYears * $yearlyChargedMonths) + $remainderMonths;

        return $monthlyPrice * $billableMonths;
    }
}
