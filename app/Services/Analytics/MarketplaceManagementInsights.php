<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsExpenseItem;
use App\Models\AnalyticsOrderItem;
use App\Models\AnalyticsProductSnapshot;
use App\Models\Workspace;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

class MarketplaceManagementInsights
{
    public function summarize(
        Workspace $workspace,
        Carbon $from,
        Carbon $to,
        ?int $connectionId = null,
    ): array {
        $orders = AnalyticsOrderItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));

        $returnTotals = (clone $orders)
            ->selectRaw('
                COALESCE(SUM(returned_quantity), 0) AS returned_units,
                COALESCE(SUM(CASE WHEN seller_price > 0 THEN returned_quantity ELSE 0 END), 0) AS priced_returned_units,
                COALESCE(SUM(CASE WHEN seller_price > 0 THEN seller_price * returned_quantity ELSE 0 END), 0) AS returned_value_estimate_uzs
            ')
            ->first();

        $returnedProducts = (clone $orders)
            ->whereNotNull('product_id')
            ->where('returned_quantity', '>', 0)
            ->selectRaw('
                product_id,
                MAX(product_title) AS title,
                SUM(returned_quantity) AS returned_units,
                SUM(CASE WHEN seller_price > 0 THEN seller_price * returned_quantity ELSE 0 END) AS value_estimate_uzs
            ')
            ->groupBy('product_id')
            ->orderByDesc('returned_units')
            ->limit(20)
            ->get()
            ->map(fn ($item) => [
                'product_id' => (string) $item->product_id,
                'title' => $item->title,
                'returned_units' => (int) $item->returned_units,
                'value_estimate_uzs' => (int) $item->value_estimate_uzs,
            ])
            ->values();

        $soldExpression = 'CASE WHEN (quantity - returned_quantity - cancelled_quantity) > 0 THEN (quantity - returned_quantity - cancelled_quantity) ELSE 0 END';

        $zeroProfitProducts = (clone $orders)
            ->whereNotNull('product_id')
            ->whereRaw("{$soldExpression} > 0")
            ->selectRaw("
                product_id,
                MAX(product_title) AS title,
                SUM({$soldExpression}) AS sold_units,
                SUM(seller_price * ({$soldExpression})) AS revenue_uzs,
                SUM(seller_profit) AS seller_profit_uzs
            ")
            ->groupBy('product_id')
            ->havingRaw('SUM(seller_profit) <= 0')
            ->orderBy('seller_profit_uzs')
            ->limit(50)
            ->get()
            ->map(fn ($item) => [
                'product_id' => (string) $item->product_id,
                'title' => $item->title,
                'sold_units' => (int) $item->sold_units,
                'revenue_uzs' => (int) $item->revenue_uzs,
                'seller_profit_uzs' => (int) $item->seller_profit_uzs,
                'kind' => (int) $item->seller_profit_uzs < 0 ? 'loss' : 'zero_profit',
            ])
            ->values();

        $snapshots = AnalyticsProductSnapshot::query()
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
            ->get([
                'marketplace_connection_id', 'product_id', 'sku_id',
                'quantity_active', 'quantity_fbs', 'purchase_price',
            ]);

        $productIds = $snapshots->pluck('product_id')->filter()->unique()->values();
        $recentCosts = AnalyticsOrderItem::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->whereIn('product_id', $productIds)
            ->where('purchase_price', '>', 0)
            ->orderByDesc('event_at')
            ->get(['marketplace_connection_id', 'product_id', 'purchase_price'])
            ->unique(fn ($item) => $item->marketplace_connection_id.'|'.$item->product_id)
            ->keyBy(fn ($item) => $item->marketplace_connection_id.'|'.$item->product_id);

        $capital = [
            'available' => $snapshots->isNotEmpty(),
            'estimate_uzs' => 0,
            'fbo_estimate_uzs' => 0,
            'fbs_estimate_uzs' => 0,
            'stocked_skus' => 0,
            'priced_stock_skus' => 0,
            'missing_cost_stock_skus' => 0,
            'unpriced_stock_units' => 0,
            'finance_cost_fallback_skus' => 0,
            'complete' => true,
        ];

        foreach ($snapshots as $snapshot) {
            $fboUnits = max(0, (int) $snapshot->quantity_active);
            $fbsUnits = max(0, (int) $snapshot->quantity_fbs);
            $stockUnits = $fboUnits + $fbsUnits;
            if ($stockUnits <= 0) {
                continue;
            }

            $capital['stocked_skus']++;
            $unitCost = (int) ($snapshot->purchase_price ?? 0);
            $costSource = 'snapshot';
            if ($unitCost <= 0) {
                $key = $snapshot->marketplace_connection_id.'|'.$snapshot->product_id;
                $fallback = $recentCosts->get($key);
                $unitCost = (int) ($fallback?->purchase_price ?? 0);
                $costSource = 'finance_fallback';
            }

            if ($unitCost <= 0) {
                $capital['missing_cost_stock_skus']++;
                $capital['unpriced_stock_units'] += $stockUnits;
                $capital['complete'] = false;

                continue;
            }

            $capital['priced_stock_skus']++;
            if ($costSource === 'finance_fallback') {
                $capital['finance_cost_fallback_skus']++;
            }
            $capital['fbo_estimate_uzs'] += $fboUnits * $unitCost;
            $capital['fbs_estimate_uzs'] += $fbsUnits * $unitCost;
            $capital['estimate_uzs'] += $stockUnits * $unitCost;
        }

        $expenses = AnalyticsExpenseItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->where('status', 'CONFIRMED')
            ->where('payment_type', 'OUTCOME')
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->selectRaw("
                CASE
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%logistik%' THEN 'Logistika'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%saqlash%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%ombor%' THEN 'Saqlash'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%targ%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%reklam%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%promo%' THEN 'Marketing'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%jarima%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%shtraf%' THEN 'Jarimalar'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%yechib olish%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%withdraw%' THEN 'Pul yechish xizmati'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%komiss%' THEN 'Komissiya'
                    WHEN LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%qaytar%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%refund%'
                      OR LOWER(COALESCE(name, '') || ' ' || COALESCE(source, '')) LIKE '%vozvrat%' THEN 'Qaytarishlar'
                    ELSE 'Boshqa'
                END AS category,
                COUNT(*) AS payment_count,
                COALESCE(SUM(payment_price), 0) AS total_api_units
            ")
            ->groupBy('category')
            ->orderByDesc('total_api_units')
            ->get()
            ->map(fn ($item) => [
                'category' => $item->category,
                'payment_count' => (int) $item->payment_count,
                'total_api_units' => (int) $item->total_api_units,
            ])
            ->values();

        return [
            'returns' => [
                'returned_units' => (int) ($returnTotals->returned_units ?? 0),
                'priced_returned_units' => (int) ($returnTotals->priced_returned_units ?? 0),
                'unpriced_returned_units' => max(
                    0,
                    (int) ($returnTotals->returned_units ?? 0) - (int) ($returnTotals->priced_returned_units ?? 0)
                ),
                'value_estimate_uzs' => (int) ($returnTotals->returned_value_estimate_uzs ?? 0),
                'value_complete' => (int) ($returnTotals->returned_units ?? 0) === (int) ($returnTotals->priced_returned_units ?? 0),
                'products' => $returnedProducts,
            ],
            'frozen_capital' => $capital,
            'zero_profit_products' => [
                'count' => $zeroProfitProducts->count(),
                'items' => $zeroProfitProducts,
            ],
            'expense_breakdown' => [
                'currency_unit' => 'API unit; Uzum OpenAPI does not specify paymentPrice currency.',
                'items' => $expenses,
            ],
        ];
    }
}
