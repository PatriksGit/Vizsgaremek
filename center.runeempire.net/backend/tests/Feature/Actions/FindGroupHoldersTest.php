<?php

namespace Tests\Feature\Actions;

use App\Actions\FindGroupHolders;
use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Who holds a LuckPerms group: a group.X user node with value 1, server and
 * world `global`, no contexts, not expired, X still in luckperms_groups,
 * and only website accounts count (LuckPerms knows every player who joined).
 */
class FindGroupHoldersTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const NOW = '2026-12-01 12:00:00';

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse(self::NOW, 'UTC'));
    }

    private function account(string $name): Account
    {
        return Account::factory()->create(['display_name' => $name]);
    }

    private function group(string ...$names): void
    {
        foreach ($names as $name) {
            PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);
        }
    }

    /**
     * A group.<group> node on the account (or on a bare uuid): value 1,
     * global, permanent and context-free unless overridden.
     *
     * @param  array<string, mixed>  $overrides
     */
    private function node(Account|string $who, string $group, array $overrides = []): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert($overrides + [
            'uuid' => $who instanceof Account ? $who->uuid : $who,
            'permission' => "group.{$group}",
            'value' => 1,
            'server' => 'global',
            'world' => 'global',
            'expiry' => 0,
            'contexts' => '{}',
        ]);
    }

    private function holders(): FindGroupHolders
    {
        return app(FindGroupHolders::class);
    }

    /**
     * The names of the accounts constrain() leaves in an Account query.
     *
     * @return list<string>
     */
    private function constrained(string $group): array
    {
        $accounts = Account::query();
        $this->holders()->constrain($accounts, $group);

        return $accounts->orderBy('display_name')->pluck('display_name')->all();
    }

    /** @return array<string, array{string, array<string, mixed>, bool}> */
    public static function holdings(): array
    {
        $now = CarbonImmutable::parse(self::NOW, 'UTC')->getTimestamp();

        return [
            'permanent' => ['caster', [], true],
            'temporary, not run out' => ['caster', ['expiry' => $now + 60], true],
            'expired' => ['caster', ['expiry' => $now - 60], false],
            'false node' => ['caster', ['value' => 0], false],
            'bound to a server' => ['caster', ['server' => 'survival'], false],
            'bound to a world' => ['caster', ['world' => 'nether'], false],
            'bound to a context' => ['caster', ['contexts' => '{"gamemode":["creative"]}'], false],
            'deleted group' => ['ghost', [], false],
        ];
    }

    /** @param array<string, mixed> $overrides */
    #[DataProvider('holdings')]
    public function test_what_counts_as_holding(string $group, array $overrides, bool $held): void
    {
        $this->group('caster');
        $this->node($this->account('Alice'), $group, $overrides);

        $this->assertSame([$group => $held ? 1 : 0], $this->holders()->counts([$group]));
        $this->assertSame($held ? 1 : 0, $this->holders()->total([$group]));
        $this->assertSame($held ? ['Alice'] : [], $this->constrained($group));
    }

    public function test_a_luckperms_player_without_an_account_is_not_counted(): void
    {
        $this->group('caster');
        $this->node(Account::offlineUuid('NoWebsite'), 'caster');

        $this->assertSame(['caster' => 0], $this->holders()->counts(['caster']));
    }

    public function test_two_rows_of_one_group_count_once(): void
    {
        $this->group('caster');
        $alice = $this->account('Alice');
        $this->node($alice, 'caster');
        $this->node($alice, 'caster', ['expiry' => now()->getTimestamp() + 3600]);

        $this->assertSame(['caster' => 1], $this->holders()->counts(['caster']));
        $this->assertSame(1, $this->holders()->total(['caster']));
    }

    public function test_total_counts_an_account_with_two_groups_once(): void
    {
        $this->group('caster', 'sage');
        $alice = $this->account('Alice');
        $this->node($alice, 'caster');
        $this->node($alice, 'sage');
        $this->node($this->account('Bob'), 'sage');

        $this->assertSame(2, $this->holders()->total(['caster', 'sage']));
    }

    public function test_counts_names_every_asked_group(): void
    {
        $this->group('caster', 'sage');
        $this->node($this->account('Alice'), 'caster');
        $this->node($this->account('Bob'), 'caster');

        $this->assertSame(['caster' => 2, 'sage' => 0], $this->holders()->counts(['caster', 'sage']));
    }

    public function test_total_of_no_groups_asks_nothing(): void
    {
        $this->logAuthQueries();

        $this->assertSame(0, $this->holders()->total([]));
        $this->assertSame([], DB::connection('global')->getQueryLog());
    }

    public function test_default_means_no_other_group(): void
    {
        $this->group('default', 'caster');
        $this->account('Alice');
        $this->node($this->account('Bob'), 'default');
        $carol = $this->account('Carol');
        $this->node($carol, 'default');
        $this->node($carol, 'caster');
        $this->node($this->account('Dave'), 'caster', ['expiry' => now()->getTimestamp() - 60]);
        $this->node($this->account('Erin'), 'ghost');

        $this->assertSame(['Alice', 'Bob', 'Dave', 'Erin'], $this->constrained('default'));
    }

    public function test_held_groups_lists_each_held_group_once_without_default(): void
    {
        $this->group('default', 'sage', 'caster', 'mage', 'unused');
        $alice = $this->account('Alice');
        $this->node($alice, 'default');
        $this->node($alice, 'sage');
        $bob = $this->account('Bob');
        $this->node($bob, 'sage');
        $this->node($bob, 'caster');
        $this->node($bob, 'ghost');
        // Only a LuckPerms player without a website account holds mage.
        $this->node(Account::offlineUuid('NoWebsite'), 'mage');

        $this->assertSame(['caster', 'sage'], $this->holders()->heldGroups());
    }
}
