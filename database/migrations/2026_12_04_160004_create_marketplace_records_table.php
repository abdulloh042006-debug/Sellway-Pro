<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketplace_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('marketplace_connection_id');
            $table->string('record_type', 40);
            $table->string('external_key', 120);
            $table->unsignedInteger('page_number')->default(0);
            $table->json('payload');
            $table->timestamp('fetched_at');
            $table->timestamps();

            $table->foreign(['marketplace_connection_id', 'workspace_id'], 'marketplace_records_connection_workspace_fk')
                ->references(['id', 'workspace_id'])
                ->on('marketplace_connections')
                ->cascadeOnDelete();

            $table->unique(['marketplace_connection_id', 'record_type', 'external_key'], 'marketplace_record_identity_unique');
            $table->index(['workspace_id', 'record_type', 'fetched_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('marketplace_records');
    }
};
