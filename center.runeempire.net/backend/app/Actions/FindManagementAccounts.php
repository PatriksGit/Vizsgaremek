<?php

namespace App\Actions;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Query\Builder;

/**
 * Every account that holds runecenter.management by FindManagementPermission's
 * rule, for the dashboard's "management accounts without 2FA" warning.
 *
 * Set-based, so the dashboard never walks every account: LuckPerms is read
 * once to find the groups that could give the node, then only the accounts
 * with a node that could give it are checked one by one with
 * FindManagementPermission (the exact rule: live, global nodes only, a
 * value-0 node denies). The first two steps only narrow the candidates and
 * keep every node with value 1, wherever it is bound, so they never drop a
 * real manager. A LuckPerms that cannot be read throws: the caller decides.
 */
class FindManagementAccounts
{
    public function __construct(private readonly FindManagementPermission $findManagementPermission) {}

    /**
     * The accounts holding the node, by username.
     *
     * @return Collection<int, Account>
     */
    public function handle(): Collection
    {
        $groups = $this->groupsCarryingTheNode();

        $candidates = Account::query()->orderBy('username');
        // FindManagementPermission starts every walk at `default`, with or without a node on the account.
        if (! in_array('default', $groups, true)) {
            $candidates->whereIn('uuid', PluginDatabase::table('luckperms', 'luckperms_user_permissions')
                ->select('uuid')
                ->where('value', 1)
                ->whereIn('permission', [FindManagementPermission::NODE, ...array_map(fn (string $group): string => "group.{$group}", $groups)]));
        }

        return $candidates->get()
            ->filter(fn (Account $account): bool => $this->findManagementPermission->handle($account))
            ->values();
    }

    /**
     * The groups that carry the node themselves or through a group they
     * inherit, from one read of the group nodes.
     *
     * @return list<string>
     */
    private function groupsCarryingTheNode(): array
    {
        $rows = PluginDatabase::table('luckperms', 'luckperms_group_permissions')
            ->where('value', 1)
            ->where(fn (Builder $nodes) => $nodes->where('permission', FindManagementPermission::NODE)->orWhere('permission', 'like', 'group.%'))
            ->get(['name', 'permission']);

        $carrying = [];
        // For each group, the groups that inherit it (have a group.<it> node).
        $heirs = [];
        foreach ($rows as $row) {
            $group = strtolower((string) $row->name);
            $permission = (string) $row->permission;
            if ($permission === FindManagementPermission::NODE) {
                $carrying[$group] = true;
            } else {
                $heirs[strtolower(substr($permission, strlen('group.')))][] = $group;
            }
        }

        // Up the inheritance from the groups holding the node; a group already
        // in $carrying is never queued again, which also ends a cycle.
        $queue = array_keys($carrying);
        while ($queue !== []) {
            foreach ($heirs[array_pop($queue)] ?? [] as $heir) {
                if (! isset($carrying[$heir])) {
                    $carrying[$heir] = true;
                    $queue[] = $heir;
                }
            }
        }

        return array_map(fn (int|string $group): string => (string) $group, array_keys($carrying));
    }
}
