<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\FindShopRanks;
use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * GET /api/management/ranks and /ranks/{rank} (Rangok tool, 2026-11-30): the
 * shop's ranks in the shop's own order, with the LuckPerms weight, for the
 * staff's rank editor.
 */
class ManagementRanksTest extends TestCase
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
            'name' => $group, 'permission' => 'weight.'.$weight, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    public function test_guard_applies(): void
    {
        Rank::factory()->create(['group' => 'dragon']);

        foreach (['/api/management/ranks', '/api/management/ranks/dragon'] as $path) {
            $this->getJson($path, self::FROM_WEBSITE)->assertUnauthorized();
        }

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        foreach (['/api/management/ranks', '/api/management/ranks/dragon'] as $path) {
            $this->getJson($path, self::FROM_WEBSITE)->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
        }
    }

    public function test_lists_every_rank_in_shop_order_with_its_weight(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'sort_order' => 1]);
        Rank::factory()->create(['group' => 'caster', 'sort_order' => 2]);
        $this->weight('dragon', 15);
        $this->weight('caster', 10);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.*.group', ['caster', 'dragon'])
            ->assertJsonPath('data.0.weight', 10)
            ->assertJsonPath('data.1.weight', 15)
            ->assertJsonMissingPath('data.0.sort_order')
            ->assertJsonMissingPath('data.0.id');
    }

    public function test_the_editor_gets_both_colours_and_the_holders(): void
    {
        Rank::factory()->create(['group' => 'caster', 'color' => '#112233']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => 'caster', 'permission' => 'meta.color.#aabbcc', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insertOrIgnore(['name' => 'caster']);
        $accounts = Account::factory()->count(2)->create();
        foreach ([...$accounts->pluck('uuid')->all(), '99999999-9999-9999-9999-999999999999'] as $uuid) {
            PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
                'uuid' => $uuid, 'permission' => 'group.caster', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
            ]);
        }
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.0.own_color', '#112233')
            ->assertJsonPath('data.0.luckperms_color', '#AABBCC')
            ->assertJsonPath('data.0.color', '#112233')
            ->assertJsonPath('data.0.holders', 2);
    }

    public function test_the_weight_is_null_while_luckperms_cannot_be_read(): void
    {
        Exceptions::fake();
        Rank::factory()->create(['group' => 'dragon', 'sort_order' => 2]);
        Rank::factory()->create(['group' => 'caster', 'sort_order' => 1]);
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $ranks = app(FindShopRanks::class)->handle();

        $this->assertSame(['caster', 'dragon'], $ranks->pluck('group')->all());
        $this->assertSame([null, null], $ranks->pluck('weight')->all());
        $this->assertSame([null, null], $ranks->pluck('luckperms_color')->all());
        $this->assertSame([null, null], $ranks->pluck('shown_color')->all());
        $this->assertSame([null, null], $ranks->pluck('holders')->all());
    }

    /**
     * @return array<string, array{string|null, string|null}>
     */
    public static function seasonDays(): array
    {
        return [
            'winter, a Budapest midnight' => ['2026-12-26 23:00:00', '2026-12-26'],
            'summer, a Budapest midnight' => ['2027-07-01 22:00:00', '2027-07-01'],
            'hand-entered, not a midnight' => ['2026-12-27 17:00:00', '2026-12-27'],
            'year-round' => [null, null],
        ];
    }

    #[DataProvider('seasonDays')]
    public function test_the_season_day_is_the_shops_last_day(?string $stored, ?string $day): void
    {
        Rank::factory()->create(['group' => 'dragon', 'season_ends_at' => $stored]);
        $this->signInAsManager($this->manager);

        $response = $this->getJson('/api/management/ranks/dragon', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.season_ends_on', $day);
        if ($stored === null) {
            $response->assertJsonPath('data.season_ends_at', null);
        }

        if ($day !== null && $stored !== '2026-12-27 17:00:00') {
            $this->assertSame($stored, Rank::seasonEnd($day)?->format('Y-m-d H:i:s'));
            $this->assertSame('UTC', Rank::seasonEnd($day)?->getTimezone()->getName());
        }
        $this->assertNull(Rank::seasonEnd(null));
    }

    public function test_shows_one_rank(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'name' => 'Dragon']);
        Rank::factory()->create(['group' => 'caster']);
        $this->weight('dragon', 15);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks/dragon', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.group', 'dragon')
            ->assertJsonPath('data.name', 'Dragon')
            ->assertJsonPath('data.weight', 15)
            ->assertJsonMissingPath('data.id')
            ->assertJsonMissingPath('data.sort_order');
    }

    public function test_an_unknown_group_is_ranks_not_found(): void
    {
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks/ghost', self::FROM_WEBSITE)->assertNotFound()
            ->assertJsonPath('code', 'ranks.not_found')
            ->assertJsonPath('message', 'Nincs ilyen rang.');
    }

    public function test_a_group_outside_the_pattern_is_not_found(): void
    {
        Rank::factory()->create(['group' => 'caster']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks/Caster', self::FROM_WEBSITE)->assertNotFound()
            ->assertJsonPath('code', 'not_found');
    }

    public function test_a_group_with_plus_and_dot_resolves(): void
    {
        Rank::factory()->create(['group' => 'vip+.x-1']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/ranks/vip%2B.x-1', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.group', 'vip+.x-1');
    }
}
