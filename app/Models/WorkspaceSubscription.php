<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkspaceSubscription extends Model
{
    protected $fillable = [
        'workspace_id', 'plan_code', 'analytics_addon', 'status',
        'trial_ends_at', 'valid_until', 'billing_reference',
    ];

    protected function casts(): array
    {
        return [
            'analytics_addon' => 'boolean',
            'trial_ends_at' => 'datetime',
            'valid_until' => 'datetime',
        ];
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function isActive(): bool
    {
        if ($this->status === 'active') {
            return ! $this->valid_until || $this->valid_until->isFuture();
        }

        return $this->status === 'trialing'
            && $this->trial_ends_at?->isFuture() === true;
    }
}
