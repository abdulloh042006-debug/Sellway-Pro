<?php

use App\Models\SubscriptionPaymentRequest;
use App\Models\WorkspaceSubscription;
use App\Services\AuditLogger;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Str;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('sellway:approve-payment {paymentRequestId} {--months=1}', function (string $paymentRequestId) {
    $months = (int) $this->option('months');
    if ($months < 1 || $months > 12) {
        $this->error('Months must be between 1 and 12.');

        return 1;
    }

    $result = DB::transaction(function () use ($paymentRequestId, $months) {
        $payment = SubscriptionPaymentRequest::query()
            ->with('workspace')
            ->whereKey($paymentRequestId)
            ->lockForUpdate()
            ->first();

        if (! $payment || $payment->status !== 'pending' || ! $payment->workspace) {
            return null;
        }

        $plan = config('sellway.plans.'.$payment->plan_code);
        if (! $plan || (int) $plan['price_uzs'] !== (int) $payment->amount_uzs) {
            return null;
        }

        $subscription = WorkspaceSubscription::query()->firstOrNew([
            'workspace_id' => $payment->workspace_id,
        ]);

        $renewalBase = $subscription->valid_until && $subscription->valid_until->isFuture()
            ? $subscription->valid_until->copy()
            : now();

        $subscription->fill([
            'plan_code' => $payment->plan_code,
            'analytics_addon' => false,
            'status' => 'active',
            'trial_ends_at' => null,
            'valid_until' => $renewalBase->addMonths($months),
            'billing_reference' => 'manual-transfer:'.$payment->id,
        ])->save();

        $payment->forceFill([
            'status' => 'approved',
            'reviewed_at' => now(),
            'review_note' => 'Transfer manually checked and approved via Artisan.',
        ])->save();

        return [$payment, $subscription];
    });

    if (! $result) {
        $this->error('Pending payment request not found or its plan amount no longer matches configuration.');

        return 1;
    }

    [$payment, $subscription] = $result;
    app(AuditLogger::class)->record($payment->workspace, null, 'subscription.manual_payment.approved', $payment, [
        'plan_code' => $payment->plan_code,
        'amount_uzs' => $payment->amount_uzs,
        'valid_until' => $subscription->valid_until?->toIso8601String(),
    ]);

    $this->info('Payment #'.$payment->id.' approved; workspace plan '.$subscription->plan_code.' is active until '.$subscription->valid_until?->toDateString().'.');

    return 0;
})->purpose('Approve a manually verified subscription card transfer and activate its plan');

Artisan::command('sellway:reject-payment {paymentRequestId} {--reason=}', function (string $paymentRequestId) {
    $reason = Str::limit(trim((string) $this->option('reason')), 500, '');

    $payment = DB::transaction(function () use ($paymentRequestId, $reason) {
        $payment = SubscriptionPaymentRequest::query()
            ->with('workspace')
            ->whereKey($paymentRequestId)
            ->lockForUpdate()
            ->first();

        if (! $payment || $payment->status !== 'pending' || ! $payment->workspace) {
            return null;
        }

        $payment->forceFill([
            'status' => 'rejected',
            'reviewed_at' => now(),
            'review_note' => $reason !== '' ? $reason : 'Payment could not be verified.',
        ])->save();

        return $payment;
    });

    if (! $payment) {
        $this->error('Pending payment request not found.');

        return 1;
    }

    app(AuditLogger::class)->record($payment->workspace, null, 'subscription.manual_payment.rejected', $payment, [
        'plan_code' => $payment->plan_code,
        'amount_uzs' => $payment->amount_uzs,
    ]);

    $this->info('Payment #'.$payment->id.' rejected. Subscription was not changed.');

    return 0;
})->purpose('Reject a manually reviewed subscription payment request');

Schedule::command('sellway:sync-scheduled')
    ->everyFifteenMinutes()
    ->withoutOverlapping()
    ->onOneServer();

Schedule::command('sanctum:prune-expired --hours=24')
    ->daily();

Schedule::command('auth:clear-resets')
    ->everyFifteenMinutes();

Schedule::command('telegram:prune-links')
    ->dailyAt('03:20');
