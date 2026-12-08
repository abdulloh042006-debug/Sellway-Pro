<?php

namespace Tests\Feature;

use App\Mail\GmailApiTransport;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

class GmailApiTransportTest extends TestCase
{
    public function test_gmail_api_transport_refreshes_oauth_and_sends_rfc_message_over_https(): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'short-lived-test-access-token',
                'expires_in' => 3600,
                'token_type' => 'Bearer',
            ], 200),
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send' => Http::response([
                'id' => 'gmail-message-test-id',
                'threadId' => 'gmail-thread-test-id',
            ], 200),
        ]);

        $transport = new GmailApiTransport([
            'client_id' => 'test-client-id',
            'client_secret' => 'test-client-secret',
            'refresh_token' => 'test-refresh-token',
        ]);

        $email = (new Email)
            ->from(new Address('seller@gmail.com', 'Sellway Pro'))
            ->to(new Address('customer@example.test'))
            ->subject('Sellway email verification')
            ->text('Verify your Sellway account.');

        $transport->send($email, new Envelope(
            new Address('seller@gmail.com', 'Sellway Pro'),
            [new Address('customer@example.test')],
        ));

        Http::assertSent(function (ClientRequest $request): bool {
            return $request->url() === 'https://oauth2.googleapis.com/token'
                && $request['client_id'] === 'test-client-id'
                && $request['refresh_token'] === 'test-refresh-token'
                && $request['grant_type'] === 'refresh_token';
        });

        Http::assertSent(function (ClientRequest $request): bool {
            if ($request->url() !== 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send') {
                return false;
            }

            $raw = (string) ($request['raw'] ?? '');
            $decoded = base64_decode(strtr($raw, '-_', '+/'));

            return ($request->header('Authorization')[0] ?? '') === 'Bearer short-lived-test-access-token'
                && str_contains($decoded, 'Sellway email verification')
                && str_contains($decoded, 'Verify your Sellway account.')
                && str_contains($decoded, 'customer@example.test');
        });

        $this->assertSame(2, Http::recorded()->count());
    }

    public function test_gmail_api_transport_refuses_to_send_without_oauth_configuration(): void
    {
        Http::preventStrayRequests();

        $transport = new GmailApiTransport([
            'client_id' => null,
            'client_secret' => null,
            'refresh_token' => null,
        ]);

        $email = (new Email)
            ->from('seller@gmail.com')
            ->to('customer@example.test')
            ->subject('Test')
            ->text('Test message.');

        $this->expectException(TransportException::class);
        $this->expectExceptionMessage('Gmail API OAuth configuration is incomplete.');

        $transport->send($email);
    }
}
