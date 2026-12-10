<?php

namespace Tests\Unit;

use App\Services\SubscriptionPricing;
use Tests\TestCase;

class SubscriptionPricingTest extends TestCase
{
    public function test_one_month_uses_the_monthly_price(): void
    {
        $pricing = new SubscriptionPricing;

        $this->assertSame(100000, $pricing->amountFor('start', 1));
    }

    public function test_twelve_months_charge_ten_months_and_thirteen_months_add_one_month(): void
    {
        $pricing = new SubscriptionPricing;

        $this->assertSame(1000000, $pricing->amountFor('start', 12));
        $this->assertSame(1100000, $pricing->amountFor('start', 13));
        $this->assertSame(2000000, $pricing->amountFor('start', 24));
    }

    public function test_lifetime_price_is_not_available_until_explicitly_configured(): void
    {
        config(['sellway.plans.growth.lifetime_price_uzs' => 0]);
        $pricing = new SubscriptionPricing;

        $this->assertNull($pricing->amountFor('growth', null));

        config(['sellway.plans.growth.lifetime_price_uzs' => 7500000]);
        $this->assertSame(7500000, $pricing->amountFor('growth', null));
    }

    public function test_unknown_plan_and_out_of_range_months_are_rejected(): void
    {
        $pricing = new SubscriptionPricing;

        $this->assertNull($pricing->amountFor('unknown', 1));
        $this->assertNull($pricing->amountFor('start', 0));
        $this->assertNull($pricing->amountFor('start', 1201));
    }
}
