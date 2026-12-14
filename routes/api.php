<?php

use App\Http\Controllers\Api\AnalyticsAiConsentController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EmailAuthController;
use App\Http\Controllers\Api\GoogleAuthController;
use App\Http\Controllers\Api\GoogleAuthNonceController;
use App\Http\Controllers\Api\MarketplaceConnectionController;
use App\Http\Controllers\Api\SubscriptionController;
use App\Http\Controllers\Api\TelegramAuthController;
use App\Http\Controllers\Api\TelegramLinkController;
use App\Http\Controllers\Api\TelegramWebhookController;
use App\Http\Controllers\Api\WorkspaceController;
use Illuminate\Support\Facades\Route;

Route::post('/telegram/webhook', TelegramWebhookController::class)
    ->middleware('throttle:120,1');

Route::prefix('auth')->group(function () {
    Route::post('/register', [EmailAuthController::class, 'register'])->middleware('throttle:5,1,register');
    Route::post('/verify-email', [EmailAuthController::class, 'verify'])->middleware('throttle:8,1,verify');
    Route::post('/login', [EmailAuthController::class, 'login'])->middleware('throttle:8,1,login');
    Route::post('/forgot-password', [EmailAuthController::class, 'forgot'])->middleware('throttle:5,1,forgot');
    Route::post('/reset-password', [EmailAuthController::class, 'reset'])->middleware('throttle:8,1,reset');
    Route::get('/telegram/nonce', [TelegramAuthController::class, 'nonce'])->middleware('throttle:15,1,tgnonce');
    Route::post('/telegram/login', [TelegramAuthController::class, 'login'])->middleware('throttle:8,1,tglogin');
    Route::middleware(['auth:sanctum', 'verified', 'telegram.verified', 'throttle:6,1,link'])->group(function () {
        Route::post('/telegram/identity', [TelegramAuthController::class, 'link']);
        Route::delete('/telegram/identity', [TelegramAuthController::class, 'unlink']);
        Route::post('/google/link', [GoogleAuthController::class, 'link']);
    });
    Route::get('/google/nonce', GoogleAuthNonceController::class)->middleware('throttle:12,1');
    Route::post('/google', GoogleAuthController::class)->middleware('throttle:8,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);

        Route::get('/telegram/status', [TelegramLinkController::class, 'status']);
        Route::post('/telegram/link', [TelegramLinkController::class, 'store'])->middleware('throttle:3,1');
        Route::delete('/telegram/link', [TelegramLinkController::class, 'destroy']);
        Route::post('/telegram/send-code', [TelegramLinkController::class, 'sendCode'])->middleware('throttle:3,1');
        Route::post('/telegram/verify-code', [TelegramLinkController::class, 'verifyCode'])->middleware('throttle:8,1');
    });
});

Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
    Route::get('/plans', [SubscriptionController::class, 'plans']);

    Route::middleware(['verified', 'telegram.verified'])->group(function () {
        Route::get('/workspaces', [WorkspaceController::class, 'index']);
        Route::post('/workspaces', [WorkspaceController::class, 'store'])->middleware('throttle:10,1');
    });

    Route::middleware(['verified', 'telegram.verified', 'workspace.resolve'])->group(function () {
        Route::get('/workspace/members', [WorkspaceController::class, 'members']);
        Route::get('/subscription', [SubscriptionController::class, 'show']);
        Route::middleware('workspace.role:owner,admin')->group(function () {
            Route::get('/subscription/payment-method', [SubscriptionController::class, 'paymentMethod']);
            Route::get('/subscription/payment-requests', [SubscriptionController::class, 'paymentRequests']);
            Route::post('/subscription/payment-requests', [SubscriptionController::class, 'createPaymentRequest'])
                ->middleware('throttle:5,1');
        });

        Route::middleware('plan.feature:own_shop')->group(function () {
            Route::prefix('marketplaces/uzum')->group(function () {
                Route::post('/discover', [MarketplaceConnectionController::class, 'discover'])
                    ->middleware(['workspace.role:owner,admin', 'throttle:10,1']);
            });

            Route::get('/connections', [MarketplaceConnectionController::class, 'index']);
            Route::post('/connections', [MarketplaceConnectionController::class, 'store'])
                ->middleware(['workspace.role:owner,admin', 'throttle:5,1']);
            Route::post('/connections/{connection}/test', [MarketplaceConnectionController::class, 'test'])
                ->middleware('workspace.role:owner,admin');
            Route::post('/connections/{connection}/sync', [MarketplaceConnectionController::class, 'sync'])
                ->middleware(['workspace.role:owner,admin,operator', 'throttle:3,1']);
            Route::delete('/connections/{connection}', [MarketplaceConnectionController::class, 'destroy'])
                ->middleware('workspace.role:owner,admin');

            Route::get('/sync-runs', [MarketplaceConnectionController::class, 'runs']);
            Route::get('/records/{resource}', [MarketplaceConnectionController::class, 'records']);
        });

        Route::prefix('analytics')->middleware('plan.feature:analytics')->group(function () {
            Route::get('/overview', [AnalyticsController::class, 'overview']);
            Route::get('/orders', [AnalyticsController::class, 'orders']);
            Route::get('/expenses', [AnalyticsController::class, 'expenses']);
            Route::get('/products', [AnalyticsController::class, 'products']);
            Route::get('/stock', [AnalyticsController::class, 'stock']);
            Route::get('/export', [AnalyticsController::class, 'export'])
                ->middleware('plan.feature:exports');
            Route::middleware('plan.feature:ai_analyst')->group(function () {
                Route::get('/ai-consent', [AnalyticsAiConsentController::class, 'show']);
                Route::post('/ai-consent', [AnalyticsAiConsentController::class, 'accept'])
                    ->middleware('workspace.role:owner');
                Route::delete('/ai-consent', [AnalyticsAiConsentController::class, 'revoke'])
                    ->middleware('workspace.role:owner');
                Route::post('/ai', [AnalyticsController::class, 'ask'])
                    ->middleware('throttle:12,1');
            });
        });
    });
});
