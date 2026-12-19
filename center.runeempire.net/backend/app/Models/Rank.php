<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\RankFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A rank the shop sells, in the website's own database (Center). group is the
 * LuckPerms group it gives; details is the "Mit kapsz?" text as Markdown;
 * gif_url and prefix_url are the banner and the in-game prefix image.
 *
 * @property int $id
 * @property string $group
 * @property string $name
 * @property string $details
 * @property string|null $gif_url
 * @property string|null $prefix_url
 * @property string|null $color the rank's own colour (#RRGGBB upper case); null = use the LuckPerms group's
 * @property Carbon|null $season_ends_at
 * @property int $sort_order
 * @property string|null $luckperms_color not a column: the group's LuckPerms meta colour, set by FindShopRanks
 * @property string|null $shown_color not a column: color ?? luckperms_color, set by FindShopRanks
 * @property int|null $holders not a column: how many website accounts hold the group, set by FindShopRanks::forManagement (null while LuckPerms cannot be read)
 * @property int|null $weight not a column: the LuckPerms weight, set by FindShopRanks
 * @property Carbon $created_at
 * @property Carbon $updated_at
 * @property-read Collection<int, RankPrice> $prices the durations it sells for, shortest first
 */
#[Fillable(['group', 'name', 'details', 'gif_url', 'prefix_url', 'color', 'season_ends_at', 'sort_order'])]
class Rank extends Model
{
    /** @use HasFactory<RankFactory> */
    use HasFactory;

    /** The zone a season day is read in: the shop's own (features/ranks/dates.ts seasonEndText). */
    public const string SEASON_ZONE = 'Europe/Budapest';

    /**
     * The durations the rank sells for (1 to 4, each days value once), the
     * shortest first: the shop takes prices[0] as the shortest. A permanent
     * rank has one price, with null days.
     *
     * @return HasMany<RankPrice, $this>
     */
    public function prices(): HasMany
    {
        return $this->hasMany(RankPrice::class)->orderBy('days');
    }

    /**
     * A validated price list (multipart sends strings) as whole numbers,
     * sorted by days: what CreateRank stores and UpdateRank compares.
     *
     * @param  list<array{days: int|string|null, runes: int|string}>  $prices
     * @return list<array{days: int|null, runes: int}>
     */
    public static function normalizePrices(array $prices): array
    {
        $normalized = array_map(fn (array $price): array => [
            // Never cast null to 0: null is "for good".
            'days' => $price['days'] === null ? null : (int) $price['days'],
            'runes' => (int) $price['runes'],
        ], $prices);
        usort($normalized, fn (array $a, array $b): int => $a['days'] <=> $b['days']);

        return $normalized;
    }

    /**
     * The instant a season ends: 00:00:00 of the day AFTER its last day, in
     * SEASON_ZONE, as UTC ('2026-12-26' -> 2026-12-26 23:00:00 UTC). The one
     * place a season day becomes an instant.
     */
    public static function seasonEnd(?string $day): ?CarbonImmutable
    {
        if ($day === null) {
            return null;
        }

        return CarbonImmutable::createFromFormat('!Y-m-d', $day, self::SEASON_ZONE)->addDay()->startOfDay()->utc();
    }

    /**
     * The last day the rank sells (Y-m-d in SEASON_ZONE): the day of one
     * second before the stored season end; null without a season. The
     * inverse of seasonEnd, also for a hand-entered end that is no midnight.
     */
    public function seasonDay(): ?string
    {
        return $this->season_ends_at?->toImmutable()->subSecond()->setTimezone(self::SEASON_ZONE)->format('Y-m-d');
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'season_ends_at' => 'datetime',
            'sort_order' => 'integer',
        ];
    }
}
