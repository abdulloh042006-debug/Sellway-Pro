<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('marketplace_connection_id');
            $table->string('external_item_id', 100);
            $table->string('order_id', 100)->nullable();
            $table->string('product_id', 100)->nullable();
            $table->string('seller_sku_code', 100)->nullable();
            $table->string('product_title', 255)->nullable();
            $table->string('sku_title', 255)->nullable();
            $table->string('status', 40)->nullable();
            $table->timestamp('event_at');
            $table->date('event_date');
            $table->integer('quantity')->default(0);
            $table->integer('returned_quantity')->default(0);
            $table->integer('cancelled_quantity')->default(0);
            $table->bigInteger('seller_price')->default(0);
            $table->bigInteger('commission')->default(0);
            $table->bigInteger('seller_profit')->default(0);
            $table->bigInteger('purchase_price')->default(0);
            $table->bigInteger('logistic_delivery_fee')->default(0);
            $table->bigInteger('withdrawn_profit')->default(0);
            $table->timestamp('last_seen_at');
            $table->timestamps();

            $table->foreign(
                ['marketplace_connection_id', 'workspace_id'],
                'analytics_order_items_connection_workspace_fk'
            )->references(['id', 'workspace_id'])
                ->on('marketplace_connections')
                ->cascadeOnDelete();

            $table->unique(
                ['marketplace_connection_id', 'external_item_id'],
                'analytics_order_items_external_unique'
            );
            $table->index(['workspace_id', 'event_date'], 'analytics_order_items_workspace_date_idx');
            $table->index(
                ['marketplace_connection_id', 'product_id', 'event_date'],
                'analytics_order_items_product_date_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_order_items');
    }
};
