<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ResolveCurrentWorkspace
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        abort_unless($user, 401);

        $workspaceId = $request->header('X-Workspace-ID');
        if (! filter_var($workspaceId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])) {
            return response()->json([
                'message' => 'X-Workspace-ID header is required for workspace-scoped endpoints.',
                'code' => 'workspace_required',
            ], 422);
        }

        $membership = $user->memberships()
            ->with('workspace')
            ->where('workspace_id', $workspaceId)
            ->first();

        abort_unless($membership && $membership->workspace, 404, 'Workspace not found.');

        $request->attributes->set('currentWorkspace', $membership->workspace);
        $request->attributes->set('workspaceMembership', $membership);

        return $next($request);
    }
}
