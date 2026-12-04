<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketplace_connections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('provider', 32)->default('uzum');
            $table->string('name', 120);
            $table->string('shop_id', 100);
            $table->text('api_token');
            $table->string('status', 24)->default('pending');
            $table->boolean('is_read_only')->default(true);
            $table->json('settings')->nullable();
            $table->json('sync_cursor')->nullable();
            $table->timestamp('last_successful_sync_at')->nullable();
            $table->timestamps();
            $table->unique(['workspace_id', 'provider', 'shop_id'], 'connection_workspace_provider_shop_unique');
            // Parent key used by composite tenant-safe foreign keys in dependent tables.
            $table->unique(['id', 'workspace_id'], 'connection_id_workspace_unique');
            $table->index(['workspace_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('marketplace_connections');
    }
};
