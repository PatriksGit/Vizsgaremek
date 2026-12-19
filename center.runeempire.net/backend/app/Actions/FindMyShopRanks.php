<?php

namespace App\Actions;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;

class FindMyShopRanks
{
    public function __construct(private readonly FindRank $findRank) {}

    /**
     * The shop's ranks the account holds or has bought and not got yet: each
     * one, not only the heaviest (GET /api/me/stats names just that), so the
     * shop can tell the new expiry of every rank.
     *
     * `expires_at` is when the rank it has now runs out (UTC ISO 8601);
     * `permanent`: it never does. `pending`: RuneWeb has not given a bought
     * one yet, or stopped in the middle of it and staff are checking it
     * (`uncertain`), so `expires_at` may not hold its days. An unreadable
     * RuneWeb is reported and means no pending ones.
     *
     * @return list<array{group: string, expires_at: string|null, permanent: bool, pending: bool}>
     */
    public function handle(Account $account): array
    {
        $held = $this->findRank->groupsFor([$account->uuid])[$account->uuid];
        $pending = rescue(fn (): array => PluginDatabase::table('runeweb', 'orders')
            ->where('player_uuid', $account->uuid)
            ->whereIn('status', ['pending', 'claimed', 'uncertain'])
            ->where('type', 'rank')
            ->pluck('item')
            ->all(), [], report: true);

        $mine = [];
        foreach (Rank::query()->orderBy('sort_order')->orderBy('id')->pluck('group') as $group) {
            $has = array_key_exists($group, $held);
            $waits = in_array($group, $pending, true);
            if (! $has && ! $waits) {
                continue;
            }

            $ends = $held[$group] ?? null;
            $mine[] = [
                'group' => $group,
                'expires_at' => $ends === null ? null : CarbonImmutable::createFromTimestamp($ends)->utc()->toIso8601String(),
                'permanent' => $has && $ends === null,
                'pending' => $waits,
            ];
        }

        return $mine;
    }
}
