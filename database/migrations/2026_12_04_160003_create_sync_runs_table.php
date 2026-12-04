<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sync_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('marketplace_connection_id');
            $table->string('resource', 40);
            $table->string('status', 20)->default('queued');
            $table->string('idempotency_key', 100);
            $table->unsignedInteger('pages_processed')->default(0);
            $table->unsignedBigInteger('records_processed')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('error_code', 50)->nullable();
            $table->string('safe_error', 500)->nullable();
            $table->timestamps();

            $table->foreign(['marketplace_connection_id', 'workspace_id'], 'sync_runs_connection_workspace_fk')
                ->references(['id', 'workspace_id'])
                ->on('marketplace_connections')
                ->cascadeOnDelete();

            $table->unique(['marketplace_connection_id', 'idempotency_key'], 'sync_connection_idempotency_unique');
            $table->index(['workspace_id', 'created_at']);
            $table->index(['marketplace_connection_id', 'resource', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sync_runs');
    }
};
