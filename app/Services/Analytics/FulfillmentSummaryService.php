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

        $fboStatusCounts = collect($fboInvoices)->countBy(fn (array $invoice) => $this->status(
            data_get($invoice, 'invoiceStatus.value') ?? ($invoice['status'] ?? null)
        ));
        $pendingStatuses = ['PENDING', 'CREATED', 'ACCEPTANCE_IN_PROGRESS', 'IN_PROGRESS'];
        $fboPending = (int) $fboStatusCounts->only($pendingStatuses)->sum();
        $fboAccepted = (int) ($fboStatusCounts['ACCEPTED'] ?? 0);
        $fboCanceled = (int) $fboStatusCounts->only(['CANCELED', 'CANCELLED'])->sum();
        $fboUnclassified = count($fboInvoices) - $fboPending - $fboAccepted - $fboCanceled;

        $fboPendingQuantities = [];
        foreach ($fboInvoices as $invoice) {
            $status = $this->status(data_get($invoice, 'invoiceStatus.value') ?? ($invoice['status'] ?? null));
            if (in_array($status, $pendingStatuses, true)) {
                $toStock = $this->quantity($invoice['totalToStock'] ?? null);
                $accepted = $this->quantity($invoice['totalAccepted'] ?? null);
                $fboPendingQuantities[] = $toStock === null || $accepted === null ? null : max(0, $toStock - $accepted);
            }
        }

        $fbsStatusCounts = collect($fbsOrders)->countBy(fn (array $order) => $this->status($order['status'] ?? null));
        $fbsItems = $this->sumKnown(collect($fbsOrders)->map(function (array $order): ?int {
            $items = $order['orderItems'] ?? null;
            if (! is_array($items) || ! array_is_list($items)) {
                return null;
            }

            return $this->sumKnown(array_map(
                fn ($item): ?int => is_array($item) ? $this->quantity($item['amount'] ?? null) : null,
                $items
            ));
        }));

        $finance = AnalyticsOrderItem::query()
            ->where('workspace_id', $workspace->id)
            ->whereDate('event_date', '>=', $from->toDateString())
            ->whereDate('event_date', '<=', $to->toDateString())
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId));
        $withOrderId = static fn (Builder $query): Builder => $query->whereRaw("NULLIF(TRIM(order_id), '') IS NOT NULL");
        $withoutOrderId = (clone $finance)->whereRaw("NULLIF(TRIM(order_id), '') IS NULL");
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
                'unclassified_invoices' => $fboUnclassified,
                'items_to_stock' => $this->sumKnown(collect($fboInvoices)->map(
                    fn (array $invoice): ?int => $this->quantity($invoice['totalToStock'] ?? null)
                )),
                'items_accepted' => $this->sumKnown(collect($fboInvoices)->map(
                    fn (array $invoice): ?int => $this->quantity($invoice['totalAccepted'] ?? null)
                )),
                'items_pending_acceptance' => $fboUnclassified === 0 ? $this->sumKnown($fboPendingQuantities) : null,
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
                'cancelled' => (int) $fbsStatusCounts->only(['CANCELED', 'CANCELLED'])->sum(),
                'pending_cancellation' => (int) ($fbsStatusCounts['PENDING_CANCELLATION'] ?? 0),
                'unknown_status_orders' => (int) ($fbsStatusCounts['UNKNOWN'] ?? 0),
                'returned' => (int) ($fbsStatusCounts['RETURNED'] ?? 0),
                'status_counts' => $fbsStatusCounts->all(),
            ],
            'payments' => [
                'available' => (clone $finance)->exists(),
                'scope' => 'all_schemes',
                'unattributed_item_count' => $withoutOrderId->count(),
                'ready_to_withdraw_orders' => $withOrderId(clone $ready)->distinct('order_id')->count('order_id'),
                'ready_to_withdraw_profit_uzs' => (int) (clone $ready)->sum('seller_profit'),
                'processing_orders' => $withOrderId(clone $processing)->distinct('order_id')->count('order_id'),
                'processing_profit_uzs' => (int) (clone $processing)->sum('seller_profit'),
                'withdrawn_orders' => $withOrderId(clone $withdrawn)->distinct('order_id')->count('order_id'),
                'withdrawn_profit_uzs' => (int) (clone $withdrawn)->sum('withdrawn_profit'),
            ],
            'notes' => [
                'fbo' => 'FBO status is based on seller supply invoices delivered to the Uzum warehouse; it is not a buyer order pickup status. Pending units only count open invoices, and missing source quantities are not counted as zero.',
                'fbs' => 'FBS order statuses come from the order endpoint. At customer pickup point means DELIVERED_TO_CUSTOMER_DELIVERY_POINT.',
                'payments' => 'The finance order-item schema exposes TO_WITHDRAW, PROCESSING and withdrawnProfit, but does not expose FBO/FBS scheme. Payment totals are therefore shown across all schemes, not split by FBO/FBS. Items without an order ID contribute to monetary totals, not to order counts.',
            ],
        ];
    }

    private function status(mixed $value): string
    {
        return is_string($value) && trim($value) !== '' ? strtoupper(trim($value)) : 'UNKNOWN';
    }

    private function quantity(mixed $value): ?int
    {
        if (! is_int($value) && ! is_string($value)) {
            return null;
        }

        $quantity = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);

        return $quantity === false ? null : $quantity;
    }

    /** @param iterable<int|null> $quantities */
    private function sumKnown(iterable $quantities): ?int
    {
        $total = 0;
        foreach ($quantities as $quantity) {
            if ($quantity === null) {
                return null;
            }
            $total += $quantity;
        }

        return $total;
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
