<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AnalyticsOrderItem extends Model
{
    protected $fillable = [
        'workspace_id', 'marketplace_connection_id', 'external_item_id', 'order_id',
        'product_id', 'seller_sku_code', 'product_title', 'sku_title', 'status',
        'event_at', 'event_date', 'quantity', 'returned_quantity', 'cancelled_quantity',
        'seller_price', 'commission', 'seller_profit', 'purchase_price',
        'logistic_delivery_fee', 'withdrawn_profit', 'last_seen_at',
    ];

    protected function casts(): array
    {
        return [
            'event_at' => 'datetime',
            'event_date' => 'date',
            'last_seen_at' => 'datetime',
        ];
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function connection(): BelongsTo
    {
        return $this->belongsTo(MarketplaceConnection::class, 'marketplace_connection_id');
    }
}
