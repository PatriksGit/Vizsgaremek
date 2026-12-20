<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\FindGroupHolders;
use App\Actions\FindRank;
use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * GET /api/management/players (2026-12-01): the players table. Every account
 * by name, 25 a page, narrowed by a search text (the start of a name, a last
 * IP or an e-mail) and the Rang, 2FA and Állapot filters; the e-mail only
 * masked, the rank tag in its colour.
 */
class ManagementPlayersTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        // In every unfiltered list: no group, 2FA off, not locked.
        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss', 'email' => 'boss@example.com']);
    }

    /**
     * @param  array<string, string|int>  $query
     */
    private function players(array $query = []): TestResponse
    {
        return $this->getJson('/api/management/players?'.http_build_query($query), self::FROM_WEBSITE);
    }

    /**
     * The names of the listed rows, in their order.
     *
     * @param  array<string, string|int>  $query
     * @return list<string>
     */
    private function names(array $query = []): array
    {
        return $this->players($query)->assertOk()->json('data.*.name');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function account(string $name, array $attributes = []): Account
    {
        return Account::factory()->create(['display_name' => $name, 'email' => null, ...$attributes]);
    }

    /**
     * A LuckPerms group with its weight.
     */
    private function group(string $name, int $weight): void
    {
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $name, 'permission' => "weight.{$weight}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    /**
     * A group's LuckPerms colour (`/lp group <group> meta set color <hex>`).
     */
    private function groupColor(string $group, string $hex): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $group, 'permission' => "meta.color.{$hex}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    /**
     * Gives the account the group, global and permanent.
     */
    private function give(Account $account, string $group): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $account->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    public function test_guard_applies(): void
    {
        $this->players()->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->players()->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
    }

    public function test_lists_everyone_by_name_25_a_page_with_the_total(): void
    {
        foreach (range(1, 30) as $i) {
            $this->account(sprintf('Player%02d', $i));
        }
        $this->signInAsManager($this->manager);

        $expected = ['Boss', ...array_map(fn (int $i): string => sprintf('Player%02d', $i), range(1, 24))];
        $this->players()->assertOk()
            ->assertJsonPath('data.*.name', $expected)
            ->assertJsonPath('meta.page', 1)
            ->assertJsonPath('meta.per_page', 25)
            ->assertJsonPath('meta.total', 31);
    }

    public function test_the_second_page_holds_the_rest(): void
    {
        foreach (range(1, 30) as $i) {
            $this->account(sprintf('Player%02d', $i));
        }
        $this->signInAsManager($this->manager);

        $this->players(['oldal' => 2])->assertOk()
            ->assertJsonPath('data.*.name', array_map(fn (int $i): string => sprintf('Player%02d', $i), range(25, 30)))
            ->assertJsonPath('meta.page', 2)
            ->assertJsonPath('meta.total', 31);
    }

    public function test_a_page_past_the_end_is_empty_with_the_total(): void
    {
        $this->account('Steve');
        $this->signInAsManager($this->manager);

        $this->players(['oldal' => 99])->assertOk()
            ->assertJsonPath('data', [])
            ->assertJsonPath('meta.page', 99)
            ->assertJsonPath('meta.total', 2);
    }

    public function test_a_bad_page_is_422(): void
    {
        $this->signInAsManager($this->manager);

        foreach (['0', 'abc', '1.5', '100001'] as $page) {
            $this->players(['oldal' => $page])->assertUnprocessable()->assertJsonValidationErrors('oldal');
        }
    }

    public function test_q_matches_a_name_start(): void
    {
        $this->account('Steve_02');
        $this->account('Steve_01');
        $this->account('Alex');
        $this->signInAsManager($this->manager);

        $this->assertSame(['Steve_01', 'Steve_02'], $this->names(['q' => 'ste']));
    }

    public function test_q_matches_a_normalised_email_start(): void
    {
        $this->account('Pista', ['email' => 'claudeteszt@example.com']);
        $this->account('Other', ['email' => 'other@example.com']);
        $this->signInAsManager($this->manager);

        $this->assertSame(['Pista'], $this->names(['q' => ' ClaudeT ']));
    }

    public function test_q_matches_a_last_ip_start_only(): void
    {
        $this->account('Joined', ['last_ip' => '85.66.1.2', 'registered_ip' => '1.1.1.1']);
        $this->account('Moved', ['last_ip' => '10.0.0.1', 'registered_ip' => '85.66.1.3']);
        $this->signInAsManager($this->manager);

        $this->assertSame(['Joined'], $this->names(['q' => '85.66.']));
    }

    public function test_q_tries_every_kind_it_is_valid_for(): void
    {
        $this->account('ab12x');
        $this->account('ByIp', ['last_ip' => 'ab12::1']);
        $this->account('ByMail', ['email' => 'ab12@example.com']);
        $this->account('Nobody', ['last_ip' => '10.0.0.1', 'email' => 'nobody@example.com']);
        $this->signInAsManager($this->manager);

        $this->assertSame(['ab12x', 'ByIp', 'ByMail'], $this->names(['q' => 'ab12']));
    }

    public function test_wildcards_are_escaped(): void
    {
        $this->account('a_b1');
        $this->account('axb1');
        $this->signInAsManager($this->manager);

        $this->assertSame(['a_b1'], $this->names(['q' => 'a_b']));
        $this->assertSame([], $this->names(['q' => '%%']));
    }

    public function test_a_non_ascii_or_one_letter_q_is_422(): void
    {
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'pátrik'])->assertUnprocessable()->assertJsonValidationErrors('q');
        $this->players(['q' => 'a'])->assertUnprocessable()->assertJsonValidationErrors('q');
    }

    /**
     * Review 2026-11-30, A2-4 again: a parameter sent as a list is a 422, not a 500.
     */
    public function test_a_q_sent_as_a_list_is_422(): void
    {
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/players?q[]=ste', self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors('q');
    }

    /**
     * The frontend always sends every parameter; an empty one means "no filter".
     */
    public function test_empty_parameters_mean_no_filter(): void
    {
        $this->account('Steve');
        $this->signInAsManager($this->manager);

        $empty = ['q' => '', 'rang' => '', '2fa' => '', 'allapot' => '', 'oldal' => ''];
        $this->assertSame(['Boss', 'Steve'], $this->names($empty));
        $this->players($empty)->assertJsonPath('meta.page', 1);
    }

    /** @return array<string, array{array<string, string>, list<string>}> */
    public static function filters(): array
    {
        return [
            'a rank' => [['rang' => 'caster'], ['Caster1']],
            'Játékos: no group' => [['rang' => 'default'], ['Boss', 'Locked', 'Online', 'Plain', 'TwoFa']],
            '2FA on' => [['2fa' => 'be'], ['TwoFa']],
            '2FA off' => [['2fa' => 'ki'], ['Boss', 'Caster1', 'Locked', 'Online', 'Plain']],
            'locked' => [['allapot' => 'zarolva'], ['Locked']],
            'online' => [['allapot' => 'online'], ['Online']],
            'offline' => [['allapot' => 'offline'], ['Boss', 'Caster1', 'Locked', 'Plain', 'TwoFa']],
        ];
    }

    /**
     * @param  array<string, string>  $query
     * @param  list<string>  $expected
     */
    #[DataProvider('filters')]
    public function test_each_filter(array $query, array $expected): void
    {
        $this->group('caster', 10);
        $this->give($this->account('Caster1'), 'caster');
        $this->account('Plain');
        $this->account('Online', ['active' => true]);
        $this->blockAccount($this->account('TwoFa'), ['twofa_enabled' => true]);
        $this->blockAccount($this->account('Locked'), ['locked' => true]);
        $this->signInAsManager($this->manager);

        $this->assertSame($expected, $this->names($query));
    }

    /**
     * The search's OR-ed kinds stay one group: Steve2's name start alone must
     * not let it past the 2FA filter.
     */
    public function test_filters_combine_with_the_search(): void
    {
        $this->blockAccount($this->account('Steve1', ['email' => 'steve1@example.com']), ['twofa_enabled' => true]);
        $this->account('Steve2', ['email' => 'steve2@example.com']);
        $this->blockAccount($this->account('Alex', ['email' => 'alex@example.com']), ['twofa_enabled' => true]);
        $this->signInAsManager($this->manager);

        $this->assertSame(['Steve1'], $this->names(['q' => 'ste', '2fa' => 'be']));
        $this->assertSame(['Steve2'], $this->names(['q' => 'ste', '2fa' => 'ki', 'allapot' => 'offline', 'rang' => 'default']));
    }

    public function test_an_unknown_filter_value_is_422(): void
    {
        $this->signInAsManager($this->manager);

        $this->players(['rang' => 'Bad Group!'])->assertUnprocessable()->assertJsonValidationErrors('rang');
        $this->players(['rang' => str_repeat('a', 65)])->assertUnprocessable()->assertJsonValidationErrors('rang');
        $this->players(['2fa' => 'igen'])->assertUnprocessable()->assertJsonValidationErrors('2fa');
        $this->players(['allapot' => 'torolve'])->assertUnprocessable()->assertJsonValidationErrors('allapot');
        // The old value of the locked-or-not filter is gone: online / offline replaced it.
        $this->players(['allapot' => 'aktiv'])->assertUnprocessable()->assertJsonValidationErrors('allapot');
    }

    public function test_the_email_is_masked_and_the_full_address_never_leaves(): void
    {
        $this->account('ClaudeTeszt', ['email' => 'claudeteszt@example.com']);
        $this->account('Clnomail');
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'cl'])->assertOk()
            ->assertDontSee('claudeteszt@example.com')
            ->assertJsonPath('data.0.email', 'cl•••••@example.com')
            ->assertJsonPath('data.1.name', 'Clnomail')
            ->assertJsonPath('data.1.email', null);
    }

    /**
     * The whole row once, on a locked 2FA account: nothing more leaves (no IP,
     * no expiry), and every field is filled from its own column.
     */
    public function test_a_row_holds_exactly_the_table_columns(): void
    {
        $this->group('caster', 10);
        $player = $this->account('Steve', ['email' => 'steve@example.com', 'last_ip' => '85.66.1.2', 'registered_ip' => '85.66.1.3', 'active' => true]);
        DB::connection('global')->table('accounts')->where('id', $player->id)->update([
            'created_at' => '2026-11-20 13:00:00',
            'last_login_at' => '2026-11-30 08:15:00',
        ]);
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $player->uuid, 'permission' => 'group.caster', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => now()->addDay()->getTimestamp(), 'contexts' => '{}',
        ]);
        $this->blockAccount($player, ['twofa_enabled' => true, 'locked' => true]);
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'steve'])->assertOk()->assertExactJson([
            'data' => [[
                'name' => 'Steve',
                'email' => 'st•••••@example.com',
                'rank' => ['group' => 'caster', 'name' => 'Caster', 'color' => null],
                'two_factor_enabled' => true,
                'locked' => true,
                'online' => true,
                'last_login_at' => '2026-11-30T08:15:00Z',
                // MySQL's own clock is Budapest time (DB_GLOBAL_CLOCK_TIMEZONE): 13:00 there is 12:00 UTC.
                'registered_at' => '2026-11-20T12:00:00Z',
            ]],
            'meta' => ['page' => 1, 'per_page' => 25, 'total' => 1, 'ranks' => [['group' => 'caster', 'name' => 'Caster']]],
        ]);
    }

    public function test_the_rank_tag_is_the_highest_group(): void
    {
        $this->group('caster', 10);
        $this->group('admin', 90);
        $this->groupColor('admin', '#e5675a');
        $player = $this->account('Steve');
        $this->give($player, 'caster');
        $this->give($player, 'admin');
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'steve'])->assertOk()
            ->assertJsonPath('data.0.rank', ['group' => 'admin', 'name' => 'Admin', 'color' => '#E5675A']);
    }

    public function test_a_player_without_a_group_is_jatekos(): void
    {
        $this->account('Steve');
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'steve'])->assertOk()
            ->assertJsonPath('data.0.rank', ['group' => 'default', 'name' => 'Játékos', 'color' => null]);
    }

    public function test_a_shop_ranks_own_colour_shows_on_the_tag(): void
    {
        $this->group('caster', 10);
        $this->groupColor('caster', '#e5675a');
        Rank::factory()->create(['group' => 'caster', 'color' => '#112233']);
        $this->give($this->account('Steve'), 'caster');
        $this->signInAsManager($this->manager);

        $this->players(['q' => 'steve'])->assertOk()
            ->assertJsonPath('data.0.rank', ['group' => 'caster', 'name' => 'Caster', 'color' => '#112233']);
    }

    /**
     * The Rang filter's options: the groups some account holds, by name;
     * `default` is the frontend's fixed "Játékos" option, a group nobody holds is left out.
     */
    public function test_the_filter_options_are_the_held_groups(): void
    {
        $this->group('caster', 10);
        $this->group('admin', 90);
        $this->group('sage', 12);
        $this->group('default', 0);
        $player = $this->account('Steve');
        $this->give($player, 'caster');
        $this->give($player, 'default');
        $this->give($this->account('Alex'), 'admin');
        $this->signInAsManager($this->manager);

        $this->players()->assertOk()->assertJsonPath('meta.ranks', [
            ['group' => 'admin', 'name' => 'Admin'],
            ['group' => 'caster', 'name' => 'Caster'],
        ]);
    }

    /**
     * The ranks are not essential: when LuckPerms cannot be read for them (the
     * error is still reported) the rows come without a rank tag and the Rang
     * filter without options. (The guard reads LuckPerms too, so the failure is
     * injected by swapping the readers.)
     */
    public function test_an_unreadable_luckperms_leaves_the_ranks_out(): void
    {
        $this->account('Steve');
        $this->signInAsManager($this->manager);
        $this->app->instance(FindRank::class, new class extends FindRank
        {
            public function forPlayers(array $uuids): array
            {
                throw new RuntimeException('LuckPerms is down');
            }
        });
        $this->app->instance(FindGroupHolders::class, new class extends FindGroupHolders
        {
            public function heldGroups(): array
            {
                throw new RuntimeException('LuckPerms is down');
            }
        });

        $this->players()->assertOk()
            ->assertJsonPath('data.*.rank', [null, null])
            ->assertJsonPath('meta.ranks', []);
    }

    public function test_the_search_limiter_applies(): void
    {
        $this->signInAsManager($this->manager);

        for ($i = 0; $i < 60; $i++) {
            $this->players(['q' => 'ste'])->assertOk();
        }

        $this->players(['q' => 'ste'])->assertTooManyRequests()->assertJsonPath('code', 'too_many_requests');
    }
}
