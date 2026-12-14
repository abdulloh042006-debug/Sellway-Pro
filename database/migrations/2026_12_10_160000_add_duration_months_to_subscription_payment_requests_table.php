<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscription_payment_requests', function (Blueprint $table) {
            $table->unsignedSmallInteger('duration_months')->nullable()->default(1)->after('plan_code');
        });
    }

    public function down(): void
    {
        Schema::table('subscription_payment_requests', function (Blueprint $table) {
            $table->dropColumn('duration_months');
        });
    }
};
