<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\FindManagementPlayerDetails;
use App\Models\Account;
use App\Models\AccountCountry;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * GET /api/management/players/{name} (2026-11-26): an account's private
 * details for the staff dialog, with its rank, runes, punishments and same-IP accounts.
 */
class ManagementPlayerDetailsTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    private function weight(string $group, int $weight): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $group, 'permission' => "weight.{$weight}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    private function holds(Account $player, string $group, int $expiry = 0): void
    {
        PluginDatabase::table('luckperms', 'luckperms_groups')->insertOrIgnore(['name' => $group]);
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $player->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => $expiry, 'contexts' => '{}',
        ]);
    }

    private function details(string $name): TestResponse
    {
        return $this->getJson('/api/management/players/'.$name, self::FROM_WEBSITE);
    }

    public function test_guard_applies(): void
    {
        $this->details('Boss')->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->details('Boss')->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
    }

    public function test_shows_private_details(): void
    {
        $player = Account::factory()->create([
            'display_name' => 'Steve', 'email' => 'steve@example.com', 'registered_ip' => '1.2.3.4', 'last_ip' => '5.6.7.8',
            'last_login_at' => '2026-11-25 18:30:00', 'twofa_enabled' => true, 'active' => true,
        ]);
        DB::connection('global')->table('account_locks')->insert(['uuid' => $player->uuid, 'reason' => 'Csalás', 'locked_by' => 'Mod1', 'locked_at' => '2026-11-20 10:00:00']);
        $this->signInAsManager($this->manager);

        $this->details('steve')->assertOk()->assertJson(['data' => [
            'name' => 'Steve',
            'uuid' => $player->uuid,
            'email' => 'steve@example.com',
            'registered_ip' => '1.2.3.4',
            'last_login_at' => '2026-11-25T18:30:00Z',
            'last_ip' => '5.6.7.8',
            'two_factor_enabled' => true,
            'locked' => true,
            'lock' => ['reason' => 'Csalás', 'locked_by' => 'Mod1', 'locked_at' => '2026-11-20T10:00:00Z'],
            'protected' => false,
            'online' => true,
            'rank' => ['group' => 'default', 'name' => 'Játékos', 'expires_at' => null, 'color' => null],
            'shop_rank' => null,
            'runes' => 0,
            'punishments' => [],
            'same_ip_accounts' => [],
            'unavailable' => [],
        ]])->assertJsonMissingPath('data.recent_actions')->assertJsonPath('data.registered_at', $player->fresh()->created_at->toIso8601ZuluString());
    }

    public function test_the_player_details_carry_no_country(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        AccountCountry::query()->insert(['account_id' => $player->id, 'country' => 'HU']);
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonMissingPath('data.country');
    }

    public function test_details_of_a_bare_account(): void
    {
        Account::factory()->create(['display_name' => 'Fresh', 'email' => null]);
        $this->signInAsManager($this->manager);

        $response = $this->details('Fresh')->assertOk();

        foreach (['email', 'registered_ip', 'last_login_at', 'last_ip', 'lock'] as $key) {
            $this->assertArrayHasKey($key, $response->json('data'));
            $this->assertNull($response->json('data.'.$key), $key);
        }
        $response->assertJsonPath('data.two_factor_enabled', false)->assertJsonPath('data.locked', false)
            ->assertJsonPath('data.shop_rank', null)->assertJsonPath('data.runes', 0)->assertJsonPath('data.punishments', [])
            ->assertJsonPath('data.same_ip_accounts', [])->assertJsonPath('data.unavailable', [])->assertJsonMissingPath('data.recent_actions');
    }

    public function test_online_follows_accounts_active(): void
    {
        Account::factory()->create(['display_name' => 'Steve', 'active' => true]);
        Account::factory()->create(['display_name' => 'Alex', 'active' => false]);
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonPath('data.online', true);
        $this->details('Alex')->assertOk()->assertJsonPath('data.online', false);
    }

    public function test_rank_is_the_highest_group_and_shop_rank_the_highest_shop_rank(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->create(['group' => 'caster', 'name' => 'Varázsló']);
        Rank::factory()->create(['group' => 'sage', 'name' => 'Bölcs', 'color' => '#AA00BB']);
        $this->weight('admin', 90);
        $this->weight('caster', 10);
        $this->weight('sage', 12);
        $this->holds($player, 'admin');
        $this->holds($player, 'caster', CarbonImmutable::now()->addDays(20)->getTimestamp());
        $this->holds($player, 'sage');
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()
            ->assertJsonPath('data.rank.group', 'admin')
            ->assertJsonPath('data.shop_rank', ['group' => 'sage', 'name' => 'Bölcs', 'color' => '#AA00BB', 'expires_at' => null])
            ->assertJsonPath('data.unavailable', []);
    }

    public function test_the_rank_shows_a_shop_ranks_own_colour(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->create(['group' => 'sage', 'color' => '#AA00BB']);
        $this->holds($player, 'sage');
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonPath('data.rank.color', '#AA00BB');
    }

    public function test_shop_rank_is_null_without_one(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->create(['group' => 'sage']);
        $this->holds($player, 'builder');
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonPath('data.shop_rank', null)->assertJsonPath('data.rank.group', 'builder');
    }

    public function test_runes_come_from_runepoints(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        Account::factory()->create(['display_name' => 'Alex']);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $player->uuid, 'name' => null, 'points' => 1250]);
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonPath('data.runes', 1250);
        $this->details('Alex')->assertOk()->assertJsonPath('data.runes', 0);
    }

    public function test_same_ip_accounts_match_either_ip_and_leave_the_account_itself_out(): void
    {
        Account::factory()->create(['display_name' => 'Xena', 'last_ip' => '9.9.9.9', 'registered_ip' => null]);
        Account::factory()->create(['display_name' => 'Yara', 'last_ip' => null, 'registered_ip' => '9.9.9.9']);
        Account::factory()->create(['display_name' => 'Zed', 'last_ip' => '8.8.8.8', 'registered_ip' => null]);
        $this->signInAsManager($this->manager);

        $this->assertSame([['name' => 'Yara']], $this->details('Xena')->assertOk()->json('data.same_ip_accounts'));
        $this->assertSame([['name' => 'Xena']], $this->details('Yara')->assertOk()->json('data.same_ip_accounts'));
        $this->assertSame([], $this->details('Zed')->assertOk()->json('data.same_ip_accounts'));
    }

    public function test_a_never_joined_account_has_no_same_ip_accounts(): void
    {
        Account::factory()->create(['display_name' => 'Ghost1', 'last_ip' => null, 'registered_ip' => null]);
        Account::factory()->create(['display_name' => 'Ghost2', 'last_ip' => null, 'registered_ip' => null]);
        $this->signInAsManager($this->manager);

        $this->assertSame([], $this->details('Ghost1')->assertOk()->json('data.same_ip_accounts'));
        $this->assertSame([], $this->details('Ghost2')->assertOk()->json('data.same_ip_accounts'));
    }

    public function test_punishments_are_listed(): void
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        PluginDatabase::table('litebans', 'litebans_bans')->insert([
            'uuid' => $player->uuid, 'ip' => '#offline#', 'reason' => 'Csalás', 'banned_by_uuid' => 'aaaaaaaa-0000-0000-0000-000000000000',
            'banned_by_name' => 'Mod1', 'time' => CarbonImmutable::parse('2026-11-20 10:00:00', 'UTC')->getTimestampMs(), 'until' => 0,
            'silent' => 0, 'ipban' => 0, 'active' => 1,
        ]);
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonPath('data.punishments', [[
            'kind' => 'ban', 'active' => true, 'reason' => 'Csalás', 'issued_by' => 'Mod1',
            'issued_at' => '2026-11-20T10:00:00+00:00', 'until' => null,
        ]]);
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function unreadablePlugins(): array
    {
        return [
            'runepoints' => ['runepoints', 'runes'],
            'litebans' => ['litebans', 'punishments'],
        ];
    }

    #[DataProvider('unreadablePlugins')]
    public function test_an_unreadable_plugin_leaves_only_its_part_out(string $plugin, string $part): void
    {
        Exceptions::fake();
        $player = Account::factory()->create(['display_name' => 'Steve']);
        config(['database.plugins.'.$plugin => 'center_missing_test']);

        $details = app(FindManagementPlayerDetails::class)->handle($player);

        $this->assertNull($details[$part]);
        $this->assertSame([$part], $details['unavailable']);
        $this->assertSame('default', $details['rank']['group']);
        $this->assertFalse($details['protected']);
    }

    public function test_unknown_player_is_404(): void
    {
        $this->signInAsManager($this->manager);

        $this->details('Nobody')->assertNotFound()->assertJsonPath('code', 'players.not_found');
    }

    public function test_manager_account_is_protected(): void
    {
        $this->signInAsManager($this->manager);

        $this->details('Boss')->assertOk()->assertJsonPath('data.protected', true);
    }

    public function test_player_search_resource_is_unchanged(): void
    {
        Account::factory()->create(['display_name' => 'Steve', 'last_ip' => '5.6.7.8']);

        $this->actingAs($this->manager, 'web')->getJson('/api/players?q=ste', self::FROM_WEBSITE)
            ->assertOk()->assertExactJson(['data' => [['name' => 'Steve']], 'meta' => ['more' => 0]]);
    }

    public function test_at_most_20_same_ip_accounts_are_listed(): void
    {
        Account::factory()->create(['display_name' => 'Steve', 'last_ip' => '9.9.9.9']);
        Account::factory()->count(21)->create(['last_ip' => '9.9.9.9']);
        $this->signInAsManager($this->manager);

        $this->details('Steve')->assertOk()->assertJsonCount(20, 'data.same_ip_accounts');
    }
}
