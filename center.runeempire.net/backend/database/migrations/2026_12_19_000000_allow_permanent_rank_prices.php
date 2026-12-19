<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Permanent ranks (owner, 2026-12-19): a price without days sells the rank
     * for good, the way RuneWeb's orders write it (NULL, never 0). MySQL
     * allows several NULLs in the unique (rank_id, days) key, so "only one
     * such price, and no timed one beside it" is held by RankRules.
     */
    public function up(): void
    {
        Schema::table('rank_prices', function (Blueprint $table) {
            $table->unsignedSmallInteger('days')->nullable()->change();
        });
    }

    /**
     * A permanent price has no duration to go back to, so it is deleted: that
     * rank is then not for sale until a manager gives it durations.
     */
    public function down(): void
    {
        DB::table('rank_prices')->whereNull('days')->delete();

        Schema::table('rank_prices', function (Blueprint $table) {
            $table->unsignedSmallInteger('days')->nullable(false)->change();
        });
    }
};
