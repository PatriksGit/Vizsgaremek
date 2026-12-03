<?php

namespace Tests\Feature\Actions;

use App\Actions\FindManagementAccounts;
use App\Actions\FindManagementPermission;
use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Every account holding runecenter.management by FindManagementPermission's
 * rule, found without walking every account: only the accounts with a node
 * that could grant it are checked one by one.
 */
class FindManagementAccountsTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-23 12:00:00', 'Europe/Budapest'));
    }

    private function account(string $name): Account
    {
        return Account::factory()->create(['display_name' => $name]);
    }

    /** @param array<string, mixed> $row */
    private function userNode(Account $account, string $permission, array $row = []): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert($row + [
            'uuid' => $account->uuid, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    /** @param array<string, mixed> $row */
    private function groupNode(string $group, string $permission, array $row = []): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert($row + [
            'name' => $group, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    private function existingGroups(string ...$names): void
    {
        foreach ($names as $name) {
            PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);
        }
    }

    /** @return list<string> */
    private function managers(): array
    {
        return app(FindManagementAccounts::class)->handle()->pluck('display_name')->all();
    }

    public function test_the_node_on_the_account_counts(): void
    {
        $this->existingGroups('default');
        $this->userNode($this->account('Alice'), FindManagementPermission::NODE);
        $this->account('Bob');

        $this->assertSame(['Alice'], $this->managers());
    }

    public function test_the_node_on_an_inherited_group_counts(): void
    {
        $this->existingGroups('default', 'a', 'b', 'c');
        $this->groupNode('a', 'group.b');
        $this->groupNode('b', 'group.c');
        $this->groupNode('c', FindManagementPermission::NODE);
        $this->userNode($this->account('Alice'), 'group.a');
        $this->userNode($this->account('Carol'), 'group.b');
        $this->account('Bob');

        $this->assertSame(['Alice', 'Carol'], $this->managers());
    }

    public function test_a_denied_expired_or_bound_node_does_not_count(): void
    {
        $this->existingGroups('default', 'staff');
        $this->groupNode('staff', FindManagementPermission::NODE);
        $this->groupNode('ghost', FindManagementPermission::NODE);

        $denied = $this->account('Denied');
        $this->userNode($denied, 'group.staff');
        $this->userNode($denied, FindManagementPermission::NODE, ['value' => 0]);
        $this->userNode($this->account('Expired'), FindManagementPermission::NODE, ['expiry' => now()->getTimestamp() - 60]);
        $this->userNode($this->account('Bound'), FindManagementPermission::NODE, ['server' => 'kingdoms']);
        // /lp deletegroup keeps the players' group.ghost node; the game skips it.
        $this->userNode($this->account('Ghost'), 'group.ghost');
        $this->userNode($this->account('Keeper'), 'group.staff');

        $this->assertSame(['Keeper'], $this->managers());
    }

    public function test_everyone_counts_when_default_carries_the_node(): void
    {
        $this->existingGroups('default');
        $this->groupNode('default', FindManagementPermission::NODE);
        $this->account('Bob');
        $this->account('Alice');
        $this->userNode($this->account('Carol'), FindManagementPermission::NODE, ['value' => 0]);

        $this->assertSame(['Alice', 'Bob'], $this->managers());
    }

    public function test_a_group_cycle_does_not_loop(): void
    {
        $this->existingGroups('default', 'a', 'b');
        $this->groupNode('a', 'group.b');
        $this->groupNode('b', 'group.a');
        $this->groupNode('b', FindManagementPermission::NODE);
        $this->userNode($this->account('Alice'), 'group.a');

        $this->assertSame(['Alice'], $this->managers());
    }

    public function test_no_account_is_walked_without_a_candidate(): void
    {
        $this->existingGroups('default');
        Account::factory()->count(50)->create();
        $this->userNode($this->account('Boss'), FindManagementPermission::NODE);
        $this->logAuthQueries();

        $this->assertSame(['Boss'], $this->managers());
        $this->assertLessThan(12, count(DB::connection('global')->getQueryLog()));
    }

    public function test_an_unreadable_luckperms_throws(): void
    {
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $this->expectException(QueryException::class);

        app(FindManagementAccounts::class)->handle();
    }
}
