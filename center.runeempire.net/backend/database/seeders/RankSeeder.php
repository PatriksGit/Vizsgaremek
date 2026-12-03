<?php

namespace Database\Seeders;

use App\Models\Rank;
use Illuminate\Database\Seeder;

/**
 * The rank shop (owner, 2026-11-17): the network's five buyable LuckPerms
 * groups. The shop orders them by their LuckPerms weights, the lightest first
 * (caster 10, archmage 11, sage 12, rune 13, dragon 15; owner, 2026-11-17);
 * sort_order follows the same order as the fallback for when LuckPerms cannot
 * be read. Their prefix images are in the frontend's public/rank_icons/ and
 * their GIFs in public/ranks/ until the management section uploads them.
 * Prices and texts are placeholders until the owner decides them (later in the
 * management section). It fills an EMPTY shop only (2026-11-30): once the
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

        $ranks = [
            ['group' => 'caster', 'name' => 'Caster', 'price_30' => 1000, 'price_90' => 2600],
            ['group' => 'archmage', 'name' => 'Archmage', 'price_30' => 1500, 'price_90' => 3900],
            ['group' => 'sage', 'name' => 'Sage', 'price_30' => 2000, 'price_90' => 5200],
            ['group' => 'rune', 'name' => 'Rune', 'price_30' => 2500, 'price_90' => 6500],
            ['group' => 'dragon', 'name' => 'Dragon', 'price_30' => 3000, 'price_90' => 7800],
        ];

        foreach ($ranks as $order => $rank) {
            Rank::query()->create($rank + [
                'details' => self::DETAILS,
                'gif_url' => '/ranks/'.$rank['group'].'.gif',
                'prefix_url' => '/rank_icons/'.$rank['group'].'.png',
                'season_ends_at' => null,
                'sort_order' => $order + 1,
            ]);
        }
    }
}
