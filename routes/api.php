<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\MarketplaceConnectionController;
use App\Http\Controllers\Api\WorkspaceController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:5,1');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:8,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    // Signed, expiring email URLs must work without a pre-existing bearer token.
    Route::get('/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
        ->middleware(['signed', 'throttle:6,1'])
        ->name('verification.verify');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])->middleware('throttle:6,1');
    });
});

Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
    Route::get('/workspaces', [WorkspaceController::class, 'index']);
    Route::post('/workspaces', [WorkspaceController::class, 'store'])->middleware(['verified', 'throttle:10,1']);

    Route::middleware(['verified', 'workspace.resolve'])->group(function () {
        Route::get('/workspace/members', [WorkspaceController::class, 'members']);

        Route::prefix('marketplaces/uzum')->group(function () {
            Route::post('/discover', [MarketplaceConnectionController::class, 'discover'])
                ->middleware('workspace.role:owner,admin');
        });

        Route::get('/connections', [MarketplaceConnectionController::class, 'index']);
        Route::post('/connections', [MarketplaceConnectionController::class, 'store'])
            ->middleware('workspace.role:owner,admin');
        Route::post('/connections/{connection}/test', [MarketplaceConnectionController::class, 'test'])
            ->middleware('workspace.role:owner,admin');
        Route::post('/connections/{connection}/sync', [MarketplaceConnectionController::class, 'sync'])
            ->middleware('workspace.role:owner,admin,operator');
        Route::delete('/connections/{connection}', [MarketplaceConnectionController::class, 'destroy'])
            ->middleware('workspace.role:owner,admin');

        Route::get('/sync-runs', [MarketplaceConnectionController::class, 'runs']);
        Route::get('/records/{resource}', [MarketplaceConnectionController::class, 'records']);
    });
});
