<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SyncRunResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'connection_id' => $this->marketplace_connection_id,
            'resource' => $this->resource->getAttribute('resource'),
            'status' => $this->status,
            'pages_processed' => $this->pages_processed,
            'records_processed' => $this->records_processed,
            'started_at' => $this->started_at,
            'completed_at' => $this->completed_at,
            'error_code' => $this->error_code,
            'safe_error' => $this->safe_error,
        ];
    }
}
