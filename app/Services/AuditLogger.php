<?php

namespace App\Services;

use App\Models\AuditEvent;
use App\Models\User;
use App\Models\Workspace;

class AuditLogger
{
    public function record(Workspace $workspace, ?User $actor, string $event, ?object $subject = null, array $properties = []): void
    {
        unset($properties['api_token'], $properties['token'], $properties['authorization'], $properties['password']);

        AuditEvent::create([
            'workspace_id' => $workspace->id,
            'user_id' => $actor?->id,
            'event' => $event,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject && isset($subject->id) ? (string) $subject->id : null,
            'properties' => $properties,
            'created_at' => now(),
        ]);
    }
}
