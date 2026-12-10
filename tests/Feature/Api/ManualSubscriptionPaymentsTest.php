<?php

namespace Tests\Feature\Api;

use App\Models\SubscriptionPaymentRequest;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceSubscription;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;
use Tests\TestCase;

class ManualSubscriptionPaymentsTest extends TestCase
{
    use RefreshDatabase;

    private function workspaceFor(User $user, string $role = 'owner'): Workspace
    {
        $workspace = Workspace::create([
            'name' => 'Billing '.$user->id,
            'slug' => 'billing-'.$user->id.'-'.Str::lower(Str::random(5)),
            'owner_id' => $user->id,
            'timezone' => 'Asia/Tashkent',
        ]);
        $workspace->memberships()->create(['user_id' => $user->id, 'role' => $role]);

        return $workspace;
    }

    private function headers(Workspace $workspace): array
    {
        return ['X-Workspace-ID' => (string) $workspace->id];
    }

    private function enableCardPayment(): void
    {
        config([
            'payment.manual.enabled' => true,
            'payment.manual.card_number' => '8600 1234 5678 9012',
            'payment.manual.cardholder' => 'SELLWAY TEST',
            'payment.manual.bank' => 'Test Bank',
            'payment.manual.instructions' => 'Test instructions',
        ]);
    }

