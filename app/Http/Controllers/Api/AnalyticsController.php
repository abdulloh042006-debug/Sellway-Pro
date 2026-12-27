<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AnalyticsAiUsage;
use App\Models\AnalyticsProductSnapshot;
use App\Models\WorkspaceAiConsent;
use App\Models\WorkspaceSubscription;
use App\Services\Analytics\AnalyticsDashboardService;
use App\Services\Analytics\FulfillmentSummaryService;
use App\Services\Analytics\GeminiAnalyticsService;
use App\Services\Analytics\MarketplaceManagementInsights;
use App\Services\Exports\CsvFormulaGuard;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;

class AnalyticsController extends Controller
{
    public function overview(
        Request $request,
        AnalyticsDashboardService $analytics,
        FulfillmentSummaryService $fulfillment,
        MarketplaceManagementInsights $managementInsights,
    ) {
        $workspace = $request->attributes->get('currentWorkspace');
        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);
        $data = $analytics->overview($workspace, $from, $to, $connectionId);
        $data['fulfillment'] = $fulfillment->summary($workspace, $from, $to, $connectionId);
        $data['management_insights'] = $managementInsights->summarize($workspace, $from, $to, $connectionId);

        return response()->json(['data' => $data]);
    }

    public function products(Request $request, AnalyticsDashboardService $analytics)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $connectionId = $this->connectionId($request);

        return response()->json([
            'data' => $analytics->products($workspace, $connectionId, $request->query('q')),
        ]);
    }

    public function orders(Request $request, AnalyticsDashboardService $analytics)
    {
        $validated = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'connection_id' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:40'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);
        $orders = $analytics->orderItemsQuery(
            $workspace,
            $from,
            $to,
            $connectionId,
            $validated['q'] ?? null,
            $validated['status'] ?? null,
        )->orderByDesc('event_at')->orderByDesc('id')->paginate((int) ($validated['per_page'] ?? 50));

        $orders->getCollection()->transform(fn ($item) => [
            'id' => $item->id,
            'order_id' => $item->order_id,
            'product_id' => $item->product_id,
            'product_title' => $item->product_title,
            'sku' => $item->seller_sku_code,
            'sku_title' => $item->sku_title,
            'status' => $item->status,
            'date' => $item->event_at?->toIso8601String(),
            'event_date' => $item->event_date?->toDateString(),
            'quantity' => (int) $item->quantity,
            'returned_quantity' => (int) $item->returned_quantity,
            'cancelled_quantity' => (int) $item->cancelled_quantity,
            'sold_quantity' => max(0, (int) $item->quantity - (int) $item->returned_quantity - (int) $item->cancelled_quantity),
            'seller_price_uzs' => (int) $item->seller_price,
            'commission_uzs' => (int) $item->commission,
            'logistics_uzs' => (int) $item->logistic_delivery_fee,
            'seller_profit_uzs' => (int) $item->seller_profit,
            'purchase_price_uzs' => (int) $item->purchase_price,
            'withdrawn_profit_uzs' => (int) $item->withdrawn_profit,
        ]);

        return response()->json([
            'data' => $orders->items(),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'last_page' => $orders->lastPage(),
                'per_page' => $orders->perPage(),
                'total' => $orders->total(),
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
            ],
        ]);
    }

    public function expenses(Request $request, AnalyticsDashboardService $analytics)
    {
        $validated = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'connection_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'string', 'in:CREATED,CONFIRMED,REFUNDED,CANCELED'],
            'type' => ['nullable', 'string', 'in:INCOME,OUTCOME'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);
        $payments = $analytics->expenseItemsQuery(
            $workspace,
            $from,
            $to,
            $connectionId,
            $validated['status'] ?? null,
            $validated['type'] ?? null,
        )->paginate((int) ($validated['per_page'] ?? 50));

        $payments->getCollection()->transform(fn ($payment) => [
            'id' => $payment->id,
            'payment_id' => $payment->external_payment_id,
            'external_id' => $payment->external_id,
            'code' => $payment->code,
            'date' => $payment->event_at?->toIso8601String(),
            'event_date' => $payment->event_date?->toDateString(),
            'name' => $payment->name,
            'source' => $payment->source,
            'shop_id' => $payment->shop_id,
            'payment_price' => (int) $payment->payment_price,
            'amount' => (int) $payment->amount,
            'status' => $payment->status,
            'type' => $payment->payment_type,
        ]);

        return response()->json([
            'data' => $payments->items(),
            'meta' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'per_page' => $payments->perPage(),
                'total' => $payments->total(),
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
            ],
        ]);
    }

    public function stock(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $connectionId = $this->connectionId($request);
        $latestSnapshotDate = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->max('snapshot_date');

        $products = AnalyticsProductSnapshot::query()
            ->where('workspace_id', $workspace->id)
            ->when($connectionId, fn (Builder $query) => $query->where('marketplace_connection_id', $connectionId))
            ->whereRaw(
                'analytics_product_snapshots.snapshot_date = (
                    SELECT MAX(latest.snapshot_date)
                    FROM analytics_product_snapshots AS latest
                    WHERE latest.workspace_id = analytics_product_snapshots.workspace_id
                    AND latest.marketplace_connection_id = analytics_product_snapshots.marketplace_connection_id
                    AND latest.product_id = analytics_product_snapshots.product_id
                    AND latest.sku_id = analytics_product_snapshots.sku_id
                )'
            )
            ->orderBy('average_daily_sales')
            ->paginate(50);

        $products->getCollection()->transform(function ($product) {
            $stock = (int) $product->quantity_active + (int) $product->quantity_fbs;
            $dailySales = (float) $product->average_daily_sales;
            $daysCover = $dailySales > 0 ? round($stock / $dailySales, 1) : null;

            return [
                'product_id' => (string) $product->product_id,
                'sku_id' => (string) $product->sku_id,
                'product_title' => $product->product_title,
                'sku_title' => $product->sku_title,
                'quantity_active' => (int) $product->quantity_active,
                'quantity_fbs' => (int) $product->quantity_fbs,
                'stock_total' => $stock,
                'average_daily_sales' => $dailySales,
                'days_cover' => $daysCover,
                'status' => $stock === 0 ? 'out_of_stock' : ($daysCover !== null && $daysCover <= 7 ? 'low_stock' : 'healthy'),
            ];
        });

        return response()->json([
            'data' => $products,
            'snapshot_date' => $latestSnapshotDate,
        ]);
    }

    public function export(Request $request, AnalyticsDashboardService $analytics, CsvFormulaGuard $csvGuard)
    {
        $validated = $request->validate([
            'type' => ['required', 'in:products,orders,stock,expenses'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'connection_id' => ['nullable', 'integer', 'min:1'],
            'payment_type' => ['nullable', 'string', 'in:INCOME,OUTCOME'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        $connectionId = $this->connectionId($request);
        [$from, $to] = $this->period($request);
        $type = $validated['type'];
        $query = match ($type) {
            'orders' => $analytics->orderExportQuery($workspace, $from, $to, $connectionId, $validated['q'] ?? null),
            'expenses' => $analytics->expenseExportQuery($workspace, $from, $to, $connectionId, $validated['payment_type'] ?? null),
            default => $analytics->productExportQuery($workspace, $connectionId, $validated['q'] ?? null),
        };

        $filename = sprintf(
            'sellway-%s-%s.csv',
            $type,
            now($workspace->timezone ?: 'Asia/Tashkent')->format('Y-m-d')
        );

        return response()->streamDownload(function () use ($query, $type, $csvGuard): void {
            $output = fopen('php://output', 'w');
            if ($output === false) {
                return;
            }

            fwrite($output, "\xEF\xBB\xBF");

            if ($type === 'expenses') {
                fputcsv($output, [
                    'Sana', 'To‘lov ID', 'Turi', 'Holat', 'Nomi', 'Manba',
                    'Do‘kon ID', 'Summa (API birligi)', 'Miqdor', 'Tashqi ID', 'Kod',
                ], ';', '"', '\\');

                $query->chunkById(500, function ($items) use ($output, $csvGuard): void {
                    foreach ($items as $item) {
                        fputcsv($output, $csvGuard->sanitizeRow([
                            $item->event_at?->toDateString(),
                            $item->external_payment_id,
                            $item->payment_type,
                            $item->status,
                            $item->name,
                            $item->source,
                            $item->shop_id,
                            $item->payment_price,
                            $item->amount,
                            $item->external_id,
                            $item->code,
                        ]), ';', '"', '\\');
                    }
                });
            } elseif ($type === 'orders') {
                fputcsv($output, [
                    'Sana', 'Buyurtma ID', 'Mahsulot', 'SKU', 'Holat',
                    'Soni', 'Qaytgan', 'Bekor qilingan', 'Sotuvchi narxi UZS',
                    'Komissiya UZS', 'Logistika UZS', 'Xarid narxi UZS',
                    'Sotuvchi foydasi UZS', 'Yechilgan foyda UZS',
                ], ';', '"', '\\');

                $query->chunkById(500, function ($items) use ($output, $csvGuard): void {
                    foreach ($items as $item) {
                        fputcsv($output, $csvGuard->sanitizeRow([
                            $item->event_date?->toDateString(),
                            $item->order_id,
                            $item->product_title,
                            $item->seller_sku_code,
                            $item->status,
                            $item->quantity,
                            $item->returned_quantity,
                            $item->cancelled_quantity,
                            $item->seller_price,
                            $item->commission,
                            $item->logistic_delivery_fee,
                            $item->purchase_price,
                            $item->seller_profit,
                            $item->withdrawn_profit,
                        ]), ';', '"', '\\');
                    }
                });
            } else {
                if ($type === 'stock') {
                    fputcsv($output, [
                        'Mahsulot ID', 'SKU ID', 'Mahsulot', 'SKU', 'Kategoriya',
                        'Faol qoldiq', 'FBS qoldiq', 'Jami qoldiq',
                        'Kunlik o‘rtacha savdo', 'Qoldiq yetadigan kun',
                        'Narx UZS', 'Holat',
                    ], ';', '"', '\\');
                } else {
                    fputcsv($output, [
                        'Mahsulot ID', 'SKU ID', 'Mahsulot', 'SKU', 'Kategoriya',
                        'Reyting', 'Marketplace rank', 'Narx UZS', 'Xarid narxi UZS',
                        'Faol qoldiq', 'FBS qoldiq', 'Sotilgan', 'Qaytgan',
                        'Nuqsonli', 'Aylanma UZS', 'Kunlik o‘rtacha savdo', 'Sana',
                    ], ';', '"', '\\');
                }

                $query->chunkById(500, function ($items) use ($output, $type, $csvGuard): void {
                    foreach ($items as $item) {
                        $stock = (int) $item->quantity_active + (int) $item->quantity_fbs;
                        $dailySales = (float) $item->average_daily_sales;
                        $daysCover = $dailySales > 0 ? round($stock / $dailySales, 1) : null;

                        if ($type === 'stock') {
                            $status = $stock === 0
                                ? 'out_of_stock'
                                : ($daysCover !== null && $daysCover <= 7 ? 'low_stock' : 'healthy');

                            $row = [
                                $item->product_id,
                                $item->sku_id,
                                $item->product_title,
                                $item->sku_title,
                                $item->category,
                                $item->quantity_active,
                                $item->quantity_fbs,
                                $stock,
                                $dailySales,
                                $daysCover,
                                $item->price,
                                $status,
                            ];
                        } else {
                            $row = [
                                $item->product_id,
                                $item->sku_id,
                                $item->product_title,
                                $item->sku_title,
                                $item->category,
                                $item->rating,
                                $item->marketplace_rank,
                                $item->price,
                                $item->purchase_price,
                                $item->quantity_active,
                                $item->quantity_fbs,
                                $item->quantity_sold,
                                $item->quantity_returned,
                                $item->quantity_defected,
                                $item->turnover,
                                $dailySales,
                                $item->snapshot_date?->toDateString(),
                            ];
                        }

                        fputcsv($output, $csvGuard->sanitizeRow($row), ';', '"', '\\');
                    }
                });
            }

            fclose($output);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function ask(
        Request $request,
        AnalyticsDashboardService $analytics,
        GeminiAnalyticsService $gemini,
    ) {
        $validated = $request->validate([
            'question' => ['required', 'string', 'min:3', 'max:2000'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'connection_id' => ['nullable', 'integer', 'min:1'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        $requiredTermsVersion = config('sellway.ai.terms_version');
        $hasCurrentConsent = WorkspaceAiConsent::query()
            ->where('workspace_id', $workspace->id)
            ->where('terms_version', $requiredTermsVersion)
            ->where('non_confidential_data_confirmed', true)
            ->where('adult_user_confirmed', true)
            ->exists();

        if (! $hasCurrentConsent) {
            return response()->json([
                'message' => 'AI tahlilga ulanishdan oldin workspace egasi Google Gemini bepul API ma’lumot siyosatiga rozilik berishi kerak.',
                'code' => 'ai_data_consent_required',
                'consent_endpoint' => '/api/analytics/ai-consent',
                'terms_version' => $requiredTermsVersion,
            ], 403);
        }

        [$from, $to] = $this->period($request);
        $connectionId = $this->connectionId($request);
        $entitlements = $request->attributes->get('planEntitlements', []);
        $monthlyLimit = (int) ($entitlements['ai_requests_monthly'] ?? 0);
        $periodKey = now($workspace->timezone ?: 'Asia/Tashkent')->format('Y-m');

        $subscriptionId = (int) WorkspaceSubscription::query()
            ->where('workspace_id', $workspace->id)
            ->value('id');

        $reservation = DB::transaction(function () use ($subscriptionId, $workspace, $periodKey, $monthlyLimit, $request) {
            WorkspaceSubscription::query()
                ->whereKey($subscriptionId)
                ->lockForUpdate()
                ->firstOrFail();

            $used = AnalyticsAiUsage::query()
                ->where('workspace_id', $workspace->id)
                ->where('period_key', $periodKey)
                ->count();

            if ($monthlyLimit < 1 || $used >= $monthlyLimit) {
                return null;
            }

            return AnalyticsAiUsage::create([
                'workspace_id' => $workspace->id,
                'user_id' => $request->user()->id,
                'model' => 'pending',
                'period_key' => $periodKey,
            ]);
        });

        if (! $reservation) {
            $used = AnalyticsAiUsage::query()
                ->where('workspace_id', $workspace->id)
                ->where('period_key', $periodKey)
                ->count();

            return response()->json([
                'message' => 'Bu oy uchun AI tahlil limiti tugagan.',
                'code' => 'ai_monthly_limit_reached',
                'monthly_limit' => $monthlyLimit,
                'used' => $used,
            ], 429);
        }

        try {
            $context = $analytics->overview($workspace, $from, $to, $connectionId);
            $advanced = (bool) data_get($entitlements, 'features.advanced_ai', false);
            $result = $gemini->answer($validated['question'], $context, $advanced);
        } catch (Throwable $exception) {
            $reservation->delete();

            if ($exception instanceof RuntimeException) {
                return response()->json([
                    'message' => 'Gemini AI xizmati hozir javob bermadi. Keyinroq qayta urinib ko‘ring.',
                    'code' => 'gemini_unavailable',
                ], 503);
            }

            throw $exception;
        }

        $reservation->forceFill([
            'model' => $result['model'],
            'prompt_tokens' => $result['prompt_tokens'],
            'output_tokens' => $result['output_tokens'],
        ])->save();

        $used = AnalyticsAiUsage::query()
            ->where('workspace_id', $workspace->id)
            ->where('period_key', $periodKey)
            ->count();

        return response()->json([
            'data' => [
                'answer' => $result['answer'],
                'model' => $result['model'],
                'usage' => [
                    'prompt_tokens' => $result['prompt_tokens'],
                    'output_tokens' => $result['output_tokens'],
                    'monthly_limit' => $monthlyLimit,
                    'used' => $used,
                    'remaining' => max(0, $monthlyLimit - $used),
                ],
                'period' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            ],
        ]);
    }

    private function period(Request $request): array
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $timezone = $workspace->timezone ?: 'Asia/Tashkent';
        $entitlements = $request->attributes->get('planEntitlements', []);
        $maxDays = max(1, (int) ($entitlements['history_days'] ?? 30));

        $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $to = Carbon::parse($request->input('to', now($timezone)->toDateString()), $timezone)->startOfDay();
        $from = Carbon::parse(
            $request->input('from', $to->copy()->subDays($maxDays - 1)->toDateString()),
            $timezone
        )->startOfDay();

        if ($from->greaterThan($to) || $to->greaterThan(now($timezone)->startOfDay())) {
            abort(422, 'Analytics period must be within the past.');
        }

        if ($from->lessThan($to->copy()->subDays($maxDays - 1)->startOfDay())) {
            abort(422, 'Selected period is longer than the current plan allows.');
        }

        return [$from, $to];
    }

    private function connectionId(Request $request): ?int
    {
        $id = $request->integer('connection_id') ?: null;
        if ($id) {
            $request->attributes->get('currentWorkspace')
                ->connections()
                ->whereKey($id)
                ->firstOrFail();
        }

        return $id;
    }
}
