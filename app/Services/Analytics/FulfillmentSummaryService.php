<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsOrderItem;
use App\Models\MarketplaceConnection;
use App\Models\MarketplaceRecord;
use App\Models\SyncRun;
use App\Models\Workspace;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

class FulfillmentSummaryService
{
    public function summary(Workspace $workspace, Carbon $from, Carbon $to, ?int $connectionId = null): array
    {
        $connections = $workspace->connections()
            ->where('provider', 'uzum')
            ->when($connectionId, fn (Builder $query) => $query->whereKey($connectionId))
            ->get();

        $fboInvoices = [];
        $fbsOrders = [];
        foreach ($connections as $connection) {
            $fboInvoices = array_merge($fboInvoices, $this->resourceItems($connection, 'fbo_invoices'));
            $fbsOrders = array_merge($fbsOrders, $this->resourceItems($connection, 'fbs_orders'));
        }

        $fboStatuses = collect($fboInvoices)->map(fn (array $invoice) => strtoupper((string) (
            data_get($invoice, 'invoiceStatus.value') ?? data_get($invoice, 'status') ?? 'UNKNOWN'
        )));
        $fboPending = $fboStatuses->filter(fn (string $status) => in_array($status, [
            'PENDING', 'CREATED', 'ACCEPTANCE_IN_PROGRESS', 'IN_PROGRESS',
        ], true))->count();
        $fboAccepted = $fboStatuses->filter(fn (string $status) => $status === 'ACCEPTED')->count();
        $fboCanceled = $fboStatuses->filter(fn (string $status) => in_array($status, ['CANCELED', 'CANCELLED'], true))->count();
        $itemsToStock = (int) collect($fboInvoices)->sum(fn (array $invoice) => (int) ($invoice['totalToStock'] ?? 0));
        $itemsAccepted = (int) collect($fboInvoices)->sum(fn (array $invoice) => (int) ($invoice['totalAccepted'] ?? 0));

        $fbsStatusCounts = collect($fbsOrders)->countBy(fn (array $order) => strtoupper((string) ($order['status'] ?? 'UNKNOWN')));
        $fbsItems = (int) collect($fbsOrders)->sum(fn (array $order) => collect($order['orderItems'] ?? [])->sum(
            fn ($item) => is_array($item) ? (int) ($item['amount'] ?? 0) : 0
        ));

        $finance = AnalyticsOrderItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));
        $ready = (clone $finance)->where('status', 'TO_WITHDRAW');
        $processing = (clone $finance)->where('status', 'PROCESSING');
        $withdrawn = (clone $finance)->where('withdrawn_profit', '>', 0);

        return [
            'fbo' => [
                'available' => count($fboInvoices) > 0,
                'source' => 'fbo_supply_invoices',
                'invoice_count' => count($fboInvoices),
                'in_delivery_invoices' => $fboPending,
                'accepted_invoices' => $fboAccepted,
                'cancelled_invoices' => $fboCanceled,
                'items_to_stock' => $itemsToStock,
                'items_accepted' => $itemsAccepted,
                'items_pending_acceptance' => max(0, $itemsToStock - $itemsAccepted),
            ],
            'fbs' => [
                'available' => count($fbsOrders) > 0,
                'source' => 'fbs_orders',
                'orders_total' => count($fbsOrders),
                'items_total' => $fbsItems,
                'packing' => (int) ($fbsStatusCounts['PACKING'] ?? 0),
                'pending_delivery' => (int) ($fbsStatusCounts['PENDING_DELIVERY'] ?? 0),
                'delivering' => (int) ($fbsStatusCounts['DELIVERING'] ?? 0),
                'accepted_at_drop_off' => (int) ($fbsStatusCounts['ACCEPTED_AT_DP'] ?? 0),
                'at_customer_pickup_point' => (int) ($fbsStatusCounts['DELIVERED_TO_CUSTOMER_DELIVERY_POINT'] ?? 0),
                'delivered' => (int) ($fbsStatusCounts['DELIVERED'] ?? 0),
                'completed' => (int) ($fbsStatusCounts['COMPLETED'] ?? 0),
                'cancelled' => (int) (($fbsStatusCounts['CANCELED'] ?? 0) + ($fbsStatusCounts['PENDING_CANCELLATION'] ?? 0)),
                'returned' => (int) ($fbsStatusCounts['RETURNED'] ?? 0),
                'status_counts' => $fbsStatusCounts->all(),
            ],
            'payments' => [
                'available' => (clone $finance)->exists(),
                'scope' => 'all_schemes',
                'ready_to_withdraw_orders' => (clone $ready)->whereNotNull('order_id')->distinct('order_id')->count('order_id'),
                'ready_to_withdraw_profit_uzs' => (int) (clone $ready)->sum('seller_profit'),
                'processing_orders' => (clone $processing)->whereNotNull('order_id')->distinct('order_id')->count('order_id'),
                'processing_profit_uzs' => (int) (clone $processing)->sum('seller_profit'),
                'withdrawn_orders' => (clone $withdrawn)->whereNotNull('order_id')->distinct('order_id')->count('order_id'),
                'withdrawn_profit_uzs' => (int) (clone $withdrawn)->sum('withdrawn_profit'),
            ],
            'notes' => [
                'fbo' => 'FBO status is based on seller supply invoices delivered to the Uzum warehouse; it is not a buyer order pickup status.',
                'fbs' => 'FBS order statuses come from the order endpoint. At customer pickup point means DELIVERED_TO_CUSTOMER_DELIVERY_POINT.',
                'payments' => 'The finance order-item schema exposes TO_WITHDRAW, PROCESSING and withdrawnProfit, but does not expose FBO/FBS scheme. Payment totals are therefore shown across all schemes, not split by FBO/FBS.',
            ],
        ];
    }

    /** @return list<array<string, mixed>> */
    private function resourceItems(MarketplaceConnection $connection, string $resource): array
    {
        $latestRun = SyncRun::query()
            ->where('marketplace_connection_id', $connection->id)
            ->where('resource', $resource)
            ->whereIn('status', ['succeeded', 'partial'])
            ->whereNotNull('completed_at')
            ->latest('completed_at')
            ->first();

        if (! $latestRun || $latestRun->pages_processed < 1) {
            return [];
        }

        $records = MarketplaceRecord::query()
            ->where('workspace_id', $connection->workspace_id)
            ->where('marketplace_connection_id', $connection->id)
            ->where('record_type', $resource)
            ->whereBetween('page_number', [0, max(0, $latestRun->pages_processed - 1)])
            ->orderBy('page_number')
            ->get(['payload']);

        $items = [];
        foreach ($records as $record) {
            $payload = $record->payload ?? [];
            $pageItems = $resource === 'fbo_invoices'
                ? (array_is_list($payload) ? $payload : data_get($payload, 'payload.invoices', []))
                : data_get($payload, 'payload.orders', data_get($payload, 'orders', []));

            if (is_array($pageItems) && array_is_list($pageItems)) {
                foreach ($pageItems as $item) {
                    if (is_array($item)) {
                        $items[] = $item;
                    }
                }
            }
        }

        return $items;
    }
}
