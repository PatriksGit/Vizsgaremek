<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindGroupHolders;
use App\Actions\FindRank;
use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Requests\ListManagementPlayersRequest;
use App\Http\Resources\ManagementPlayerRowResource;
use App\Models\Account;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ManagementPlayersController extends Controller
{
    /**
     * How many players one page of the table holds.
     */
    public const int PER_PAGE = 25;

    /**
     * The column each kind of search text is compared with. The IP is the last
     * one only (owner, 2026-11-26): that is the one a player can tell staff,
     * and an account that never joined the game has none.
     */
    private const array COLUMNS = ['name' => 'username', 'ip' => 'last_ip', 'email' => 'email'];

    public function __construct(
        private readonly FindRank $findRank,
        private readonly FindShopRanks $findShopRanks,
        private readonly FindGroupHolders $findGroupHolders,
    ) {}

    /**
     * The players table: every account by name, a page of 25, narrowed by the
     * search text and the Rang, 2FA and Állapot filters. meta.total counts
     * every match; meta.ranks are the Rang filter's options (the groups some
     * account holds). The ranks are not essential: when LuckPerms cannot be
     * read (the error is still reported) every row's rank is null and
     * meta.ranks is empty.
     */
    public function __invoke(ListManagementPlayersRequest $request): AnonymousResourceCollection
    {
        // Not $request->integer('oldal', 1): an empty oldal arrives as null, which it reads as 0.
        $page = (int) ($request->validated('oldal') ?? 1);
        $accounts = Account::query();

        $q = $request->string('q')->value();
        if ($q !== '') {
            $accounts->where(fn (Builder $match) => $this->search($match, $q));
        }

        $rang = $request->string('rang')->value();
        if ($rang !== '') {
            $this->findGroupHolders->constrain($accounts, $rang);
        }

        $twoFactor = $request->string('2fa')->value();
        if ($twoFactor !== '') {
            $accounts->where('twofa_enabled', $twoFactor === 'be');
        }

        $state = $request->string('allapot')->value();
        if ($state === 'zarolva') {
            $accounts->whereHas('lock');
        } elseif ($state === 'online' || $state === 'offline') {
            // accounts.active: RuneAuth sets it on join and clears it on leave.
            $accounts->where('active', $state === 'online');
        }

        $total = (clone $accounts)->count();
        $players = $accounts->with('lock')->orderBy('username')->forPage($page, self::PER_PAGE)->get();
        $ranks = rescue(fn (): array => $this->ranksOf($players), [], report: true);

        $rows = $players->map(fn (Account $player): ManagementPlayerRowResource => new ManagementPlayerRowResource($player, $ranks[$player->uuid] ?? null));

        return ManagementPlayerRowResource::collection($rows)->additional(['meta' => [
            'page' => $page,
            'per_page' => self::PER_PAGE,
            'total' => $total,
            /** @var list<array{group: string, name: string}> */
            'ranks' => rescue(fn (): array => $this->rankOptions(), [], report: true),
        ]]);
    }

    /**
     * The accounts whose name, last IP or e-mail starts with the text, for
     * every kind the text is valid for (ListManagementPlayersRequest::KINDS),
     * OR-ed together. Each start is compared the way the column stores it
     * (lowercased names, normalised addresses), with LIKE's wildcards
     * escaped: `_` is legal in names and addresses.
     *
     * @param  Builder<Account>  $match
     */
    private function search(Builder $match, string $q): void
    {
        foreach (ListManagementPlayersRequest::KINDS as $kind => $pattern) {
            if (preg_match($pattern, $q) !== 1) {
                continue;
            }

            $start = match ($kind) {
                'name' => Account::usernameFor($q),
                'email' => Account::normalizeEmail($q),
                default => $q,
            };
            $match->orWhere(self::COLUMNS[$kind], 'like', str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $start).'%');
        }
    }

    /**
     * Each listed player's rank tag by uuid: the heaviest LuckPerms group
     * (FindRank), in a shop rank's own colour when it has one.
     *
     * @param  Collection<int, Account>  $players
     * @return array<string, array{group: string, name: string, color: string|null}>
     */
    private function ranksOf(Collection $players): array
    {
        if ($players->isEmpty()) {
            return [];
        }

        return array_map(
            fn (array $rank): array => ['group' => $rank['group'], 'name' => $rank['name'], 'color' => $rank['color']],
            $this->findShopRanks->withOwnColors($this->findRank->forPlayers($players->pluck('uuid')->all())),
        );
    }

    /**
     * The Rang filter's options: every group some account holds (`default`
     * left out: the frontend's fixed "Játékos" option stands for it).
     *
     * @return list<array{group: string, name: string}>
     */
    private function rankOptions(): array
    {
        return array_map(
            fn (string $group): array => ['group' => $group, 'name' => ucfirst($group)],
            $this->findGroupHolders->heldGroups(),
        );
    }
}