    public function test_card_details_are_hidden_until_manual_payments_are_configured(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        config([
            'payment.manual.enabled' => false,
            'payment.manual.card_number' => '8600 1234 5678 9012',
            'payment.manual.cardholder' => 'SELLWAY TEST',
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->getJson('/api/subscription/payment-method')
            ->assertOk()
            ->assertJsonPath('data.configured', false)
            ->assertJsonMissing(['card_number' => '8600 1234 5678 9012'])
            ->assertJsonMissing(['cardholder' => 'SELLWAY TEST']);
    }

    public function test_workspace_owner_can_submit_a_pending_card_transfer_without_activating_plan(): void
    {
        $this->enableCardPayment();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->getJson('/api/subscription/payment-method')
            ->assertOk()
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.cardholder', 'SELLWAY TEST');

        $response = $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-12345',
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.plan_code', 'growth')
            ->assertJsonPath('data.duration_months', 1)
            ->assertJsonPath('data.amount_uzs', 250000)
            ->assertJsonPath('data.status', 'pending');

        $paymentId = $response->json('data.id');
        $this->assertDatabaseHas('subscription_payment_requests', [
            'id' => $paymentId,
            'workspace_id' => $workspace->id,
            'requested_by' => $user->id,
            'plan_code' => 'growth',
            'duration_months' => 1,
            'amount_uzs' => 250000,
            'transfer_reference' => 'BANK-TRANSFER-12345',
            'status' => 'pending',
        ]);
        $this->assertDatabaseMissing('workspace_subscriptions', [
            'workspace_id' => $workspace->id,
            'plan_code' => 'growth',
        ]);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->getJson('/api/subscription/payment-requests')
            ->assertOk()
            ->assertJsonPath('data.0.id', $paymentId)
            ->assertJsonPath('data.0.status', 'pending');
    }

    public function test_manual_payment_rejects_duplicate_pending_requests_and_unconfigured_submission(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-12345',
            ])
            ->assertStatus(503)
            ->assertJsonPath('code', 'manual_payment_unavailable');

        $this->enableCardPayment();

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-12345',
            ])
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'business',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-67890',
            ])
            ->assertConflict();

        $this->assertDatabaseCount('subscription_payment_requests', 1);
    }

    public function test_only_workspace_owner_or_admin_can_view_or_submit_card_payment_requests(): void
    {
        $this->enableCardPayment();
        $owner = User::factory()->create(['email_verified_at' => now()]);
        $analyst = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($owner);
        $workspace->memberships()->create(['user_id' => $analyst->id, 'role' => 'analyst']);

        $this->actingAs($analyst, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->getJson('/api/subscription/payment-method')
            ->assertForbidden();

        $this->actingAs($analyst, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-12345',
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('subscription_payment_requests', 0);
    }

    public function test_payment_request_is_workspace_scoped(): void
    {
        $this->enableCardPayment();
        $owner = User::factory()->create(['email_verified_at' => now()]);
        $other = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($owner);
        $otherWorkspace = $this->workspaceFor($other);

        $this->actingAs($owner, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 1,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-12345',
            ])
            ->assertCreated();

        $this->actingAs($other, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->getJson('/api/subscription/payment-requests')
            ->assertNotFound();

        $this->assertSame(1, SubscriptionPaymentRequest::query()->where('workspace_id', $workspace->id)->count());
        $this->assertSame(0, SubscriptionPaymentRequest::query()->where('workspace_id', $otherWorkspace->id)->count());
    }

    public function test_manual_rejection_does_not_activate_a_subscription(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $payment = SubscriptionPaymentRequest::query()->create([
            'workspace_id' => $workspace->id,
            'requested_by' => $user->id,
            'plan_code' => 'growth',
            'amount_uzs' => 250000,
            'sender_name' => 'Unverified Sender',
            'transfer_reference' => 'BANK-TRANSFER-UNVERIFIED',
            'status' => 'pending',
        ]);

        $this->assertSame(0, Artisan::call('sellway:reject-payment', [
            'paymentRequestId' => (string) $payment->id,
            '--reason' => 'Transfer not present in bank statement.',
        ]));

        $this->assertDatabaseHas('subscription_payment_requests', [
            'id' => $payment->id,
            'status' => 'rejected',
            'review_note' => 'Transfer not present in bank statement.',
        ]);
        $this->assertDatabaseMissing('workspace_subscriptions', [
            'workspace_id' => $workspace->id,
            'plan_code' => 'growth',
        ]);

        $this->assertSame(1, Artisan::call('sellway:reject-payment', [
            'paymentRequestId' => (string) $payment->id,
            '--reason' => 'Duplicate rejection attempt.',
        ]));
    }

    public function test_manual_approval_command_activates_only_a_verified_pending_request(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $payment = SubscriptionPaymentRequest::query()->create([
            'workspace_id' => $workspace->id,
            'requested_by' => $user->id,
            'plan_code' => 'growth',
            'duration_months' => 1,
            'amount_uzs' => 250000,
            'sender_name' => 'Verified Sender',
            'transfer_reference' => 'BANK-TRANSFER-VERIFIED',
            'status' => 'pending',
        ]);

        $this->assertSame(0, Artisan::call('sellway:approve-payment', [
            'paymentRequestId' => (string) $payment->id,
        ]));

        $this->assertDatabaseHas('subscription_payment_requests', [
            'id' => $payment->id,
            'status' => 'approved',
        ]);
        $this->assertDatabaseHas('workspace_subscriptions', [
            'workspace_id' => $workspace->id,
            'plan_code' => 'growth',
            'status' => 'active',
        ]);

        $subscription = WorkspaceSubscription::query()->where('workspace_id', $workspace->id)->firstOrFail();
        $this->assertTrue($subscription->valid_until->isFuture());

        // Re-approval is idempotently rejected and does not extend the term twice.
        $previousValidUntil = $subscription->valid_until->toDateTimeString();
        $this->assertSame(1, Artisan::call('sellway:approve-payment', [
            'paymentRequestId' => (string) $payment->id,
        ]));
        $this->assertSame($previousValidUntil, $subscription->fresh()->valid_until->toDateTimeString());
    }

    public function test_selected_subscription_duration_is_stored_and_annual_discount_is_calculated_by_server(): void
    {
        $this->enableCardPayment();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        $response = $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => 12,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-ANNUAL',
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.duration_months', 12)
            ->assertJsonPath('data.amount_uzs', 2500000);

        $this->assertDatabaseHas('subscription_payment_requests', [
            'workspace_id' => $workspace->id,
            'plan_code' => 'growth',
            'duration_months' => 12,
            'amount_uzs' => 2500000,
            'status' => 'pending',
        ]);
    }

    public function test_lifetime_price_is_required_and_lifetime_payment_activates_without_expiry(): void
    {
        $this->enableCardPayment();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $this->workspaceFor($user);

        config(['sellway.plans.growth.lifetime_price_uzs' => 0]);

        $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => null,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-LIFETIME-REJECTED',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'lifetime_price_not_configured');

        $this->assertDatabaseCount('subscription_payment_requests', 0);

        config(['sellway.plans.growth.lifetime_price_uzs' => 7500000]);

        $response = $this->actingAs($user, 'sanctum')
            ->withHeaders($this->headers($workspace))
            ->postJson('/api/subscription/payment-requests', [
                'plan_code' => 'growth',
                'duration_months' => null,
                'sender_name' => 'Test Sender',
                'transfer_reference' => 'BANK-TRANSFER-LIFETIME-VERIFIED',
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.duration_months', null)
            ->assertJsonPath('data.amount_uzs', 7500000);

        $paymentId = $response->json('data.id');
        $this->assertSame(0, Artisan::call('sellway:approve-payment', [
            'paymentRequestId' => (string) $paymentId,
        ]));

        $this->assertDatabaseHas('subscription_payment_requests', [
            'id' => $paymentId,
            'status' => 'approved',
            'duration_months' => null,
            'amount_uzs' => 7500000,
        ]);

        $this->assertDatabaseHas('workspace_subscriptions', [
            'workspace_id' => $workspace->id,
            'plan_code' => 'growth',
            'status' => 'active',
            'valid_until' => null,
        ]);

        $subscription = WorkspaceSubscription::query()
            ->where('workspace_id', $workspace->id)
            ->firstOrFail();
        $this->assertTrue($subscription->isActive());
        $this->assertNull($subscription->valid_until);
    }
}
