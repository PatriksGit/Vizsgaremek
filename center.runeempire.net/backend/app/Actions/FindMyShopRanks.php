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
     * (`uncertain`), so `expires_at` may not hold its days. `pending_permanent`:
     * such an order is for good, so it cannot be bought again. An unreadable
     * RuneWeb is reported and means no pending ones.
     *
     * @return list<array{group: string, expires_at: string|null, permanent: bool, pending: bool, pending_permanent: bool}>
     */
    public function handle(Account $account): array
    {
        $pending = rescue(fn (): array => PluginDatabase::table('runeweb', 'orders')
            ->where('player_uuid', $account->uuid)
            ->whereIn('status', BuyRank::UNDELIVERED)
            ->where('type', 'rank')
            ->get(['item', 'duration_seconds'])
            ->all(), [], report: true);
        // After the orders: the game writes LuckPerms first and then closes the order, so a rank given between the two
        // reads is still found here.
        $held = $this->findRank->groupsFor([$account->uuid])[$account->uuid];
        $waiting = array_column($pending, 'item');
        $waitingForGood = array_column(array_filter($pending, fn (object $order): bool => $order->duration_seconds === null), 'item');

        $mine = [];
        foreach (Rank::query()->orderBy('sort_order')->orderBy('id')->pluck('group') as $group) {
            $has = array_key_exists($group, $held);
            $waits = in_array($group, $waiting, true);
            if (! $has && ! $waits) {
                continue;
            }

            $ends = $held[$group] ?? null;
            $mine[] = [
                'group' => $group,
                'expires_at' => $ends === null ? null : CarbonImmutable::createFromTimestamp($ends)->utc()->toIso8601String(),
                'permanent' => $has && $ends === null,
                'pending' => $waits,
                'pending_permanent' => in_array($group, $waitingForGood, true),
            ];
        }

        return $mine;
    }
}
