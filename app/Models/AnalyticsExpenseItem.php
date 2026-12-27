<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AnalyticsExpenseItem extends Model
{
    protected $fillable = [
        'workspace_id',
        'marketplace_connection_id',
        'external_payment_id',
        'external_id',
        'code',
        'event_at',
        'event_date',
        'date_created_at',
        'date_updated_at',
        'name',
        'source',
        'shop_id',
        'seller_id',
        'payment_price',
        'amount',
        'status',
        'payment_type',
        'last_seen_at',
    ];

    protected function casts(): array
    {
        return [
            'event_at' => 'datetime',
            'event_date' => 'date',
            'date_created_at' => 'datetime',
            'date_updated_at' => 'datetime',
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
