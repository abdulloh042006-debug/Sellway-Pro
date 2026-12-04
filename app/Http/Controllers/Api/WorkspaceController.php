<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\WorkspaceResource;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WorkspaceController extends Controller
{
    public function index(Request $request)
    {
        return WorkspaceResource::collection($request->user()->workspaces()->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'timezone' => ['nullable', 'timezone'],
        ]);

        $workspace = DB::transaction(function () use ($request, $data) {
            $base = Str::slug($data['name']) ?: 'workspace';
            $slug = $base;
            while (Workspace::where('slug', $slug)->exists()) {
                $slug = $base.'-'.Str::lower(Str::random(5));
            }

            $workspace = Workspace::create([
                'name' => $data['name'],
                'slug' => $slug,
                'owner_id' => $request->user()->id,
                'timezone' => $data['timezone'] ?? 'Asia/Tashkent',
            ]);
            $workspace->memberships()->create(['user_id' => $request->user()->id, 'role' => 'owner']);

            return $workspace;
        });

        return (new WorkspaceResource($workspace))->response()->setStatusCode(201);
    }

    public function members(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $this->authorize('manageMembers', $workspace);

        return response()->json([
            'data' => $workspace->memberships()->with('user:id,name,email')->get()->map(fn ($m) => [
                'user_id' => $m->user_id,
                'name' => $m->user->name,
                'email' => $m->user->email,
                'role' => $m->role,
            ]),
        ]);
    }
}
