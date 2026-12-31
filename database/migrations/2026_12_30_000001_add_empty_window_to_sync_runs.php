<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sync_runs', function (Blueprint $table) {
            $table->unsignedBigInteger('empty_from_ms')->nullable();
            $table->unsignedBigInteger('empty_to_ms')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('sync_runs', function (Blueprint $table) {
            $table->dropColumn(['empty_from_ms', 'empty_to_ms']);
        });
    }
};
