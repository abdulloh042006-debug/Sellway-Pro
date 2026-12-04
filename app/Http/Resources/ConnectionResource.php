<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ConnectionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'name' => $this->name,
            'shop_id' => $this->shop_id,
            'status' => $this->status,
            'read_only' => $this->is_read_only,
            'last_successful_sync_at' => $this->last_successful_sync_at,
            'created_at' => $this->created_at,
        ];
    }
}
