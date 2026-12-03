<?php

namespace App\Actions;

use App\Models\Account;
use App\Models\Rank;
use Carbon\CarbonImmutable;

class FindHeldShopRank
{
    public function __construct(
        private readonly FindRank $findRank,
        private readonly FindShopRanks $findShopRanks,
    ) {}

    /**
     * The shop rank the account holds: among the shop's ranks whose group it
     * has (not expired, see FindRank::groupsFor), the one with the highest
     * LuckPerms weight; a rank without a weight is lighter than any weighted
     * one, and a tie goes to the shop's order. null when it holds none.
     * `expires_at` is UTC ISO 8601, null for good.
     *
     * @return array{group: string, name: string, color: string|null, expires_at: string|null}|null
     */
    public function handle(Account $account): ?array
    {
        $held = $this->findRank->groupsFor([$account->uuid])[$account->uuid];

        // A tie keeps the rank that comes first in the shop's order.
        $best = null;
        foreach ($this->findShopRanks->handle() as $rank) {
            if (! array_key_exists($rank->group, $held)) {
                continue;
            }
            if ($best === null || ($rank->weight ?? PHP_INT_MIN) > ($best->weight ?? PHP_INT_MIN)) {
                $best = $rank;
            }
        }

        if (! $best instanceof Rank) {
            return null;
        }

        $ends = $held[$best->group];

        return [
            'group' => $best->group,
            'name' => $best->name,
            'color' => $best->shown_color,
            'expires_at' => $ends === null ? null : CarbonImmutable::createFromTimestamp($ends)->utc()->toIso8601String(),
        ];
    }
}
