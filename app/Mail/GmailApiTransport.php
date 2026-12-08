<?php

namespace App\Mail;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;

class GmailApiTransport extends AbstractTransport
{
    public function __construct(private readonly array $config)
    {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        foreach (['client_id', 'client_secret', 'refresh_token'] as $key) {
            if (! filled($this->config[$key] ?? null)) {
                throw new TransportException('Gmail API OAuth configuration is incomplete.');
            }
        }

        $tokenResponse = Http::asForm()
            ->acceptJson()
            ->timeout(15)
            ->post('https://oauth2.googleapis.com/token', [
                'client_id' => $this->config['client_id'],
                'client_secret' => $this->config['client_secret'],
                'refresh_token' => $this->config['refresh_token'],
                'grant_type' => 'refresh_token',
            ]);

        if (! $tokenResponse->successful() || ! filled($tokenResponse->json('access_token'))) {
            throw new TransportException('Gmail API could not refresh its OAuth access token (HTTP '.$tokenResponse->status().').');
        }

        $rawMessage = rtrim(strtr(base64_encode($message->toString()), '+/', '-_'), '=');
        $sendResponse = Http::withToken($tokenResponse->json('access_token'))
            ->acceptJson()
            ->asJson()
            ->timeout(20)
            ->post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', [
                'raw' => $rawMessage,
            ]);

        if (! $sendResponse->successful()) {
            throw new TransportException('Gmail API rejected the outgoing email (HTTP '.$sendResponse->status().').');
        }

        $this->getLogger()->info('Email delivered through Gmail API.', [
            'gmail_message_id' => $sendResponse->json('id'),
        ]);
    }

    public function __toString(): string
    {
        return 'gmail-api';
    }
}
