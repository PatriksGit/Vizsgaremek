<?php

namespace App\Actions;

use App\Exceptions\Ranks\LuckPermsUnavailable;
use App\Support\PluginDatabase;
use Illuminate\Database\Query\Builder;
use Illuminate\Validation\ValidationException;
use Throwable;

class CheckSellableGroup
{
    /**
     * Refuse a LuckPerms group that a new rank may not sell: one that does
     * not exist, has no weight of its own between 1 and the maximum
     * (config management.ranks.max_weight), or gives staff power itself or
     * through any group it inherits (`*`, `runecenter.management`, any
     * LuckPerms or LiteBans permission, or an inherited group heavier than the
     * maximum). The group is already lowercased; whether it is already sold is
     * the caller's check.
     *
     * Unlike FindManagementPermission the walk ignores server, world,
     * contexts and expiry, and follows every group.<x> node even with value 0:
     * a rank is sold to anyone for runes, so every doubt fails closed.
     *
     * @throws ValidationException on the `group` field
     * @throws LuckPermsUnavailable when LuckPerms cannot be read
     */
    public function handle(string $group): void
    {
        try {
            $exists = PluginDatabase::table('luckperms', 'luckperms_groups')
                ->where('name', $group)
                ->pluck('name')
                // MySQL's collation folds case; LuckPerms group names are exact.
                ->contains(fn (mixed $name): bool => $name === $group);

            [$weights, $staff] = $exists ? $this->walk($group) : [[], false];
        } catch (Throwable $e) {
            report($e);

            throw new LuckPermsUnavailable($e);
        }

        if (! $exists) {
            throw ValidationException::withMessages(['group' => 'Nincs ilyen csoport a LuckPermsben.']);
        }

        $max = (int) config('management.ranks.max_weight');
        $own = $weights[$group] ?? null;
        if ($own === null || $own < 1 || $own > $max) {
            throw ValidationException::withMessages(['group' => 'Ez a csoport nem adható el (súly: '.($own ?? 'nincs').', a határ '.$max.').']);
        }

        $tooHeavy = collect($weights)->contains(fn (int $weight): bool => $weight > $max);
        if ($staff || $tooHeavy) {
            throw ValidationException::withMessages(['group' => 'Ez a csoport staff-jogot ad, nem adható el.']);
        }
    }

    /**
     * Walks the group and everything it inherits, a level per query.
     *
     * @return array{array<string, int>, bool} each visited group's largest weight, and whether any of them gives staff power
     */
    private function walk(string $group): array
    {
        $weights = [];
        $staff = false;
        $visited = [];
        $pending = [$group];

        while ($pending !== []) {
            $visited = array_merge($visited, $pending);

            $nodes = PluginDatabase::table('luckperms', 'luckperms_group_permissions')
                ->whereIn('name', $pending)
                ->where(fn (Builder $query) => $query
                    ->whereIn('permission', ['*', 'runecenter.management'])
                    // Giving permissions and punishing players (owner, 2026-12-19).
                    ->orWhere('permission', 'like', 'luckperms.%')
                    ->orWhere('permission', 'like', 'litebans.%')
                    // LuckPerms' other spellings that can stand for any of these: the star in quotes, a regex (r=...), and
                    // shorthand ({a,b} or (a|b)) before the first dot. They are not resolved here, so they are refused.
                    ->orWhere('permission', "'*'")
                    ->orWhere('permission', 'regexp', '^([rR]=|[^.]*[{(])')
                    ->orWhere('permission', 'like', 'weight.%')
                    ->orWhere('permission', 'like', 'group.%'))
                ->get(['name', 'permission', 'value']);

            $pending = [];
            foreach ($nodes as $node) {
                $permission = (string) $node->permission;
                if (str_starts_with($permission, 'weight.')) {
                    $name = (string) $node->name;
                    $weights[$name] = max($weights[$name] ?? PHP_INT_MIN, (int) substr($permission, strlen('weight.')));
                } elseif (str_starts_with($permission, 'group.')) {
                    $pending[] = substr($permission, strlen('group.'));
                } elseif ((int) $node->value === 1) {
                    $staff = true;
                }
            }

            $pending = array_values(array_diff(array_unique($pending), $visited));
        }

        return [$weights, $staff];
    }
}
