<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkspaceAiConsent extends Model
{
    protected $fillable = [
        'workspace_id',
        'accepted_by_user_id',
        'terms_version',
        'non_confidential_data_confirmed',
        'adult_user_confirmed',
        'accepted_at',
    ];

    protected function casts(): array
    {
        return [
            'accepted_at' => 'datetime',
            'non_confidential_data_confirmed' => 'boolean',
            'adult_user_confirmed' => 'boolean',
        ];
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function acceptedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'accepted_by_user_id');
    }
}
