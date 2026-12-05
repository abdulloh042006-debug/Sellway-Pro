<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkspaceSubscription;
use Illuminate\Http\Request;

class SubscriptionController extends Controller
{
    public function plans()
    {
        return response()->json([
            'currency' => 'UZS',
            'plans' => config('sellway.plans'),
            'addons' => config('sellway.addons'),
            'note' => 'Narxlar Sellway tariflari bo‘yicha konfiguratsiyadan boshqariladi.',
        ]);
    }

    public function show(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $subscription = WorkspaceSubscription::query()->firstOrCreate(
            ['workspace_id' => $workspace->id],
            ['plan_code' => 'start', 'status' => 'active', 'analytics_addon' => false],
        );

        $plan = config('sellway.plans.'.$subscription->plan_code)
            ?? config('sellway.plans.start');
        $addon = $subscription->analytics_addon ? config('sellway.addons.analytics') : null;
        $historyDays = max(
            1,
            (int) ($plan['history_days'] ?? 1),
            (int) ($addon['history_days'] ?? 0),
        );

        return response()->json([
            'data' => [
                'plan_code' => $subscription->plan_code,
                'plan_name' => $plan['name'],
                'analytics_addon' => $subscription->analytics_addon,
                'status' => $subscription->status,
                'active' => $subscription->isActive(),
                'price_uzs' => (int) $plan['price_uzs'] + (int) ($addon['price_uzs'] ?? 0),
                'history_days' => $historyDays,
                'trial_ends_at' => $subscription->trial_ends_at,
                'valid_until' => $subscription->valid_until,
                'features' => array_replace($plan['features'] ?? [], $addon['features'] ?? []),
                'limits' => $plan['limits'] ?? [],
            ],
        ]);
    }
}
