<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * One duration a rank sells for (Center.rank_prices, 2026-12-04): the rank
 * for $days days costs $runes runes. A timed rank has 1 to 4 of them, each days
 * value once (the unique rank_id + days key); a permanent rank has exactly
 * one, without days (2026-12-19). They go with the rank when it is deleted
 * (the foreign key cascades).
 *
 * @property int $id
 * @property int $rank_id
 * @property int|null $days 1..365; null = for good
 * @property int $runes 1..1,000,000
 */
#[Fillable(['days', 'runes'])]
class RankPrice extends Model
{
    public $timestamps = false;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'days' => 'integer',
            'runes' => 'integer',
        ];
    }
}
