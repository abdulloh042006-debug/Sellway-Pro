<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AnalyticsAiUsage;
use App\Models\AnalyticsProductSnapshot;
use App\Models\WorkspaceSubscription;
use App\Services\Analytics\AnalyticsDashboardService;
use App\Services\Analytics\GeminiAnalyticsService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;

class AnalyticsController extends Controller
{
    public function overview(Request $request, AnalyticsDashboardService $analytics)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);

        return response()->json([
            'data' => $analytics->overview($workspace, $from, $to, $connectionId),
        ]);
    }

    public function products(Request $request, AnalyticsDashboardService $analytics)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $connectionId = $this->connectionId($request);

        return response()->json([
            'data' => $analytics->products($workspace, $connectionId, $request->query('q')),
        ]);
    }

    public function stock(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $connectionId = $this->connectionId($request);
        $latestSnapshotDate = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->max('snapshot_date');

        $products = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->whereRaw(
                'analytics_product_snapshots.snapshot_date = (
                    SELECT MAX(latest.snapshot_date)
                    FROM analytics_product_snapshots AS latest
                    WHERE latest.workspace_id = analytics_product_snapshots.workspace_id
                    AND latest.marketplace_connection_id = analytics_product_snapshots.marketplace_connection_id
                    AND latest.product_id = analytics_product_snapshots.product_id
                    AND latest.sku_id = analytics_product_snapshots.sku_id
                )'
            )
            ->orderBy('average_daily_sales')
            ->paginate(50);

        $products->getCollection()->transform(function ($product) {
            $stock = (int) $product->quantity_active + (int) $product->quantity_fbs;
            $dailySales = (float) $product->average_daily_sales;
            $daysCover = $dailySales > 0 ? round($stock / $dailySales, 1) : null;

            return [
                'product_id' => (string) $product->product_id,
                'sku_id' => (string) $product->sku_id,
                'product_title' => $product->product_title,
                'sku_title' => $product->sku_title,
                'quantity_active' => (int) $product->quantity_active,
                'quantity_fbs' => (int) $product->quantity_fbs,
                'stock_total' => $stock,
                'average_daily_sales' => $dailySales,
                'days_cover' => $daysCover,
                'status' => $stock === 0 ? 'out_of_stock' : ($daysCover !== null && $daysCover <= 7 ? 'low_stock' : 'healthy'),
            ];
        });

        return response()->json([
            'data' => $products,
            'snapshot_date' => $latestSnapshotDate,
        ]);
    }

    public function ask(
        Request $request,
        AnalyticsDashboardService $analytics,
        GeminiAnalyticsService $gemini,
    ) {
        $validated = $request->validate([
            'question' => ['required', 'string', 'min:3', 'max:2000'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'connection_id' => ['nullable', 'integer', 'min:1'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);
        $entitlements = $request->attributes->get('planEntitlements', []);
        $monthlyLimit = (int) ($entitlements['ai_requests_monthly'] ?? 0);
        $periodKey = now($workspace->timezone ?: 'Asia/Tashkent')->format('Y-m');

        $subscriptionId = (int) WorkspaceSubscription::query()
            ->where('workspace_id', $workspace->id)
            ->value('id');

        $reservation = DB::transaction(function () use ($subscriptionId, $workspace, $periodKey, $monthlyLimit, $request) {
            WorkspaceSubscription::query()
                ->whereKey($subscriptionId)
                ->lockForUpdate()
                ->firstOrFail();

            $used = AnalyticsAiUsage::query()
                ->where('workspace_id', $workspace->id)
                ->where('period_key', $periodKey)
                ->count();

            if ($monthlyLimit < 1 || $used >= $monthlyLimit) {
                return null;
            }

            return AnalyticsAiUsage::create([
                'workspace_id' => $workspace->id,
                'user_id' => $request->user()->id,
                'model' => 'pending',
                'period_key' => $periodKey,
            ]);
        });

        if (! $reservation) {
            $used = AnalyticsAiUsage::query()
                ->where('workspace_id', $workspace->id)
                ->where('period_key', $periodKey)
                ->count();

            return response()->json([
                'message' => 'Bu oy uchun AI tahlil limiti tugagan.',
                'code' => 'ai_monthly_limit_reached',
                'monthly_limit' => $monthlyLimit,
                'used' => $used,
            ], 429);
        }

        try {
            $context = $analytics->overview($workspace, $from, $to, $connectionId);
            $advanced = (bool) data_get($entitlements, 'features.advanced_ai', false);
            $result = $gemini->answer($validated['question'], $context, $advanced);
        } catch (Throwable $exception) {
            $reservation->delete();

            if ($exception instanceof RuntimeException) {
                return response()->json([
                    'message' => 'Gemini AI xizmati hozir javob bermadi. Keyinroq qayta urinib ko‘ring.',
                    'code' => 'gemini_unavailable',
                ], 503);
            }

            throw $exception;
        }

        $reservation->forceFill([
            'model' => $result['model'],
            'prompt_tokens' => $result['prompt_tokens'],
            'output_tokens' => $result['output_tokens'],
        ])->save();

        $used = AnalyticsAiUsage::query()
            ->where('workspace_id', $workspace->id)
            ->where('period_key', $periodKey)
            ->count();

        return response()->json([
            'data' => [
                'answer' => $result['answer'],
                'model' => $result['model'],
                'usage' => [
                    'prompt_tokens' => $result['prompt_tokens'],
                    'output_tokens' => $result['output_tokens'],
                    'monthly_limit' => $monthlyLimit,
                    'used' => $used,
                    'remaining' => max(0, $monthlyLimit - $used),
                ],
                'period' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            ],
        ]);
    }

    private function period(Request $request): array
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $timezone = $workspace->timezone ?: 'Asia/Tashkent';
        $entitlements = $request->attributes->get('planEntitlements', []);
        $maxDays = max(1, (int) ($entitlements['history_days'] ?? 30));

        $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $to = Carbon::parse($request->input('to', now($timezone)->toDateString()), $timezone)->startOfDay();
        $from = Carbon::parse(
            $request->input('from', $to->copy()->subDays($maxDays - 1)->toDateString()),
            $timezone
        )->startOfDay();

        if ($from->greaterThan($to) || $to->greaterThan(now($timezone)->startOfDay())) {
            abort(422, 'Analytics period must be within the past.');
        }

        if ($from->lessThan($to->copy()->subDays($maxDays - 1)->startOfDay())) {
            abort(422, 'Selected period is longer than the current plan allows.');
        }

        return [$from, $to];
    }

    private function connectionId(Request $request): ?int
    {
        $id = $request->integer('connection_id') ?: null;
        if ($id) {
            $request->attributes->get('currentWorkspace')
                ->connections()
                ->whereKey($id)
                ->firstOrFail();
        }

        return $id;
    }
}
