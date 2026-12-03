<?php

namespace App\Actions;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;

/**
 * Who holds a LuckPerms group, counted in the database (set-based, one query
 * per call), for the management pages: the dashboard, the ranks table, the
 * players filter and the rank give all use this one rule.
 *
 * Holding group X means a luckperms_user_permissions row `group.X` with value
 * 1, server and world `global`, no contexts, expiry 0 or later than now, and
 * X still in luckperms_groups -- the same rule FindRank reads a rank by. Only
 * website accounts count: LuckPerms also knows every player who joined the
 * game without one.
 */
class FindGroupHolders
{
    /**
     * For each asked group, the number of distinct accounts holding it (0 when nobody).
     *
     * @param  list<string>  $groups
     * @return array<string, int>
     */
    public function counts(array $groups): array
    {
        $held = $groups === [] ? collect() : $this->nodes()
            ->whereIn('held_group.name', $groups)
            ->groupBy('held_group.name')
            ->select('held_group.name')
            ->selectRaw('COUNT(DISTINCT held.uuid) AS holders')
            ->pluck('holders', 'name');

        $counts = [];
        foreach ($groups as $group) {
            $counts[$group] = (int) ($held[$group] ?? 0);
        }

        return $counts;
    }

    /**
     * The number of distinct accounts holding at least one of the groups.
     *
     * @param  list<string>  $groups
     */
    public function total(array $groups): int
    {
        if ($groups === []) {
            return 0;
        }

        return $this->nodes()->whereIn('held_group.name', $groups)->distinct()->count('held.uuid');
    }

    /**
     * Every group some account holds, `default` left out, sorted by name.
     *
     * @return list<string>
     */
    public function heldGroups(): array
    {
        return $this->nodes()
            ->where('held_group.name', '!=', 'default')
            ->distinct()
            ->orderBy('held_group.name')
            ->pluck('held_group.name')
            ->map(fn (mixed $name): string => (string) $name)
            ->all();
    }

    /**
     * Narrow an Account query to the accounts holding the group. `default`
     * means holding no group other than `default`: exactly the accounts
     * FindRank shows as "Játékos".
     *
     * @param  EloquentBuilder<Account>  $accounts
     */
    public function constrain(EloquentBuilder $accounts, string $group): void
    {
        $nodes = $this->nodes()->whereColumn('held.uuid', $accounts->qualifyColumn('uuid'));

        if ($group === 'default') {
            $accounts->whereNotExists($nodes->where('held_group.name', '!=', 'default'));

            return;
        }

        $accounts->whereExists($nodes->where('held_group.name', $group));
    }

    /**
     * Every live group node of a website account, with its group as
     * held_group.name. The one place the rule is written.
     */
    private function nodes(): Builder
    {
        $now = now()->getTimestamp();

        return PluginDatabase::table('luckperms', 'luckperms_user_permissions as held')
            // The global connection's own database is Auth, so this is Auth.accounts.
            ->join('accounts as held_account', 'held_account.uuid', '=', 'held.uuid')
            // A deleted group's nodes stay on its players (/lp deletegroup keeps them), but LuckPerms skips them.
            ->joinSub(
                PluginDatabase::table('luckperms', 'luckperms_groups')->select('name'),
                'held_group',
                fn (JoinClause $join) => $join->on('held.permission', '=', DB::raw("CONCAT('group.', held_group.name)")),
            )
            ->where('held.value', 1)
            ->where('held.server', 'global')
            ->where('held.world', 'global')
            // Other contexts (gamemode=..., a second server) are in this column; a node bound to one applies only there.
            ->where('held.contexts', '{}')
            ->where(fn (Builder $query) => $query->where('held.expiry', 0)->orWhere('held.expiry', '>', $now));
    }
}
