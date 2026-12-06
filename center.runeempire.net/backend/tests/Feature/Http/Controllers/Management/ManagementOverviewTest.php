<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\FindGroupHolders;
use App\Models\Account;
use App\Models\AccountCountry;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use RuntimeException;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * GET /api/management/overview (management redesign, 2026-12-01): the
 * numbers of the Management dashboard, Áttekintés.
 */
class ManagementOverviewTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        // An explicit created_at: MySQL fills a missing one from its own (real) clock, which travelTo does not move.
        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss', 'created_at' => '2026-01-01 00:00:00']);
    }

    private function group(string ...$names): void
    {
        foreach ($names as $name) {
            PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);
        }
    }

    private function groupNode(string $group, string $permission): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $group, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    private function holds(Account $account, string $group): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $account->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    public function test_guard_applies(): void
    {
        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
    }

    public function test_counts_the_accounts_and_the_last_seven_days(): void
    {
        // Before the sign-in: the management grant runs out once its expires_at is behind now().
        $this->travelTo('2026-12-01 12:00:00');
        // Stored on the Budapest clock: seven days back from 2026-12-01 13:00 Budapest (12:00 UTC) is 2026-11-24 13:00.
        Account::factory()->create(['display_name' => 'Newer', 'created_at' => '2026-11-24 13:01:00']);
        Account::factory()->create(['display_name' => 'Older', 'created_at' => '2026-11-24 12:59:00']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.players', ['total' => 3, 'new_last_7_days' => 1]);
    }

    private function fromCountry(Account $account, string $country): void
    {
        AccountCountry::query()->insert(['account_id' => $account->id, 'country' => $country]);
    }

    public function test_countries_are_counted_largest_first(): void
    {
        foreach (['HU', 'HU', 'HU', 'RO', 'DE'] as $country) {
            $this->fromCountry(Account::factory()->create(), $country);
        }
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.countries.known', [
                ['code' => 'HU', 'count' => 3],
                ['code' => 'DE', 'count' => 1],
                ['code' => 'RO', 'count' => 1],
            ]);
    }

    public function test_unknown_is_the_rest_of_the_accounts(): void
    {
        // The manager plus 5 more make 6 accounts; 4 have a country.
        $accounts = Account::factory()->count(5)->create();
        foreach ($accounts->take(4) as $account) {
            $this->fromCountry($account, 'HU');
        }
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.players.total', 6)
            ->assertJsonPath('data.countries.unknown', 2);
    }

    public function test_unknown_never_goes_below_zero(): void
    {
        foreach ([900001, 900002, 900003] as $id) {
            AccountCountry::query()->insert(['account_id' => $id, 'country' => 'HU']);
        }
        $this->fromCountry($this->manager, 'HU');
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.countries.unknown', 0);
    }

    public function test_the_30_day_top_counts_only_recent_registrations(): void
    {
        $this->travelTo('2026-12-01 12:00:00');
        // Thirty days back from 2026-12-01 13:00 Budapest is 2026-11-01 13:00.
        foreach (range(1, 2) as $i) {
            $this->fromCountry(Account::factory()->create(['created_at' => '2026-11-01 12:00:00']), 'DE');
        }
        foreach (range(1, 2) as $i) {
            $this->fromCountry(Account::factory()->create(['created_at' => '2026-11-20 12:00:00']), 'HU');
        }
        Account::factory()->create(['created_at' => '2026-11-21 12:00:00']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.countries.last_30_days', ['registrations' => 3, 'top' => 'HU']);
    }

    public function test_a_30_day_tie_goes_to_the_lower_code(): void
    {
        $this->travelTo('2026-12-01 12:00:00');
        $this->fromCountry(Account::factory()->create(['created_at' => '2026-11-20 12:00:00']), 'RO');
        $this->fromCountry(Account::factory()->create(['created_at' => '2026-11-20 12:00:00']), 'AT');
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.countries.last_30_days.top', 'AT');
    }

    public function test_no_countries_yet(): void
    {
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.countries.known', [])
            ->assertJsonPath('data.countries.unknown', 1)
            ->assertJsonPath('data.countries.last_30_days.top', null);
    }

    public function test_online_counts_active_accounts(): void
    {
        Account::factory()->create(['display_name' => 'Steve', 'active' => true]);
        Account::factory()->create(['display_name' => 'Alex', 'active' => false]);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.online', 1)
            ->assertJsonMissingPath('data.managers_without_two_factor');
    }

    public function test_the_shop_ranks_come_in_shop_order_with_colour_and_holders(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'name' => 'Dragon', 'sort_order' => 1]);
        Rank::factory()->create(['group' => 'caster', 'name' => 'Caster', 'sort_order' => 2, 'color' => '#112233']);
        $this->group('dragon', 'caster');
        $this->groupNode('dragon', 'weight.15');
        $this->groupNode('dragon', 'meta.color.#aabbcc');
        $this->groupNode('caster', 'weight.10');
        foreach (Account::factory()->count(2)->create() as $account) {
            $this->holds($account, 'caster');
        }
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.ranks.in_shop', 2)
            ->assertJsonPath('data.ranks.items', [
                ['group' => 'caster', 'name' => 'Caster', 'color' => '#112233', 'holders' => 2],
                ['group' => 'dragon', 'name' => 'Dragon', 'color' => '#AABBCC', 'holders' => 0],
            ]);
    }

    public function test_holders_total_counts_an_account_with_two_shop_ranks_once(): void
    {
        Rank::factory()->create(['group' => 'caster']);
        Rank::factory()->create(['group' => 'sage']);
        $this->group('caster', 'sage');
        $alice = Account::factory()->create(['display_name' => 'Alice']);
        $this->holds($alice, 'caster');
        $this->holds($alice, 'sage');
        $this->holds(Account::factory()->create(['display_name' => 'Bob']), 'sage');
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.ranks.holders_total', 2);
    }

    public function test_the_newest_five_actions(): void
    {
        $ids = ManagementAction::factory()->count(7)->create()->pluck('id')->all();
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.recent_actions.*.id', array_reverse(array_slice($ids, 2)))
            ->assertJsonStructure(['data' => ['recent_actions' => [['id', 'action', 'manager' => ['name', 'email'], 'target' => ['name', 'type'], 'old_value', 'new_value', 'created_at']]]]);
    }

    public function test_an_unreadable_luckperms_leaves_only_its_own_parts_empty(): void
    {
        Rank::factory()->create(['group' => 'caster', 'name' => 'Caster']);
        // The guard reads LuckPerms through FindManagementPermission, so only the dashboard's own readers fail.
        $this->app->instance(FindGroupHolders::class, new class extends FindGroupHolders
        {
            public function counts(array $groups): array
            {
                throw new RuntimeException('LuckPerms down');
            }

            public function total(array $groups): int
            {
                throw new RuntimeException('LuckPerms down');
            }
        });
        $this->signInAsManager($this->manager);
        Exceptions::fake();

        $this->getJson('/api/management/overview', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.players.total', 1)
            ->assertJsonPath('data.ranks.in_shop', 1)
            ->assertJsonPath('data.ranks.items.0.holders', null)
            ->assertJsonPath('data.ranks.holders_total', null);
        Exceptions::assertReported(RuntimeException::class);
    }
}
