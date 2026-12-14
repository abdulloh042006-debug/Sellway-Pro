<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workspace_ai_consents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('accepted_by_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('terms_version', 64);
            $table->boolean('non_confidential_data_confirmed')->default(false);
            $table->boolean('adult_user_confirmed')->default(false);
            $table->timestamp('accepted_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workspace_ai_consents');
    }
};
