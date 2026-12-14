<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AnalyticsProductSnapshot extends Model
{
    protected $fillable = [
        'workspace_id', 'marketplace_connection_id', 'snapshot_date', 'product_id',
        'sku_id', 'product_title', 'sku_title', 'category', 'rating', 'product_status',
        'marketplace_rank', 'price', 'purchase_price', 'quantity_active', 'quantity_fbs',
        'quantity_sold', 'quantity_returned', 'quantity_defected', 'turnover',
        'average_daily_sales', 'last_seen_at',
    ];

    protected function casts(): array
    {
        return [
            'snapshot_date' => 'date',
            'rating' => 'decimal:2',
            'turnover' => 'decimal:2',
            'average_daily_sales' => 'decimal:3',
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
