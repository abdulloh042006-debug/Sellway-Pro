<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class IndependentLoginTest extends TestCase
{
    use RefreshDatabase;

    private function linkToken(string $purpose): string
    {
        $body = Mail::mailer()->getSymfonyTransport()->messages()->last()->getOriginalMessage()->getTextBody();
        $this->assertSame(1, preg_match('/#'.$purpose.'=([a-zA-Z0-9]{64})/', $body, $matches));

        return $matches[1];
    }

    public function test_email_ownership_password_login_and_recovery(): void
    {
        $email = ['email' => 'Owner@Example.test'];
        $this->postJson('/api/auth/register', $email)->assertAccepted()->assertJsonMissingPath('token');
        $this->assertDatabaseCount('users', 0);
        $token = $this->linkToken('verify');
        $password = 'First-example-123';
        $name = 'Owner';
        $body = compact('name', 'password', 'token') + ['password_confirmation' => $password];
        $this->postJson('/api/auth/verify-email', $body)->assertCreated();
        $this->postJson('/api/auth/verify-email', $body)->assertUnprocessable();
        $this->assertDatabaseCount('workspace_memberships', 1);
        $this->postJson('/api/auth/login', $email + ['password' => 'wrong'])->assertUnprocessable();
        $this->postJson('/api/auth/login', $email + compact('password'))->assertOk()
            ->assertJsonCount(1, 'workspaces')->assertJsonMissingPath('user.password');
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->postJson('/api/auth/forgot-password', $email)->assertAccepted();
        $new = 'New-example-4567';
        $reset = ['token' => $this->linkToken('reset'), 'password' => $new, 'password_confirmation' => $new];
        $this->postJson('/api/auth/reset-password', $reset)->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->postJson('/api/auth/reset-password', $reset)->assertUnprocessable();
        $this->postJson('/api/auth/login', $email + compact('password'))->assertUnprocessable();
        $this->postJson('/api/auth/login', $email + ['password' => $new])->assertOk();
    }

    public function test_log_mailer_never_receives_secrets(): void
    {
        config(['mail.default' => 'log']);
        $this->postJson('/api/auth/register', ['email' => 'buyer@example.test'])->assertStatus(503);
    }

    public function test_expired_signup_and_unverified_login_are_refused(): void
    {
        $this->postJson('/api/auth/register', ['email' => 'owner@example.test'])->assertAccepted();
        $token = $this->linkToken('verify');
        $this->travel(21)->minutes();
        $this->postJson('/api/auth/verify-email', [
            'name' => 'Owner', 'token' => $token, 'password' => '123456789012', 'password_confirmation' => '123456789012',
        ])->assertUnprocessable();
        $user = User::factory()->unverified()->create();
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password'])->assertUnprocessable();
    }

    public function test_pending_login_cannot_bind_provider(): void
    {
        $user = User::factory()->create();
        $this->withToken($user->createToken('pending', ['telegram:pending'])->plainTextToken)
            ->postJson('/api/auth/telegram/identity')->assertForbidden();
        $this->postJson('/api/auth/google/link')->assertForbidden();
        config(['services.telegram.require_verification' => true]);
        $this->deleteJson('/api/auth/telegram/link')->assertForbidden();
    }
}
