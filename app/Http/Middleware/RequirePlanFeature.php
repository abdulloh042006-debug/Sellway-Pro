<?php

namespace App\Http\Middleware;

use App\Models\WorkspaceSubscription;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequirePlanFeature
{
    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $workspace = $request->attributes->get('currentWorkspace');
        abort_unless($workspace, 404, 'Workspace not found.');

        $subscription = WorkspaceSubscription::query()->firstOrCreate(
            ['workspace_id' => $workspace->id],
            ['plan_code' => 'start', 'status' => 'active', 'analytics_addon' => false],
        );

        if (! $subscription->isActive()) {
            return response()->json([
                'message' => 'Workspace obunasi faol emas.',
                'code' => 'subscription_inactive',
                'upgrade_required' => true,
            ], 402);
        }

        $plan = config('sellway.plans.'.$subscription->plan_code)
            ?? config('sellway.plans.start');
        $features = $plan['features'] ?? [];
        $historyDays = (int) ($plan['history_days'] ?? 0);
        $aiLimit = (int) ($plan['ai_requests_monthly'] ?? 0);

        if ($subscription->analytics_addon) {
            $addon = config('sellway.addons.analytics');
            foreach (($addon['features'] ?? []) as $key => $enabled) {
                $features[$key] = $enabled;
            }
            $historyDays = max($historyDays, (int) ($addon['history_days'] ?? 0));
            $aiLimit = max($aiLimit, (int) ($addon['ai_requests_monthly'] ?? 0));
        }

        if (! ($features[$feature] ?? false)) {
            return response()->json([
                'message' => 'Bu imkoniyat joriy tarifga kiritilmagan.',
                'code' => 'plan_upgrade_required',
                'feature' => $feature,
                'current_plan' => $subscription->plan_code,
                'analytics_addon' => $subscription->analytics_addon,
                'plans_endpoint' => '/api/plans',
            ], 402);
        }

        $request->attributes->set('workspaceSubscription', $subscription);
        $request->attributes->set('planEntitlements', [
            'plan_code' => $subscription->plan_code,
            'features' => $features,
            'history_days' => $historyDays,
            'ai_requests_monthly' => $aiLimit,
            'limits' => $plan['limits'] ?? [],
        ]);

        return $next($request);
    }
}
