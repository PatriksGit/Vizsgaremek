<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The shop rank's own colour (management redesign, 2026-12-01): #RRGGBB in
     * upper case, or NULL to show the LuckPerms group's meta colour instead.
     */
    public function up(): void
    {
        Schema::table('ranks', function (Blueprint $table) {
            $table->char('color', 7)->nullable()->after('prefix_url');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('ranks', function (Blueprint $table) {
            $table->dropColumn('color');
        });
    }
};
