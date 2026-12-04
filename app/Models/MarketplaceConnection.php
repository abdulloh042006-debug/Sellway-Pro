<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MarketplaceConnection extends Model
{
    protected $fillable = [
        'workspace_id', 'provider', 'name', 'shop_id', 'api_token',
        'status', 'is_read_only', 'settings', 'sync_cursor',
        'last_successful_sync_at', 'created_by',
    ];

    protected $hidden = ['api_token'];

    protected function casts(): array
    {
        return [
            'api_token' => 'encrypted',
            'is_read_only' => 'boolean',
            'settings' => 'array',
            'sync_cursor' => 'array',
            'last_successful_sync_at' => 'datetime',
        ];
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function syncRuns(): HasMany
    {
        return $this->hasMany(SyncRun::class);
    }

    public function records(): HasMany
    {
        return $this->hasMany(MarketplaceRecord::class);
    }
}
