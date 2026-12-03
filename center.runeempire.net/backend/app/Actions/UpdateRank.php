<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;

class UpdateRank
{
    public function __construct(private readonly RunRankAction $runRankAction) {}

    /**
     * Save a rank's text and prices from already validated input
     * (UpdateRankRequest). The locked row is compared field by field in a
     * fixed order; only the changed fields are written and logged as
     * rank_updated (the details text itself never goes into the log, only the
     * word "Leírás"). Nothing changed: no save, no log row. The season is
     * compared by its last day, so saving another field never moves an end
     * that is no Budapest midnight.
     *
     * @param  array{name: string, details: string, price_30: int|string, price_90: int|string, color: string|null, season_ends_on: string|null}  $data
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

            foreach (['price_30' => '30 nap', 'price_90' => '90 nap'] as $column => $label) {
                if ($locked->{$column} !== (int) $data[$column]) {
                    $old[] = $label.': '.$locked->{$column};
                    $new[] = $label.': '.(int) $data[$column];
                    $locked->{$column} = (int) $data[$column];
                }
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

            $locked->save();

            return ['action' => ManagementAction::RANK_UPDATED, 'group' => $locked->group, 'old' => implode('; ', $old), 'new' => implode('; ', $new)];
        });
    }

    /**
     * A season day as the shop writes it ('2026.12.26.'); none as 'nincs'.
     */
    private static function dayText(?string $day): string
    {
        return $day === null ? 'nincs' : str_replace('-', '.', $day).'.';
    }
}
