<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_product_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('marketplace_connection_id');
            $table->date('snapshot_date');
            $table->string('product_id', 100);
            $table->string('sku_id', 100)->default('');
            $table->string('product_title', 255)->nullable();
            $table->string('sku_title', 255)->nullable();
            $table->string('category', 190)->nullable();
            $table->decimal('rating', 3, 2)->nullable();
            $table->string('product_status', 48)->nullable();
            $table->string('abc_rank', 8)->nullable();
            $table->bigInteger('price')->nullable();
            $table->bigInteger('purchase_price')->nullable();
            $table->integer('quantity_active')->default(0);
            $table->integer('quantity_fbs')->default(0);
            $table->integer('quantity_sold')->default(0);
            $table->integer('quantity_returned')->default(0);
            $table->integer('quantity_defected')->default(0);
            $table->decimal('turnover', 18, 2)->default(0);
            $table->decimal('average_daily_sales', 14, 3)->default(0);
            $table->timestamp('last_seen_at');
            $table->timestamps();

            $table->foreign(
                ['marketplace_connection_id', 'workspace_id'],
                'analytics_product_snapshots_connection_workspace_fk'
            )->references(['id', 'workspace_id'])
                ->on('marketplace_connections')
                ->cascadeOnDelete();

            $table->unique(
                ['marketplace_connection_id', 'snapshot_date', 'product_id', 'sku_id'],
                'analytics_product_snapshot_identity_unique'
            );
            $table->index(
                ['workspace_id', 'snapshot_date'],
                'analytics_product_snapshots_workspace_date_idx'
            );
            $table->index(
                ['marketplace_connection_id', 'product_id', 'snapshot_date'],
                'analytics_product_snapshots_product_date_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_product_snapshots');
    }
};
