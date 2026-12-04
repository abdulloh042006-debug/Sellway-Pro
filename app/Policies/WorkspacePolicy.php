<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMembership;

class WorkspacePolicy
{
    private function membership(User $user, Workspace $workspace): ?WorkspaceMembership
    {
        return $workspace->memberships()->where('user_id', $user->id)->first();
    }

    public function view(User $user, Workspace $workspace): bool
    {
        return $this->membership($user, $workspace) !== null;
    }

    public function update(User $user, Workspace $workspace): bool
    {
        return $this->membership($user, $workspace)?->canManage() ?? false;
    }

    public function manageMembers(User $user, Workspace $workspace): bool
    {
        return $this->update($user, $workspace);
    }

    public function delete(User $user, Workspace $workspace): bool
    {
        return $workspace->owner_id === $user->id;
    }
}
