<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Models\RankPrice;

class UpdateRank
{
    public function __construct(private readonly RunRankAction $runRankAction) {}

    /**
     * Save a rank's text and prices from already validated input
     * (UpdateRankRequest). The locked row is compared field by field in a
     * fixed order; only the changed fields are written and logged as
     * rank_updated (the details text itself never goes into the log, only the
     * word "Leírás"). Nothing changed: no save, no log row. The durations
     * are compared as a set (the order they came in does not matter); when
     * they differ, the rank's price rows are replaced and the whole list is
     * one "Árak" entry on each side ("Árak: 30 nap 1000, 90 nap 2600"). The
     * season is compared by its last day, so saving another field never
     * moves an end that is no Budapest midnight.
     *
     * @param  array{name: string, details: string, prices: list<array{days: int|string|null, runes: int|string}>, color: string|null, season_ends_on: string|null}  $data
     *
     * @throws RankNotFound when the rank was deleted meanwhile
     */
    public function handle(Account $manager, string $managerEmail, Rank $rank, array $data): void
    {
        $this->runRankAction->handle($manager, $managerEmail, $rank, [], function (?Rank $locked) use ($data): ?array {
            /** @var Rank $locked */
            $old = [];
            $new = [];

            if ($locked->name !== $data['name']) {
                $old[] = 'Név: '.$locked->name;
                $new[] = 'Név: '.$data['name'];
                $locked->name = $data['name'];
            }

            $oldPrices = $locked->prices->map(fn (RankPrice $price): array => ['days' => $price->days, 'runes' => $price->runes])->all();
            $newPrices = Rank::normalizePrices($data['prices']);
            if ($oldPrices !== $newPrices) {
                $old[] = self::pricesText($oldPrices);
                $new[] = self::pricesText($newPrices);
                $locked->prices()->delete();
                $locked->prices()->createMany($newPrices);
            }

            if ($locked->color !== $data['color']) {
                $old[] = 'Szín: '.($locked->color ?? 'LuckPerms');
                $new[] = 'Szín: '.($data['color'] ?? 'LuckPerms');
                $locked->color = $data['color'];
            }

            if ($locked->seasonDay() !== $data['season_ends_on']) {
                $old[] = 'Szezon vége: '.self::dayText($locked->seasonDay());
                $new[] = 'Szezon vége: '.self::dayText($data['season_ends_on']);
                $locked->setAttribute('season_ends_at', Rank::seasonEnd($data['season_ends_on']));
            }

            if ($locked->details !== $data['details']) {
                $old[] = 'Leírás';
                $new[] = 'Leírás';
                $locked->details = $data['details'];
            }

            if ($old === []) {
                return null;
            }

            // touch() saves the changed fields like save(), and moves updated_at even when only the price rows changed.
            $locked->touch();

            return ['action' => ManagementAction::RANK_UPDATED, 'group' => $locked->group, 'old' => implode('; ', $old), 'new' => implode('; ', $new)];
        });
    }

    /**
     * A price list as the log writes it, in days order: "Árak: 30 nap 1000, 90 nap 2600", or "Árak: örökre 5000".
     *
     * @param  array<int, array{days: int|null, runes: int}>  $prices
     */
    private static function pricesText(array $prices): string
    {
        return 'Árak: '.implode(', ', array_map(fn (array $price): string => ($price['days'] === null ? 'örökre' : $price['days'].' nap').' '.$price['runes'], $prices));
    }

    /**
     * A season day as the shop writes it ('2026.12.26.'); none as 'nincs'.
     */
    private static function dayText(?string $day): string
    {
        return $day === null ? 'nincs' : str_replace('-', '.', $day).'.';
    }
}
