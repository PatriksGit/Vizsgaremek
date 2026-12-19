<?php

namespace App\Http\Resources;

use App\Models\Rank;
use App\Models\RankPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Rank
 */
class RankResource extends JsonResource
{
    /**
     * Transform the resource into an array. prices lists each duration the
     * rank sells for (its rank_prices rows, eager-loaded by FindShopRanks),
     * shortest first (a list, so a rank's own durations need no new field;
     * the frontend takes prices[0] as the shortest and does not re-sort); a
     * permanent rank has one price, its days null;
     * season_ends_at is null for a year-round rank; color is the rank's own
     * #RRGGBB, else the group's LuckPerms one, or null.
     *
     * @return array{group: string, name: string, details: string, gif_url: string|null, prefix_url: string|null, prices: list<array{days: int|null, runes: int}>, season_ends_at: string|null, color: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'group' => $this->group,
            'name' => $this->name,
            'details' => $this->details,
            'gif_url' => $this->gif_url,
            'prefix_url' => $this->prefix_url,
            /** @var list<array{days: int|null, runes: int}> */
            'prices' => $this->prices->map(fn (RankPrice $price): array => ['days' => $price->days, 'runes' => $price->runes])->values()->all(),
            'season_ends_at' => $this->season_ends_at?->toIso8601ZuluString(),
            'color' => $this->shown_color,
        ];
    }
}
