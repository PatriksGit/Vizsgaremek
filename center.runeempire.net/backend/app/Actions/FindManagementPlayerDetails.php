<?php

namespace App\Actions;

use App\Models\Account;
use Illuminate\Database\Eloquent\Builder;
use stdClass;

class FindManagementPlayerDetails
{
    /**
     * How many other accounts sharing an IP the player page lists.
     */
    private const int SAME_IP_LIMIT = 20;

    public function __construct(
        private readonly RunManagementAction $runManagementAction,
        private readonly FindRank $findRank,
        private readonly FindShopRanks $findShopRanks,
        private readonly FindHeldShopRank $findHeldShopRank,
        private readonly FindRuneBalance $findRuneBalance,
        private readonly FindPunishments $findPunishments,
    ) {}

    /**
     * What the staff player page shows besides the account's own columns.
     * None of the plugin reads is essential: each runs on its own, and one
     * that fails (the error is still reported) leaves its part null and is
     * named in `unavailable` (`rank` stands for rank and shop_rank, which
     * both come from LuckPerms).
     *
     * @return array{protected: bool, rank: array{group: string, name: string, expires_at: string|null, color: string|null}|null, shop_rank: array{group: string, name: string, color: string|null, expires_at: string|null}|null, runes: int|null, punishments: list<array{kind: 'ban'|'mute', active: bool, reason: string, issued_by: string, issued_at: string, until: string|null}>|null, same_ip_accounts: list<array{name: string}>, unavailable: list<string>}
     */
    public function handle(Account $player): array
    {
        $unavailable = [];
        $read = function (string $part, callable $find) use (&$unavailable): mixed {
            $failed = new stdClass;
            $found = rescue($find, $failed, report: true);
            if ($found === $failed) {
                $unavailable[] = $part;

                return null;
            }

            return $found;
        };

        $rank = $read('rank', fn (): array => $this->findShopRanks->withOwnColors([$this->findRank->handle($player)])[0]);
        // Both come from LuckPerms: a rank read that failed is not tried a second time for the shop rank.
        $shopRank = $rank === null ? null : $read('rank', fn (): ?array => $this->findHeldShopRank->handle($player));
        $runes = $read('runes', fn (): int => $this->findRuneBalance->handle($player));
        $punishments = $read('punishments', fn (): array => $this->findPunishments->handle($player));

        return [
            'protected' => $this->runManagementAction->isProtected($player),
            'rank' => $rank,
            'shop_rank' => $shopRank,
            'runes' => $runes,
            'punishments' => $punishments,
            'same_ip_accounts' => $this->sameIpAccounts($player),
            'unavailable' => array_values(array_unique($unavailable)),
        ];
    }

    /**
     * The other accounts whose last or registration IP is one of this
     * account's: by name, at most SAME_IP_LIMIT. An account without an IP
     * (it never joined the game) has none, and asks nothing.
     *
     * @return list<array{name: string}>
     */
    private function sameIpAccounts(Account $player): array
    {
        $ips = array_values(array_filter([$player->last_ip, $player->registered_ip], fn (?string $ip): bool => $ip !== null));
        if ($ips === []) {
            return [];
        }

        return Account::query()
            ->whereKeyNot($player->id)
            ->where(fn (Builder $match) => $match->whereIn('last_ip', $ips)->orWhereIn('registered_ip', $ips))
            ->orderBy('username')
            ->limit(self::SAME_IP_LIMIT)
            ->get()
            ->map(fn (Account $other): array => ['name' => $other->display_name])
            ->all();
    }
}
