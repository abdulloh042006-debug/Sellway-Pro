<?php

namespace App\Providers;

use App\Mail\GmailApiTransport;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Mail::extend('gmail_api', function ($app) {
            return new GmailApiTransport($app['config']['mail.mailers.gmail_api']);
        });

        ResetPassword::createUrlUsing(function (object $notifiable, string $token): string {
            $frontend = rtrim((string) config('app.frontend_url'), '/');
            $email = urlencode($notifiable->getEmailForPasswordReset());

            return $frontend.'/reset-password?token='.urlencode($token).'&email='.$email;
        });
    }
}
