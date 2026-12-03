<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * The staff log also records rank changes (the Rangok tool, 2026-11-30):
     * such a row has no target account (target_account_id becomes nullable,
     * its index stays) and names a LuckPerms group, up to 64 characters.
     * change() rebuilds the whole column, so the type is restated.
     */
    public function up(): void
    {
        Schema::table('management_actions', function (Blueprint $table) {
            $table->unsignedBigInteger('target_account_id')->nullable()->change();
            $table->string('target_name', 64)->change();
        });
    }

    /**
     * Reverse the migrations: the rank rows cannot exist without the column's
     * old limits, so they are deleted first.
     */
    public function down(): void
    {
        DB::table('management_actions')->whereNull('target_account_id')->delete();

        Schema::table('management_actions', function (Blueprint $table) {
            $table->unsignedBigInteger('target_account_id')->nullable(false)->change();
            $table->string('target_name', 16)->change();
        });
    }
};
