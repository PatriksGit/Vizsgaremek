<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Rank;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * The ranks in the shop's own order, each with its colours (its own and the
 * LuckPerms group's) and its LuckPerms weight. One place for it: GET /api/ranks and the management
 * section's rank editor read the same list.
 */
class FindShopRanks
{
    /**
     * How long the ranks' LuckPerms weights and colours are kept: the endpoint
     * is public, and LuckPerms lives on the game servers' shared database
     * (review 2026-11-17, B1: without it every anonymous request queried it).
     */
    private const LUCKPERMS_CACHE_SECONDS = 60;

    /**
     * How long nobody asks LuckPerms again after a failed read (like the
     * Discord widget's), so an outage does not send every request to a
     * database that takes 5 s to time out. Meanwhile the last good answer
     * stays, at most a day old.
     */
    private const LUCKPERMS_FAILURE_CACHE_SECONDS = 15;

    /** The last good answer, whatever ranks it was read for: a rank created or deleted during an outage keeps the others' order and colours. */
    private const LUCKPERMS_LAST_KEY = 'rank-luckperms:last';

    public function __construct(
        private readonly FindRank $findRank,
        private readonly FindGroupHolders $findGroupHolders,
    ) {}

    /**
     * Every rank in shop order. The order is the ranks' LuckPerms weight, the
     * lightest first (owner, 2026-11-17), so it follows the game; ranks
     * without a weight come after them, and sort_order breaks ties (it is the
     * whole order while LuckPerms cannot be read). The weights and colours are
     * not essential: when LuckPerms cannot be read (the error is still
     * reported), the ranks come with the last known ones, or without any
     * (luckperms_color and weight null).
     *
     * @return Collection<int, Rank>
     */
    public function handle(): Collection
    {
        // The prices are eager-loaded: one query for every rank's durations, not one per rank.
        $ranks = Rank::query()->with('prices')->orderBy('sort_order')->orderBy('id')->get();
        $groups = $ranks->pluck('group')->sort()->values()->all();
        // Keyed by the groups, so a rank added or removed reads LuckPerms again.
        $key = 'rank-luckperms:'.sha1(implode(',', $groups));

        $details = Cache::get($key);
        if (! is_array($details)) {
            $details = Cache::get(self::LUCKPERMS_LAST_KEY, []);

            // add() lets one visitor through, like the Discord widget: whoever comes while LuckPerms has not answered
            // it yet (up to 5 s) gets the last good answer instead of waiting for LuckPerms too.
            if (Cache::add($key, $details, self::LUCKPERMS_FAILURE_CACHE_SECONDS)) {
                $read = rescue(fn (): array => $this->findRank->shopDetails($groups), null, report: true);

                // A failed read leaves what add() has just stored: the last good answer, for the failure's seconds.
                if ($read !== null) {
                    $details = $read;
                    Cache::put($key, $details, self::LUCKPERMS_CACHE_SECONDS);
                    Cache::put(self::LUCKPERMS_LAST_KEY, $details, now()->addDay());
                }
            }
        }
        $weights = $details['weights'] ?? [];
        $colors = $details['colors'] ?? [];

        foreach ($ranks as $rank) {
            $rank->luckperms_color = $colors[$rank->group] ?? null;
            $rank->shown_color = $rank->color ?? $rank->luckperms_color;
            $rank->weight = $weights[$rank->group] ?? null;
        }

        // Weighted ranks first, the lightest first; then the database's own order.
        return $ranks->sort(fn (Rank $a, Rank $b): int => [$a->weight === null, $a->weight ?? 0, $a->sort_order, $a->id]
            <=> [$b->weight === null, $b->weight ?? 0, $b->sort_order, $b->id])->values();
    }

    /**
     * handle() plus `holders`: how many website accounts hold each rank's
     * group (FindGroupHolders). The count is not essential: when LuckPerms
     * cannot be read (the error is still reported) every `holders` is null.
     *
     * @return Collection<int, Rank>
     */
    public function forManagement(): Collection
    {
        $ranks = $this->handle();
        $counts = rescue(fn (): array => $this->findGroupHolders->counts($ranks->pluck('group')->all()), null, report: true);

        foreach ($ranks as $rank) {
            $rank->holders = $counts[$rank->group] ?? null;
        }

        return $ranks;
    }

    /**
     * The given rank's decorated copy from forManagement() (colours, weight
     * and holders set).
     *
     * @throws RankNotFound when the rank is gone
     */
    public function find(Rank $rank): Rank
    {
        return $this->forManagement()->firstWhere('id', $rank->id) ?? throw new RankNotFound;
    }

    /**
     * The own colours of the ranks that have one, by group. One query, no
     * cache: a saved colour must show at once.
     *
     * @return array<string, string>
     */
    public function ownColors(): array
    {
        /** @var array<string, string> */
        return Rank::query()->whereNotNull('color')->pluck('color', 'group')->all();
    }

    /**
     * The given rank tags with a shop rank's own colour in place of the
     * LuckPerms one (a tag whose group has none keeps its colour). The one
     * place for it: the players table and the player page show the same.
     *
     * @template TKey of array-key
     *
     * @param  array<TKey, array{group: string, name: string, color: string|null, ...}>  $ranks
     * @return array<TKey, array{group: string, name: string, color: string|null, ...}>
     */
    public function withOwnColors(array $ranks): array
    {
        if ($ranks === []) {
            return [];
        }

        $ownColors = $this->ownColors();

        return array_map(fn (array $rank): array => [...$rank, 'color' => $ownColors[$rank['group']] ?? $rank['color']], $ranks);
    }
}
