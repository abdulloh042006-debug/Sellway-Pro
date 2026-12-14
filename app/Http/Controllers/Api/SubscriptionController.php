<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SubscriptionPaymentRequest;
use App\Models\Workspace;
use App\Models\WorkspaceSubscription;
use App\Services\AuditLogger;
use App\Services\SubscriptionPricing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    public function plans()
    {
        return response()->json([
            'currency' => 'UZS',
            'plans' => config('sellway.plans'),
            'addons' => config('sellway.addons'),
            'billing' => [
                'annual_billing_months_charged' => (int) config('sellway.marketing.annual_billing_months_charged', 10),
                'maximum_months' => 1200,
                'lifetime_price_required' => true,
            ],
            'note' => 'Narxlar va umrbod tarif qiymati SavdoPilot konfiguratsiyasidan boshqariladi.',
        ]);
    }

    public function show(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $subscription = WorkspaceSubscription::query()->firstOrCreate(
            ['workspace_id' => $workspace->id],
            ['plan_code' => 'start', 'status' => 'active', 'analytics_addon' => false],
        );

        $plan = config('sellway.plans.'.$subscription->plan_code)
            ?? config('sellway.plans.start');
        $addon = $subscription->analytics_addon ? config('sellway.addons.analytics') : null;
        $historyDays = max(
            1,
            (int) ($plan['history_days'] ?? 1),
            (int) ($addon['history_days'] ?? 0),
        );

        return response()->json([
            'data' => [
                'plan_code' => $subscription->plan_code,
                'plan_name' => $plan['name'],
                'analytics_addon' => $subscription->analytics_addon,
                'status' => $subscription->status,
                'active' => $subscription->isActive(),
                'price_uzs' => (int) $plan['price_uzs'] + (int) ($addon['price_uzs'] ?? 0),
                'history_days' => $historyDays,
                'trial_ends_at' => $subscription->trial_ends_at,
                'valid_until' => $subscription->valid_until,
                'features' => array_replace($plan['features'] ?? [], $addon['features'] ?? []),
                'limits' => $plan['limits'] ?? [],
            ],
        ]);
    }

    public function paymentMethod()
    {
        $method = config('payment.manual');
        $configured = (bool) ($method['enabled'] ?? false)
            && filled($method['card_number'] ?? null)
            && filled($method['cardholder'] ?? null);

        return response()->json([
            'data' => [
                'configured' => $configured,
                'method' => $configured ? 'manual_card_transfer' : null,
                'currency' => 'UZS',
                'card_number' => $configured ? $method['card_number'] : null,
                'cardholder' => $configured ? $method['cardholder'] : null,
                'bank' => $configured ? ($method['bank'] ?? null) : null,
                'instructions' => $configured ? ($method['instructions'] ?? null) : null,
            ],
        ]);
    }

    public function paymentRequests(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        abort_unless($request->attributes->get('workspaceMembership')?->canManage(), 403);

        $items = SubscriptionPaymentRequest::query()
            ->where('workspace_id', $workspace->id)
            ->latest()
            ->limit(20)
            ->get([
                'id',
                'plan_code',
                'duration_months',
                'amount_uzs',
                'sender_name',
                'transfer_reference',
                'status',
                'review_note',
                'reviewed_at',
                'created_at',
            ]);

        return response()->json(['data' => $items]);
    }

    public function createPaymentRequest(Request $request, AuditLogger $audit, SubscriptionPricing $pricing)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        abort_unless($request->attributes->get('workspaceMembership')?->canManage(), 403);

        $method = config('payment.manual');
        $configured = (bool) ($method['enabled'] ?? false)
            && filled($method['card_number'] ?? null)
            && filled($method['cardholder'] ?? null);

        if (! $configured) {
            return response()->json([
                'message' => 'Karta orqali to‘lov hozircha sozlanmagan.',
                'code' => 'manual_payment_unavailable',
            ], 503);
        }

        $plans = config('sellway.plans', []);
        $validated = $request->validate([
            'plan_code' => ['required', 'string', Rule::in(array_keys($plans))],
            'duration_months' => ['present', 'nullable', 'integer', 'min:1', 'max:1200'],
            'sender_name' => ['required', 'string', 'min:3', 'max:120'],
            'transfer_reference' => ['required', 'string', 'min:3', 'max:120'],
        ]);

        $durationMonths = $validated['duration_months'];
        $amount = $pricing->amountFor($validated['plan_code'], $durationMonths);

        if ($amount === null) {
            return response()->json([
                'message' => 'Umrbod tarif narxi hali admin tomonidan sozlanmagan.',
                'code' => 'lifetime_price_not_configured',
            ], 422);
        }

        $payment = DB::transaction(function () use ($workspace, $request, $validated, $durationMonths, $amount) {
            // Lock the workspace row to avoid two simultaneous pending requests for one workspace.
            Workspace::query()->whereKey($workspace->id)->lockForUpdate()->firstOrFail();

            $pending = SubscriptionPaymentRequest::query()
                ->where('workspace_id', $workspace->id)
                ->where('status', 'pending')
                ->lockForUpdate()
                ->exists();

            abort_if($pending, 409, 'Workspace uchun to‘lov so‘rovi allaqachon tekshiruvda.');

            return SubscriptionPaymentRequest::query()->create([
                'workspace_id' => $workspace->id,
                'requested_by' => $request->user()->id,
                'plan_code' => $validated['plan_code'],
                'duration_months' => $durationMonths,
                'amount_uzs' => $amount,
                'sender_name' => trim($validated['sender_name']),
                'transfer_reference' => trim($validated['transfer_reference']),
                'status' => 'pending',
            ]);
        });

        $audit->record($workspace, $request->user(), 'subscription.manual_payment.submitted', $payment, [
            'plan_code' => $payment->plan_code,
            'duration_months' => $payment->duration_months,
            'amount_uzs' => $payment->amount_uzs,
            'status' => $payment->status,
        ]);

        return response()->json([
            'data' => [
                'id' => $payment->id,
                'plan_code' => $payment->plan_code,
                'duration_months' => $payment->duration_months,
                'amount_uzs' => $payment->amount_uzs,
                'status' => $payment->status,
                'created_at' => $payment->created_at,
            ],
            'message' => 'To‘lov so‘rovi qabul qilindi. Pul tushgani tekshirilgach obuna faollashtiriladi.',
        ], 201);
    }
}
