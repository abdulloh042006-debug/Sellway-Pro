<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsExpenseItem;
use App\Models\AnalyticsOrderItem;
use App\Models\AnalyticsProductSnapshot;
use App\Models\Workspace;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class AnalyticsDashboardService
{
    private const int SLOW_STOCK_DAYS = 90;

    private function hasEmptyWindow(Workspace $workspace, Carbon $from, Carbon $to, ?int $connectionId, string $resource): bool
    {
        $shops = $workspace->connections()->when($connectionId, fn (Builder $query) => $query->whereKey($connectionId))->pluck('id');
        if ($shops->isEmpty()) {
            return false;
        }

        // Today's figures are as of the last successful sync. Past days need full coverage.
        $through = $to->isToday() ? $to->copy()->startOfDay() : $to->copy()->endOfDay();

        return $workspace->syncRuns()
            ->whereIn('marketplace_connection_id', $shops)
            ->where('resource', $resource)
            ->where('status', 'succeeded')
            ->whereNotNull('completed_at')
            ->where('pages_processed', 1)
            ->where('records_processed', 0)
            ->where('empty_from_ms', '<=', $from->copy()->startOfDay()->valueOf())
            ->where('empty_to_ms', '>=', $through->valueOf())
            ->distinct()->count('marketplace_connection_id') === $shops->count();
    }

    public function overview(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
    ): array {
        $orders = $this->ordersQuery($workspace, $from, $to, $connectionId);
        $expenses = AnalyticsExpenseItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));

        $paymentTotals = (clone $expenses)
            ->selectRaw("
                COUNT(*) as total_count,
                SUM(CASE WHEN status = 'CONFIRMED' AND payment_type = 'OUTCOME' THEN payment_price ELSE 0 END) as confirmed_outcome_total,
                SUM(CASE WHEN status = 'CONFIRMED' AND payment_type = 'INCOME' THEN payment_price ELSE 0 END) as confirmed_income_total,
                SUM(CASE WHEN status = 'CREATED' AND payment_type = 'OUTCOME' THEN payment_price ELSE 0 END) as created_outcome_total,
                SUM(CASE WHEN status = 'REFUNDED' AND payment_type = 'OUTCOME' THEN payment_price ELSE 0 END) as refunded_outcome_total,
                SUM(CASE WHEN status = 'CANCELED' AND payment_type = 'OUTCOME' THEN payment_price ELSE 0 END) as canceled_outcome_total,
                SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) as confirmed_count
            ")
            ->first();

        $soldExpression = $this->soldQuantityExpression();
        $revenueExpression = "seller_price * ({$soldExpression})";
        $purchaseCostExpression = "purchase_price * ({$soldExpression})";

        $soldUnits = (int) (clone $orders)->sum(DB::raw($soldExpression));
        $returnedUnits = (int) (clone $orders)->sum('returned_quantity');
        $revenue = (int) (clone $orders)->sum(DB::raw($revenueExpression));
        $purchaseCost = (int) (clone $orders)->sum(DB::raw($purchaseCostExpression));
        $commission = (int) (clone $orders)->sum('commission');
        $logistics = (int) (clone $orders)->sum('logistic_delivery_fee');
        $sellerProfit = (int) (clone $orders)->sum('seller_profit');
        $withdrawnProfit = (int) (clone $orders)->sum('withdrawn_profit');
        $orderCount = (int) (clone $orders)->whereRaw("NULLIF(TRIM(order_id), '') IS NOT NULL")->distinct()->count('order_id');
        $calculatedContribution = $revenue - $purchaseCost - $commission - $logistics;

        $trend = (clone $orders)
            ->selectRaw("event_date as day, SUM({$soldExpression}) as units, SUM({$revenueExpression}) as revenue, SUM(seller_profit) as profit")
            ->selectRaw("COUNT(DISTINCT CASE WHEN NULLIF(TRIM(order_id), '') IS NOT NULL THEN order_id END) as daily_orders")
            ->groupBy('event_date')
            ->orderBy('event_date')
            ->get()
            ->map(fn ($row) => [
                'date' => (string) $row->day,
                'orders' => (int) $row->daily_orders,
                'units' => (int) $row->units,
                'revenue_uzs' => (int) $row->revenue,
                'seller_profit_uzs' => (int) $row->profit,
            ])
            ->values();

        $topProducts = (clone $orders)
            ->whereNotNull('product_id')
            ->selectRaw("product_id, MAX(product_title) as product_title, SUM({$soldExpression}) as sold_units, SUM({$revenueExpression}) as revenue_uzs, SUM(seller_profit) as seller_profit_uzs, SUM({$purchaseCostExpression}) as purchase_cost_uzs")
            ->groupBy('product_id')
            ->orderByDesc('revenue_uzs')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'product_id' => (string) $row->product_id,
                'title' => $row->product_title,
                'sold_units' => (int) $row->sold_units,
                'revenue_uzs' => (int) $row->revenue_uzs,
                'purchase_cost_uzs' => (int) $row->purchase_cost_uzs,
                'seller_profit_uzs' => (int) $row->seller_profit_uzs,
            ])
            ->values();

        $abcXyz = $this->abcXyz($orders, $from, $to, $soldExpression, $revenueExpression);

        $snapshotQuery = $this->latestSnapshotsQuery($workspace, $connectionId);
        $latestSnapshotDate = (clone $snapshotQuery)->max('snapshot_date');

        $snapshotSummary = (clone $snapshotQuery)
            ->selectRaw('COUNT(DISTINCT product_id) as products, SUM(quantity_active) as active_stock, SUM(quantity_fbs) as fbs_stock')
            ->first();

        $buildStockAlerts = function (string $stockExpression) use ($snapshotQuery): Collection {
            return (clone $snapshotQuery)
                ->where('average_daily_sales', '>', 0)
                ->whereRaw("({$stockExpression}) <= average_daily_sales * ?", [7])
                ->orderByRaw("1.0 * ({$stockExpression}) / NULLIF(average_daily_sales, 0)")
                ->orderBy('id')
                ->limit(20)
                ->select([
                    'marketplace_connection_id', 'snapshot_date', 'product_id', 'sku_id', 'product_title',
                    'sku_title', 'quantity_active', 'quantity_fbs', 'average_daily_sales',
                ])
                ->selectRaw("({$stockExpression}) AS stock_units")
                ->get()
                ->map(function (AnalyticsProductSnapshot $item): array {
                    $stock = max(0, (int) $item->stock_units);
                    $dailySales = (float) $item->average_daily_sales;

                    return [
                        'connection_id' => (int) $item->marketplace_connection_id,
                        'snapshot_date' => $item->snapshot_date->toDateString(),
                        'product_id' => (string) $item->product_id,
                        'sku_id' => (string) $item->sku_id,
                        'product_title' => $item->product_title,
                        'sku_title' => $item->sku_title,
                        'quantity_active' => (int) $item->quantity_active,
                        'quantity_fbs' => (int) $item->quantity_fbs,
                        'fbo_stock' => (int) $item->quantity_active,
                        'fbs_stock' => (int) $item->quantity_fbs,
                        'stock' => $stock,
                        'average_daily_sales' => $dailySales,
                        'days_cover' => round($stock / $dailySales, 1),
                        'status' => $stock === 0 ? 'out_of_stock' : 'low_stock',
                    ];
                });
        };

        $stockAlerts = $buildStockAlerts('quantity_active + quantity_fbs');
        $stockAlertsFbo = $buildStockAlerts('quantity_active');
        $stockAlertsFbs = $buildStockAlerts('quantity_fbs');

        $slowStock = (clone $snapshotQuery)
            ->where('average_daily_sales', '>', 0)
            ->whereRaw('(quantity_active + quantity_fbs) >= average_daily_sales * ?', [self::SLOW_STOCK_DAYS])
            ->select([
                'marketplace_connection_id', 'product_id', 'sku_id', 'product_title', 'sku_title',
                'quantity_active', 'quantity_fbs', 'average_daily_sales', 'snapshot_date',
            ])
            ->selectRaw('1.0 * (quantity_active + quantity_fbs) / average_daily_sales AS days_cover')
            ->orderByDesc('days_cover')
            ->orderBy('id')
            ->limit(20)
            ->get()
            ->map(fn (AnalyticsProductSnapshot $item): array => [
                'connection_id' => (int) $item->marketplace_connection_id,
                'product_id' => (string) $item->product_id,
                'sku_id' => (string) $item->sku_id,
                'title' => $item->product_title ?: $item->sku_title,
                'quantity_active' => (int) $item->quantity_active,
                'quantity_fbs' => (int) $item->quantity_fbs,
                'average_daily_sales' => (float) $item->average_daily_sales,
                'days_cover' => round((float) $item->days_cover, 1),
                'snapshot_date' => $item->snapshot_date->toDateString(),
            ])
            ->values();

        $revenueByCategory = (clone $snapshotQuery)
            ->whereNotNull('category')
            ->selectRaw('category, SUM(turnover) as turnover_uzs, SUM(quantity_sold) as sold_units')
            ->groupBy('category')
            ->orderByDesc('turnover_uzs')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'category' => $row->category,
                'turnover_uzs' => (int) $row->turnover_uzs,
                'sold_units' => (int) $row->sold_units,
            ])
            ->values();

        $margin = $revenue > 0 ? round(($sellerProfit / $revenue) * 100, 2) : null;

        return [
            'period' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'timezone' => $workspace->timezone ?: 'Asia/Tashkent',
            ],
            'summary' => [
                'orders' => $orderCount,
                'sold_units' => $soldUnits,
                'returned_units' => $returnedUnits,
                'revenue_uzs' => $revenue,
                'purchase_cost_estimate_uzs' => $purchaseCost,
                'commission_uzs' => $commission,
                'logistics_uzs' => $logistics,
                'seller_profit_uzs' => $sellerProfit,
                'calculated_contribution_profit_uzs' => $calculatedContribution,
                'withdrawn_profit_uzs' => $withdrawnProfit,
                'seller_profit_margin_percent' => $margin,
                'products' => (int) ($snapshotSummary->products ?? 0),
                'active_stock' => (int) ($snapshotSummary->active_stock ?? 0),
                'fbs_stock' => (int) ($snapshotSummary->fbs_stock ?? 0),
                'provider_confirmed_outcome_payments' => (int) ($paymentTotals->confirmed_outcome_total ?? 0),
                'provider_confirmed_income_payments' => (int) ($paymentTotals->confirmed_income_total ?? 0),
                'provider_created_outcome_payments' => (int) ($paymentTotals->created_outcome_total ?? 0),
            ],
            'finance_expenses' => [
                'payment_count' => (int) ($paymentTotals->total_count ?? 0),
                'confirmed_count' => (int) ($paymentTotals->confirmed_count ?? 0),
                'confirmed_outcome_total' => (int) ($paymentTotals->confirmed_outcome_total ?? 0),
                'confirmed_income_total' => (int) ($paymentTotals->confirmed_income_total ?? 0),
                'created_outcome_total' => (int) ($paymentTotals->created_outcome_total ?? 0),
                'refunded_outcome_total' => (int) ($paymentTotals->refunded_outcome_total ?? 0),
                'canceled_outcome_total' => (int) ($paymentTotals->canceled_outcome_total ?? 0),
            ],
            'trend' => $trend,
            'top_products' => $topProducts,
            'abc_xyz' => $abcXyz,
            'categories' => $revenueByCategory,
            'stock_alerts' => $stockAlerts,
            'stock_alerts_fbo' => $stockAlertsFbo,
            'stock_alerts_fbs' => $stockAlertsFbs,
            'slow_stock' => $slowStock,
            'slow_stock_days_threshold' => self::SLOW_STOCK_DAYS,
            'data_status' => [
                'finance_orders' => (clone $orders)->exists()
                    || $this->hasEmptyWindow($workspace, $from, $to, $connectionId, 'finance_orders') ? 'available' : 'awaiting_sync',
                'finance_expenses' => (int) ($paymentTotals->total_count ?? 0) > 0
                    || $this->hasEmptyWindow($workspace, $from, $to, $connectionId, 'finance_expenses') ? 'available' : 'awaiting_sync',
                'product_snapshots' => $latestSnapshotDate ? 'available' : 'awaiting_sync',
                'product_snapshot_date' => $latestSnapshotDate,
                'market_data' => 'not_connected',
            ],
            'metric_notes' => [
                'revenue_uzs' => 'seller_price × net item quantity, calculated from official seller finance item records',
                'seller_profit_uzs' => 'sellerProfit sum returned by Uzum Seller API',
                'purchase_cost_estimate_uzs' => 'purchasePrice × net item quantity; value supplied by the seller API and may be missing or outdated',
                'calculated_contribution_profit_uzs' => 'revenue minus purchase cost, commission and logistics; does not include every possible operating expense',
                'finance_expenses' => 'confirmed seller INCOME and OUTCOME payment totals are shown separately by payment date; they are not folded into contribution profit because provider payment names may overlap commission or logistics already present in finance orders; Uzum does not specify the currency for paymentPrice in this endpoint schema',
                'abc_xyz' => 'ABC is based on revenue share; XYZ is based on daily sales variability for the selected period',
                'market_data' => 'Competitor and category-market estimates require a separate market-data provider',
                'categories' => 'category turnover and sold units are provider-reported SKU totals; Uzum API schema does not specify the reporting period, so do not treat them as selected-period revenue',
                'stock_alerts' => 'stock is the sum of Uzum quantityActive (active warehouse units) and quantityFbs (seller-fulfilled available units); both source counts are retained separately on the product snapshot',
                'stock_alerts_fbo' => 'FBO warnings use quantityActive as units held at the Uzum warehouse; the sales-cover estimate uses the API daily-sales rate.',
                'stock_alerts_fbs' => 'FBS warnings use quantityFbs as units held at the seller warehouse; the sales-cover estimate uses the API daily-sales rate.',
            ],
        ];
    }

    public function orderItemsQuery(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
        ?string $search = null,
        ?string $status = null,
    ): Builder {
        return $this->ordersQuery($workspace, $from, $to, $connectionId)
            ->when(filled($search), fn (Builder $query) => $query->where(function (Builder $nested) use ($search) {
                $nested->whereLike('order_id', '%'.$search.'%')
                    ->orWhereLike('product_title', '%'.$search.'%')
                    ->orWhereLike('seller_sku_code', '%'.$search.'%')
                    ->orWhereLike('sku_title', '%'.$search.'%');
            }))
            ->when($status, fn (Builder $query) => $query->where('status', $status));
    }

    public function products(
        Workspace $workspace,
        ?int $connectionId = null,
        ?string $search = null,
    ) {
        return $this->productItemsQuery($workspace, $connectionId, $search)
            ->orderByDesc('turnover')
            ->orderBy('id')
            ->paginate(25);
    }

    private function productItemsQuery(Workspace $workspace, ?int $connectionId, ?string $search): Builder
    {
        return $this->latestSnapshotsQuery($workspace, $connectionId)
            ->when(filled($search), fn (Builder $query) => $query->where(function (Builder $nested) use ($search) {
                $pattern = '%'.$search.'%';
                $nested->whereLike('product_title', $pattern)
                    ->orWhereLike('sku_title', $pattern)
                    ->orWhereLike('sku_id', $pattern)
                    ->orWhereLike('product_id', $pattern);
            }));
    }

    public function productExportQuery(Workspace $workspace, ?int $connectionId = null, ?string $search = null): Builder
    {
        return $this->productItemsQuery($workspace, $connectionId, $search)->orderBy('id');
    }

    public function orderExportQuery(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
        ?string $search = null,
    ): Builder {
        return $this->orderItemsQuery($workspace, $from, $to, $connectionId, $search)->orderBy('id');
    }

    public function expenseItemsQuery(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
        ?string $status = null,
        ?string $paymentType = null,
    ): Builder {
        return AnalyticsExpenseItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->when($status, fn (Builder $query) => $query->where('status', $status))
            ->when($paymentType, fn (Builder $query) => $query->where('payment_type', $paymentType))
            ->orderByDesc('event_at')
            ->orderByDesc('id');
    }

    public function expenseExportQuery(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
        ?string $paymentType = null,
    ): Builder {
        return $this->expenseItemsQuery($workspace, $from, $to, $connectionId, paymentType: $paymentType)
            ->reorder('id');
    }

    private function latestSnapshotsQuery(Workspace $workspace, ?int $connectionId): Builder
    {
        return AnalyticsProductSnapshot::query()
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
            );
    }

    private function abcXyz(
        Builder $orders,
        Carbon $from,
        Carbon $to,
        string $soldExpression,
        string $revenueExpression,
    ) {
        $dailyRows = (clone $orders)
            ->whereNotNull('product_id')
            ->selectRaw("product_id, MAX(product_title) as product_title, event_date, SUM({$soldExpression}) as sold_units, SUM({$revenueExpression}) as revenue_uzs")
            ->groupBy('product_id', 'event_date')
            ->get();

        $periodDays = max(1, (int) $from->copy()->startOfDay()->diffInDays($to->copy()->startOfDay()) + 1);
        $products = $dailyRows->groupBy('product_id')->map(function ($rows, $productId) use ($periodDays) {
            // SQL already returns one row per active day. Include the zero-sales
            // days in the variance without building a calendar for each product.
            $soldUnits = (int) $rows->sum('sold_units');
            $mean = $soldUnits / $periodDays;
            $inactiveDays = max(0, $periodDays - $rows->count());
            $variance = ($rows->sum(fn ($row) => ($row->sold_units - $mean) ** 2)
                + $inactiveDays * $mean ** 2) / $periodDays;
            $coefficient = $mean > 0 ? sqrt($variance) / $mean : null;

            return [
                'product_id' => (string) $productId,
                'title' => $rows->first()->product_title,
                'revenue_uzs' => (int) $rows->sum('revenue_uzs'),
                'sold_units' => $soldUnits,
                'xyz_cv' => $coefficient !== null ? round($coefficient, 3) : null,
                'xyz' => $coefficient === null ? 'N' : ($coefficient <= 0.5 ? 'X' : ($coefficient <= 1 ? 'Y' : 'Z')),
            ];
        })->sortByDesc('revenue_uzs')->values();

        $totalRevenue = max(1, (int) $products->sum('revenue_uzs'));
        $cumulativeRevenue = 0;

        return $products->take(100)->map(function ($product) use (&$cumulativeRevenue, $totalRevenue) {
            $cumulativeRevenue += $product['revenue_uzs'];
            $cumulativeShare = $cumulativeRevenue / $totalRevenue;
            $product['revenue_share_percent'] = round(($product['revenue_uzs'] / $totalRevenue) * 100, 2);
            $product['abc'] = $cumulativeShare <= 0.8 ? 'A' : ($cumulativeShare <= 0.95 ? 'B' : 'C');

            return $product;
        })->values();
    }

    private function ordersQuery(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId,
    ): Builder {
        return AnalyticsOrderItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));
    }

    private function soldQuantityExpression(): string
    {
        return 'CASE WHEN (quantity - returned_quantity - cancelled_quantity) > 0 THEN (quantity - returned_quantity - cancelled_quantity) ELSE 0 END';
    }
}
