<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workspace_subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('plan_code', 32)->default('start');
            $table->boolean('analytics_addon')->default(false);
            $table->string('status', 24)->default('active');
            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('valid_until')->nullable();
            $table->string('billing_reference', 120)->nullable();
            $table->timestamps();
            $table->index(['plan_code', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workspace_subscriptions');
    }
};
