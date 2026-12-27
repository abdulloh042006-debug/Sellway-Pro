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
use App\Models\MarketplaceRecord;
use App\Models\SyncRun;
use App\Models\WorkspaceSubscription;
use App\Services\AuditLogger;
use App\Services\Uzum\UzumApiClient;
use App\Services\Uzum\UzumPayloadSanitizer;
use App\Services\Uzum\UzumSyncWindow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MarketplaceConnectionController extends Controller
{
    private const RESOURCES = ['products', 'fbs_orders', 'fbo_invoices', 'finance_orders', 'finance_expenses'];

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
            return $this->apiErrorResponse($e);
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
            return $this->apiErrorResponse($e);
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

        // Lock the subscription row so simultaneous connection requests cannot
        // exceed the workspace's shop allowance or race into a unique-key error.
        $result = DB::transaction(function () use ($workspace, $data, $request): array {
            $subscription = WorkspaceSubscription::query()
                ->where('workspace_id', $workspace->id)
                ->lockForUpdate()
                ->firstOrFail();

            $alreadyConnected = $workspace->connections()
                ->where('provider', 'uzum')
                ->where('shop_id', $data['shop_id'])
                ->exists();

            if ($alreadyConnected) {
                return ['error' => 'shop_already_connected'];
            }

            $plan = config('sellway.plans.'.$subscription->plan_code)
                ?? config('sellway.plans.start');
            $shopLimit = max(1, (int) data_get($plan, 'limits.shops', 1));
            $shopCount = $workspace->connections()->count();

            if ($shopCount >= $shopLimit) {
                return [
                    'error' => 'shop_limit_reached',
                    'limit' => $shopLimit,
                    'used' => $shopCount,
                    'plan_code' => $subscription->plan_code,
                ];
            }

            return ['connection' => $workspace->connections()->create([
                'provider' => 'uzum',
                'name' => $data['name'],
                'shop_id' => $data['shop_id'],
                'api_token' => $data['api_token'],
                'status' => 'pending',
                'is_read_only' => true,
                'settings' => ['page_size' => config('services.uzum.page_size', 50)],
                'created_by' => $request->user()->id,
            ])];
        });

        if (($result['error'] ?? null) === 'shop_already_connected') {
            return response()->json([
                'message' => 'This Uzum shop is already connected to this workspace.',
                'code' => 'shop_already_connected',
            ], 409);
        }

        if (($result['error'] ?? null) === 'shop_limit_reached') {
            return response()->json([
                'message' => 'This workspace has reached the shop limit for its current plan.',
                'code' => 'shop_limit_reached',
                'current_plan' => $result['plan_code'],
                'shop_limit' => $result['limit'],
                'shops_used' => $result['used'],
                'plans_endpoint' => '/api/plans',
            ], 402);
        }

        /** @var MarketplaceConnection $connection */
        $connection = $result['connection'];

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

            return $this->apiErrorResponse($e);
        }
    }

    public function sync(Request $request, int $connection, AuditLogger $audit, UzumSyncWindow $syncWindow)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $model = $workspace->connections()->whereKey($connection)->firstOrFail();
        $this->authorize('sync', $model);
        abort_unless($model->is_read_only, 409, 'This application only supports read-only sync.');

        // Serialize manual sync requests for this connection and refuse duplicate
        // queued/running batches before placing more work on the free queue worker.
        $created = DB::transaction(function () use ($workspace, $model, $syncWindow): ?array {
            $connection = MarketplaceConnection::query()
                ->whereKey($model->id)
                ->lockForUpdate()
                ->firstOrFail();

            $hasActiveRuns = SyncRun::query()
                ->where('marketplace_connection_id', $connection->id)
                ->whereIn('status', ['queued', 'running'])
                ->exists();

            if ($hasActiveRuns) {
                return null;
            }

            $window = $syncWindow->forConnection($connection);
            $runs = [];
            foreach (self::RESOURCES as $resource) {
                $run = SyncRun::create([
                    'workspace_id' => $workspace->id,
                    'marketplace_connection_id' => $connection->id,
                    'resource' => $resource,
                    'status' => 'queued',
                    'idempotency_key' => 'manual:'.$resource.':'.Str::uuid(),
                ]);
                SyncUzumResourceJob::dispatch(
                    $run->id,
                    $connection->id,
                    $resource,
                    0,
                    $window['dateFromMs'],
                    $window['dateToMs']
                )->onQueue('integrations')->afterCommit();
                $runs[] = $run;
            }

            return $runs;
        });

        if ($created === null) {
            return response()->json([
                'message' => 'A synchronization batch is already queued or running for this shop.',
                'code' => 'sync_already_running',
            ], 409);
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

    public function records(Request $request, string $resource, UzumPayloadSanitizer $sanitizer)
    {
        abort_unless(in_array($resource, self::RESOURCES, true), 404);
        $workspace = $request->attributes->get('currentWorkspace');
        $records = $workspace->marketplaceRecords()
            ->where('record_type', $resource)
            ->when($request->integer('connection_id'), fn ($q, $id) => $q->where('marketplace_connection_id', $id))
            ->orderBy('page_number')
            ->paginate(min(max($request->integer('per_page', 20), 1), 100));

        $records->getCollection()->transform(function (MarketplaceRecord $record) use ($sanitizer): array {
            return [
                'id' => $record->id,
                'workspace_id' => $record->workspace_id,
                'marketplace_connection_id' => $record->marketplace_connection_id,
                'record_type' => $record->record_type,
                'external_key' => $record->external_key,
                'page_number' => $record->page_number,
                'payload' => $sanitizer->sanitize($record->payload ?? []),
                'fetched_at' => $record->fetched_at,
                'created_at' => $record->created_at,
                'updated_at' => $record->updated_at,
            ];
        });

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

    private function apiErrorResponse(UzumApiException $exception)
    {
        $status = match ($exception->httpStatus) {
            401 => 422,
            403 => 403,
            429 => 429,
            default => 502,
        };

        $headers = $status === 429
            ? ['Retry-After' => (string) max(1, $exception->retryAfterSeconds ?? 60)]
            : [];

        return response()->json([
            'message' => $exception->getMessage(),
            'code' => $exception->errorCode,
        ], $status, $headers);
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
