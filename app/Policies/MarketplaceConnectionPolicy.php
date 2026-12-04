<?php

namespace App\Policies;

use App\Models\MarketplaceConnection;
use App\Models\User;
use App\Models\Workspace;

class MarketplaceConnectionPolicy
{
    public function viewAny(User $user, Workspace $workspace): bool
    {
        return $workspace->memberships()->where('user_id', $user->id)->exists();
    }

    public function create(User $user, Workspace $workspace): bool
    {
        $membership = $workspace->memberships()->where('user_id', $user->id)->first();

        return $membership?->canManage() ?? false;
    }

    public function view(User $user, MarketplaceConnection $connection): bool
    {
        return $connection->workspace?->memberships()->where('user_id', $user->id)->exists() ?? false;
    }

    public function test(User $user, MarketplaceConnection $connection): bool
    {
        return $this->manage($user, $connection);
    }

    public function delete(User $user, MarketplaceConnection $connection): bool
    {
        return $this->manage($user, $connection);
    }

    public function sync(User $user, MarketplaceConnection $connection): bool
    {
        $membership = $connection->workspace?->memberships()->where('user_id', $user->id)->first();

        return $membership?->canSync() ?? false;
    }

    private function manage(User $user, MarketplaceConnection $connection): bool
    {
        $membership = $connection->workspace?->memberships()->where('user_id', $user->id)->first();

        return $membership?->canManage() ?? false;
    }
}
