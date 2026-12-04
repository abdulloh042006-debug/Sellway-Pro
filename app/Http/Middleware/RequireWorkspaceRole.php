<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireWorkspaceRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $membership = $request->attributes->get('workspaceMembership');
        abort_unless($membership, 500, 'Workspace middleware is not configured.');
        abort_unless(in_array($membership->role, $roles, true), 403, 'Insufficient workspace role.');

        return $next($request);
    }
}
