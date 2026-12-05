<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsOrderItem;
use App\Models\AnalyticsProductSnapshot;
use App\Models\Workspace;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class AnalyticsDashboardService
{
    public function overview(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
    ): array {
        $orders = $this->ordersQuery($workspace, $from, $to, $connectionId);
        $soldExpression = $this->soldQuantityExpression();
        $revenueExpression = "seller_price * ({$soldExpression})";

        $soldUnits = (int) (clone $orders)->sum(DB::raw($soldExpression));
        $returnedUnits = (int) (clone $orders)->sum('returned_quantity');
        $revenue = (int) (clone $orders)->sum(DB::raw($revenueExpression));
        $commission = (int) (clone $orders)->sum('commission');
        $logistics = (int) (clone $orders)->sum('logistic_delivery_fee');
        $sellerProfit = (int) (clone $orders)->sum('seller_profit');
        $withdrawnProfit = (int) (clone $orders)->sum('withdrawn_profit');
        $orderCount = (int) (clone $orders)->whereNotNull('order_id')->distinct()->count('order_id');

        $trend = (clone $orders)
            ->selectRaw("event_date as day, SUM({$soldExpression}) as units, SUM({$revenueExpression}) as revenue, SUM(seller_profit) as profit")
            ->groupBy('event_date')
            ->orderBy('event_date')
            ->get()
            ->map(fn ($row) => [
                'date' => (string) $row->day,
                'units' => (int) $row->units,
                'revenue_uzs' => (int) $row->revenue,
                'seller_profit_uzs' => (int) $row->profit,
            ])
            ->values();

        $topProducts = (clone $orders)
            ->whereNotNull('product_id')
            ->selectRaw("product_id, MAX(product_title) as product_title, SUM({$soldExpression}) as sold_units, SUM({$revenueExpression}) as revenue_uzs, SUM(seller_profit) as seller_profit_uzs")
            ->groupBy('product_id')
            ->orderByDesc('revenue_uzs')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'product_id' => (string) $row->product_id,
                'title' => $row->product_title,
                'sold_units' => (int) $row->sold_units,
                'revenue_uzs' => (int) $row->revenue_uzs,
                'seller_profit_uzs' => (int) $row->seller_profit_uzs,
            ])
            ->values();

        $abcXyz = $this->abcXyz($orders, $from, $to, $soldExpression, $revenueExpression);

        $latestSnapshotDate = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->max('snapshot_date');

        $snapshotQuery = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->when($latestSnapshotDate, fn (Builder $query) => $query->whereDate('snapshot_date', $latestSnapshotDate));

        $snapshotSummary = (clone $snapshotQuery)
            ->selectRaw('COUNT(DISTINCT product_id) as products, SUM(quantity_active) as active_stock, SUM(quantity_fbs) as fbs_stock')
            ->first();

        $stockAlerts = (clone $snapshotQuery)
            ->where('average_daily_sales', '>', 0)
            ->limit(500)
            ->get([
                'product_id', 'sku_id', 'product_title', 'sku_title',
                'quantity_active', 'quantity_fbs', 'average_daily_sales',
            ])
            ->map(function ($item) {
                $stock = (int) $item->quantity_active + (int) $item->quantity_fbs;
                $dailySales = (float) $item->average_daily_sales;
                $daysCover = $dailySales > 0 ? round($stock / $dailySales, 1) : null;

                return [
                    'product_id' => (string) $item->product_id,
                    'sku_id' => (string) $item->sku_id,
                    'product_title' => $item->product_title,
                    'sku_title' => $item->sku_title,
                    'stock' => $stock,
                    'average_daily_sales' => $dailySales,
                    'days_cover' => $daysCover,
                    'status' => $stock === 0 ? 'out_of_stock' : ($daysCover !== null && $daysCover <= 7 ? 'low_stock' : 'healthy'),
                ];
            })
            ->filter(fn ($item) => in_array($item['status'], ['out_of_stock', 'low_stock'], true))
            ->sortBy('days_cover')
            ->take(20)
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
                'commission_uzs' => $commission,
                'logistics_uzs' => $logistics,
                'seller_profit_uzs' => $sellerProfit,
                'withdrawn_profit_uzs' => $withdrawnProfit,
                'seller_profit_margin_percent' => $margin,
                'products' => (int) ($snapshotSummary->products ?? 0),
                'active_stock' => (int) ($snapshotSummary->active_stock ?? 0),
                'fbs_stock' => (int) ($snapshotSummary->fbs_stock ?? 0),
            ],
            'trend' => $trend,
            'top_products' => $topProducts,
            'abc_xyz' => $abcXyz,
            'categories' => $revenueByCategory,
            'stock_alerts' => $stockAlerts,
            'data_status' => [
                'finance_orders' => $orderCount > 0 ? 'available' : 'awaiting_sync',
                'product_snapshots' => $latestSnapshotDate ? 'available' : 'awaiting_sync',
                'product_snapshot_date' => $latestSnapshotDate,
                'market_data' => 'not_connected',
            ],
            'metric_notes' => [
                'revenue_uzs' => 'seller_price × net item quantity, calculated from official seller finance item records',
                'seller_profit_uzs' => 'sellerProfit sum returned by Uzum Seller API',
                'abc_xyz' => 'ABC is based on revenue share; XYZ is based on daily sales variability for the selected period',
                'market_data' => 'Competitor and category-market estimates require a separate market-data provider',
            ],
        ];
    }

    public function products(
        Workspace $workspace,
        ?int $connectionId = null,
        ?string $search = null,
    ) {
        $latestSnapshotDate = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->max('snapshot_date');

        return AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('snapshot_date', $latestSnapshotDate)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->when($search, fn (Builder $query) => $query->where(function (Builder $nested) use ($search) {
                $nested->where('product_title', 'like', '%'.$search.'%')
                    ->orWhere('sku_title', 'like', '%'.$search.'%');
            }))
            ->orderByDesc('turnover')
            ->paginate(25);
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

        $periodDays = max(1, $from->copy()->startOfDay()->diffInDays($to->copy()->startOfDay()) + 1);
        $products = $dailyRows->groupBy('product_id')->map(function ($rows, $productId) use ($periodDays) {
            $dailyUnits = $rows->keyBy(fn ($row) => Carbon::parse($row->event_date)->toDateString())
                ->map(fn ($row) => (float) $row->sold_units);
            $totalUnits = (float) $dailyUnits->sum();
            $dailyValues = [];

            for ($offset = 0; $offset < $periodDays; $offset++) {
                $day = $rows->first()->event_date;
                $date = Carbon::parse($day)->startOfDay()->addDays($offset)->toDateString();
                $dailyValues[] = (float) ($dailyUnits[$date] ?? 0);
            }

            $mean = array_sum($dailyValues) / $periodDays;
            $variance = $periodDays > 0
                ? array_sum(array_map(fn ($value) => ($value - $mean) ** 2, $dailyValues)) / $periodDays
                : 0;
            $coefficient = $mean > 0 ? sqrt($variance) / $mean : null;

            return [
                'product_id' => (string) $productId,
                'title' => $rows->first()->product_title,
                'revenue_uzs' => (int) $rows->sum('revenue_uzs'),
                'sold_units' => (int) $totalUnits,
                'xyz_cv' => $coefficient !== null ? round($coefficient, 3) : null,
                'xyz' => $coefficient === null ? 'N' : ($coefficient <= 0.5 ? 'X' : ($coefficient <= 1 ? 'Y' : 'Z')),
            ];
        })->sortByDesc('revenue_uzs')->values();

        $totalRevenue = max(1, (int) $products->sum('revenue_uzs'));
        $cumulativeRevenue = 0;

        return $products->take(100)->map(function ($product) use (&$cumulativeRevenue, $totalRevenue) {
            $cumulativeRevenue += $product['revenue_uzs'];
            $share = $product['revenue_uzs'] / $totalRevenue;
            $cumulativeShare = $cumulativeRevenue / $totalRevenue;
            $product['revenue_share_percent'] = round($share * 100, 2);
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
            ->whereBetween('event_date', [$from->toDateString(), $to->toDateString()])
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));
    }

    private function soldQuantityExpression(): string
    {
        return "CASE WHEN status = 'CANCELED' THEN 0 WHEN (quantity - returned_quantity - cancelled_quantity) > 0 THEN (quantity - returned_quantity - cancelled_quantity) ELSE 0 END";
    }
}
