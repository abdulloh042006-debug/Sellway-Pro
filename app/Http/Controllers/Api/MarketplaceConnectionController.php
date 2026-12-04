<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\UzumApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\ConnectUzumRequest;
use App\Http\Requests\DiscoverUzumShopsRequest;
use App\Http\Resources\ConnectionResource;
use App\Http\Resources\SyncRunResource;
use App\Jobs\SyncUzumResourceJob;
use App\Models\MarketplaceConnection;
use App\Models\SyncRun;
use App\Services\AuditLogger;
use App\Services\Uzum\UzumApiClient;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MarketplaceConnectionController extends Controller
{
    private const RESOURCES = ['products', 'stocks', 'orders', 'finance_orders', 'finance_expenses'];

    public function index(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $this->authorize('viewAny', [MarketplaceConnection::class, $workspace]);

        return ConnectionResource::collection($workspace->connections()->latest()->get());
    }

    /** Test a seller token without storing it. GET /v1/shops returns a documented array of {id,name}. */
    public function discover(DiscoverUzumShopsRequest $request)
    {
        try {
            $shops = (new UzumApiClient($request->validated('api_token')))->shops();

            if (! array_is_list($shops)) {
                return response()->json([
                    'message' => 'Uzum returned an unrecognized shops response; no token was stored.',
                    'code' => 'shops_schema_mismatch',
                ], 502);
            }

            $safeShops = collect($shops)->filter(fn ($shop) => is_array($shop))
                ->map(fn ($shop) => [
                    'id' => isset($shop['id']) ? (string) $shop['id'] : null,
                    'name' => isset($shop['name']) ? (string) $shop['name'] : null,
                ])->values();

            return response()->json(['shops' => $safeShops]);
        } catch (UzumApiException $e) {
            return response()->json(['message' => $e->getMessage(), 'code' => $e->errorCode], $e->httpStatus === 401 ? 422 : 502);
        }
    }

    public function store(ConnectUzumRequest $request, AuditLogger $audit)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $this->authorize('create', [MarketplaceConnection::class, $workspace]);
        $data = $request->validated();

        if (filter_var($data['read_only'] ?? true, FILTER_VALIDATE_BOOLEAN) !== true) {
            return response()->json(['message' => 'Only read-only connections are supported.'], 422);
        }

        try {
            $shops = (new UzumApiClient($data['api_token']))->shops();
        } catch (UzumApiException $e) {
            return response()->json(['message' => $e->getMessage(), 'code' => $e->errorCode], $e->httpStatus === 401 ? 422 : 502);
        }

        // Never attach a token to a shop that the token cannot actually access.
        $shopIsAccessible = is_array($shops) && collect($shops)->contains(
            fn ($shop) => is_array($shop) && isset($shop['id']) && (string) $shop['id'] === (string) $data['shop_id']
        );

        if (! $shopIsAccessible) {
            return response()->json([
                'message' => 'The selected shop is not available to this API key.',
                'code' => 'shop_not_accessible',
            ], 422);
        }

        $connection = $workspace->connections()->create([
            'provider' => 'uzum',
            'name' => $data['name'],
            'shop_id' => $data['shop_id'],
            'api_token' => $data['api_token'],
            'status' => 'pending',
            'is_read_only' => true,
            'settings' => ['page_size' => config('services.uzum.page_size', 50)],
            'created_by' => $request->user()->id,
        ]);

        $audit->record($workspace, $request->user(), 'marketplace.connection.created', $connection, [
            'provider' => 'uzum',
            'shop_id' => $connection->shop_id,
            'read_only' => true,
        ]);

        return (new ConnectionResource($connection))->response()->setStatusCode(201);
    }

    public function test(Request $request, int $connection, AuditLogger $audit)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $model = $workspace->connections()->whereKey($connection)->firstOrFail();
        $this->authorize('test', $model);

        try {
            $shops = (new UzumApiClient($model->api_token))->shops();
            $shopIsAccessible = is_array($shops) && collect($shops)->contains(
                fn ($shop) => is_array($shop) && isset($shop['id']) && (string) $shop['id'] === (string) $model->shop_id
            );

            if (! $shopIsAccessible) {
                $model->forceFill(['status' => 'error'])->save();
                $audit->record($workspace, $request->user(), 'marketplace.connection.test_failed', $model, [
                    'error_code' => 'shop_not_accessible',
                ]);

                return response()->json([
                    'message' => 'The selected shop is not available to this API key.',
                    'code' => 'shop_not_accessible',
                ], 422);
            }

            $model->forceFill(['status' => 'connected'])->save();
            $audit->record($workspace, $request->user(), 'marketplace.connection.tested', $model, ['status' => 'connected']);

            return response()->json([
                'message' => 'Uzum API connection succeeded.',
                'connection' => new ConnectionResource($model),
            ]);
        } catch (UzumApiException $e) {
            $model->forceFill(['status' => 'error'])->save();
            $audit->record($workspace, $request->user(), 'marketplace.connection.test_failed', $model, [
                'error_code' => $e->errorCode,
            ]);

            return response()->json(['message' => $e->getMessage(), 'code' => $e->errorCode], $e->httpStatus === 401 ? 422 : 502);
        }
    }

    public function sync(Request $request, int $connection, AuditLogger $audit)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $model = $workspace->connections()->whereKey($connection)->firstOrFail();
        $this->authorize('sync', $model);
        abort_unless($model->is_read_only, 409, 'This application only supports read-only sync.');

        $created = [];
        foreach (self::RESOURCES as $resource) {
            $idempotencyKey = 'manual:'.$resource.':'.Str::uuid();
            $run = SyncRun::create([
                'workspace_id' => $workspace->id,
                'marketplace_connection_id' => $model->id,
                'resource' => $resource,
                'status' => 'queued',
                'idempotency_key' => $idempotencyKey,
            ]);
            SyncUzumResourceJob::dispatch($run->id, $model->id, $resource, 0)
                ->onQueue('integrations')
                ->afterCommit();
            $created[] = $run;
        }

        $audit->record($workspace, $request->user(), 'marketplace.sync.queued', $model, ['resources' => self::RESOURCES]);

        return response()->json(['data' => SyncRunResource::collection(collect($created))], 202);
    }

    public function runs(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $runs = $workspace->syncRuns()->latest()->paginate(30);

        return SyncRunResource::collection($runs);
    }

    public function records(Request $request, string $resource)
    {
        abort_unless(in_array($resource, self::RESOURCES, true), 404);
        $workspace = $request->attributes->get('currentWorkspace');
        $records = $workspace->marketplaceRecords()
            ->where('record_type', $resource)
            ->when($request->integer('connection_id'), fn ($q, $id) => $q->where('marketplace_connection_id', $id))
            ->orderBy('page_number')
            ->paginate(min(max($request->integer('per_page', 20), 1), 100));

        return response()->json([
            'data' => $records->items(),
            'meta' => [
                'current_page' => $records->currentPage(),
                'last_page' => $records->lastPage(),
                'per_page' => $records->perPage(),
                'total' => $records->total(),
            ],
        ]);
    }

    public function destroy(Request $request, int $connection, AuditLogger $audit)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $model = $workspace->connections()->whereKey($connection)->firstOrFail();
        $this->authorize('delete', $model);
        $audit->record($workspace, $request->user(), 'marketplace.connection.deleted', $model, [
            'provider' => $model->provider,
            'shop_id' => $model->shop_id,
        ]);
        $model->delete();

        return response()->json(['message' => 'Connection deleted.']);
    }
}
