<?php

namespace Tests\Support;

use App\Support\PluginDatabase;

/** A LuckPerms group as `/lp creategroup` and `/lp group ... permission set` leave it. */
trait MakesLuckPermsGroups
{
    /**
     * A LuckPerms group with the given permission nodes, each value 1,
     * global and permanent (by default a sellable weight of 10).
     *
     * @param  list<string>  $permissions
     */
    protected function luckPermsGroup(string $name, array $permissions = ['weight.10']): void
    {
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);

        foreach ($permissions as $permission) {
            PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
                'name' => $name, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
            ]);
        }
    }
}
