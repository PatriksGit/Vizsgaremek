<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Each rank sells for its own durations (2026-12-04, spec
     * rank-durations-design): one row per option in place of the fixed
     * price_30 / price_90 columns. The unique (rank_id, days) key holds "no
     * two options with the same days". Every rank's two prices are carried
     * over as its 30 and 90 day options before the columns go.
     */
    public function up(): void
    {
        Schema::create('rank_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rank_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('days');
            $table->unsignedInteger('runes');
            $table->unique(['rank_id', 'days']);
        });

        DB::table('rank_prices')->insertUsing(['rank_id', 'days', 'runes'], DB::table('ranks')->select('id', DB::raw('30'), 'price_30'));
        DB::table('rank_prices')->insertUsing(['rank_id', 'days', 'runes'], DB::table('ranks')->select('id', DB::raw('90'), 'price_90'));

        Schema::table('ranks', function (Blueprint $table) {
            $table->dropColumn(['price_30', 'price_90']);
        });
    }

    /**
     * Back to the two columns, filled from the 30 and 90 day options (0 when
     * a rank has none); any other duration is lost (the spec accepts it).
     */
    public function down(): void
    {
        Schema::table('ranks', function (Blueprint $table) {
            $table->unsignedInteger('price_30')->default(0)->after('color');
            $table->unsignedInteger('price_90')->default(0)->after('price_30');
        });

        foreach ([30 => 'price_30', 90 => 'price_90'] as $days => $column) {
            DB::table('ranks')->update([
                $column => DB::raw("COALESCE((SELECT runes FROM rank_prices WHERE rank_prices.rank_id = ranks.id AND rank_prices.days = {$days}), 0)"),
            ]);
        }

        Schema::dropIfExists('rank_prices');
    }
};
