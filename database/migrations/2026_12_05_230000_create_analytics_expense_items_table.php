<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_expense_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('marketplace_connection_id');
            $table->string('external_payment_id', 100);
            $table->string('external_id', 150)->nullable();
            $table->string('code', 100)->nullable();
            $table->timestamp('event_at');
            $table->date('event_date');
            $table->timestamp('date_created_at')->nullable();
            $table->timestamp('date_updated_at')->nullable();
            $table->string('name', 255)->nullable();
            $table->string('source', 120)->nullable();
            $table->string('shop_id', 100)->nullable();
            $table->string('seller_id', 100)->nullable();
            $table->bigInteger('payment_price')->default(0);
            $table->integer('amount')->default(0);
            $table->string('status', 40)->nullable();
            $table->string('payment_type', 40)->nullable();
            $table->timestamp('last_seen_at');
            $table->timestamps();

            $table->foreign(
                ['marketplace_connection_id', 'workspace_id'],
                'analytics_expenses_connection_workspace_fk'
            )->references(['id', 'workspace_id'])
                ->on('marketplace_connections')
                ->cascadeOnDelete();

            $table->unique(
                ['marketplace_connection_id', 'external_payment_id'],
                'analytics_expenses_external_unique'
            );
            $table->index(
                ['workspace_id', 'event_date', 'status', 'payment_type'],
                'analytics_expenses_workspace_date_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_expense_items');
    }
};
