<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_ai_usages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('model', 80);
            $table->unsignedInteger('prompt_tokens')->default(0);
            $table->unsignedInteger('output_tokens')->default(0);
            $table->string('period_key', 7);
            $table->timestamps();
            $table->index(['workspace_id', 'period_key'], 'analytics_ai_usages_workspace_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_ai_usages');
    }
};
