<?php

namespace Database\Seeders;

use App\Models\Rank;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * The rank shop (owner, 2026-11-17): the network's five buyable LuckPerms
 * groups. The shop orders them by their LuckPerms weights, the lightest first
 * (caster 10, archmage 11, sage 12, rune 13, dragon 15; owner, 2026-11-17);
 * sort_order follows the same order as the fallback for when LuckPerms cannot
 * be read. Their prefix images are in the frontend's public/rank_icons/ and
 * their GIFs in public/ranks/ until the management section uploads them.
 * Prices and texts are placeholders until staff change them in the management
 * section. It fills an EMPTY shop only (2026-11-30): once the
 * management section edits the ranks, running it again must never overwrite or
 * bring back a rank.
 */
class RankSeeder extends Seeder
{
    private const DETAILS = <<<'MD'
        [Rövid bemutatás – mit ad ez a rang.]

        ## Globális
        - Repülés
        - Napi rúna
        - Instant queue

        ## Kingdoms
        - Örök fly a királyságon belül
        - Extractor
        MD;

    public function run(): void
    {
        if (Rank::query()->exists()) {
            return;
        }

        // group => [name, 30-day price, 90-day price]
        $ranks = [
            'caster' => ['Caster', 1000, 2600],
            'archmage' => ['Archmage', 1500, 3900],
            'sage' => ['Sage', 2000, 5200],
            'rune' => ['Rune', 2500, 6500],
            'dragon' => ['Dragon', 3000, 7800],
        ];

        // All or nothing: a run that broke off half way would leave a shop that is not empty, so no later run could finish it.
        DB::transaction(function () use ($ranks): void {
            $order = 0;
            foreach ($ranks as $group => [$name, $price30, $price90]) {
                $rank = Rank::query()->create([
                    'group' => $group,
                    'name' => $name,
                    'details' => self::DETAILS,
                    'gif_url' => '/ranks/'.$group.'.gif',
                    'prefix_url' => '/rank_icons/'.$group.'.png',
                    'season_ends_at' => null,
                    'sort_order' => ++$order,
                ]);
                $rank->prices()->createMany([['days' => 30, 'runes' => $price30], ['days' => 90, 'runes' => $price90]]);
            }
        });
    }
}
