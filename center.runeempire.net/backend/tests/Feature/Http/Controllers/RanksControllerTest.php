<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Rank;
use App\Support\PluginDatabase;
use Database\Seeders\RankSeeder;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The rank shop's ranks come from the database (owner, 2026-11-16), so a later
 * management section can edit them without opening files.
 */
class RanksControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_lists_the_ranks_in_shop_order_for_anyone(): void
    {
        Rank::factory()->create(['group' => 'mage', 'name' => 'Mage', 'sort_order' => 2]);
        Rank::factory()->withPrices([30 => 2000, 90 => 5200])->create([
            'group' => 'dragon',
            'name' => 'Dragon',
            'details' => "## Globális\n- Repülés",
            'gif_url' => '/ranks/dragon.gif',
            'prefix_url' => '/rank_icons/dragon.png',
            'season_ends_at' => '2026-12-26 23:00:00',
            'sort_order' => 1,
        ]);

        $this->getJson('/api/ranks')
            ->assertOk()
            ->assertJsonMissingPath('data.0.weight')
            ->assertExactJson(['data' => [
                [
                    'group' => 'dragon',
                    'name' => 'Dragon',
                    'details' => "## Globális\n- Repülés",
                    'gif_url' => '/ranks/dragon.gif',
                    'prefix_url' => '/rank_icons/dragon.png',
                    'prices' => [['days' => 30, 'runes' => 2000], ['days' => 90, 'runes' => 5200]],
                    'season_ends_at' => '2026-12-26T23:00:00Z',
                    'color' => null,
                ],
                [
                    'group' => 'mage',
                    'name' => 'Mage',
                    'details' => Rank::query()->where('group', 'mage')->value('details'),
                    'gif_url' => null,
                    'prefix_url' => null,
                    'prices' => [['days' => 30, 'runes' => 1000], ['days' => 90, 'runes' => 2600]],
                    'season_ends_at' => null,
                    'color' => null,
                ],
            ]]);
    }

    /**
     * Each rank answers its own durations (2026-12-04), shortest first,
     * whatever order they were stored in.
     */
    public function test_a_rank_answers_exactly_its_own_durations_shortest_first(): void
    {
        Rank::factory()->withPrices([365 => 9000, 7 => 100])->create(['group' => 'dragon']);

        $this->getJson('/api/ranks')->assertOk()
            ->assertJsonPath('data.0.prices', [['days' => 7, 'runes' => 100], ['days' => 365, 'runes' => 9000]]);
    }

    /** The prices are eager-loaded: one rank_prices query for the whole shop, not one per rank. */
    public function test_the_prices_are_read_in_one_query(): void
    {
        Rank::factory()->count(3)->create();
        $queries = 0;
        DB::listen(function (QueryExecuted $query) use (&$queries): void {
            if (str_contains($query->sql, 'rank_prices')) {
                $queries++;
            }
        });

        $this->getJson('/api/ranks')->assertOk()->assertJsonCount(3, 'data');

        $this->assertSame(1, $queries);
    }

    /**
     * The rank's colour is the one set in game with `/lp group <group> meta set
     * color` (the same as the stats show), so the shop can show it on the card.
     */
    public function test_each_rank_carries_its_in_game_colour(): void
    {
        Rank::factory()->create(['group' => 'dragon']);
        Rank::factory()->create(['group' => 'mage']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            ['name' => 'dragon', 'permission' => 'meta.color.#e5675a', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'],
            // Only a global colour counts, as for the stats.
            ['name' => 'mage', 'permission' => 'meta.color.#5FBF7A', 'value' => 1, 'server' => 'survival', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'],
        ]);

        $this->getJson('/api/ranks')
            ->assertOk()
            ->assertJsonPath('data.0.color', '#E5675A')
            ->assertJsonPath('data.1.color', null);
    }

    private function luckPermsColour(string $group, string $value): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $group, 'permission' => 'meta.color.'.$value, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    public function test_an_own_colour_wins_over_luckperms(): void
    {
        Rank::factory()->create(['group' => 'caster', 'color' => '#112233']);
        $this->luckPermsColour('caster', '#aabbcc');

        $this->getJson('/api/ranks')->assertOk()
            ->assertJsonPath('data.0.color', '#112233')
            ->assertJsonMissingPath('data.0.own_color')
            ->assertJsonMissingPath('data.0.luckperms_color')
            ->assertJsonMissingPath('data.0.holders');
    }

    public function test_without_an_own_colour_the_luckperms_colour_shows(): void
    {
        Rank::factory()->create(['group' => 'caster']);
        $this->luckPermsColour('caster', '#aabbcc');

        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.0.color', '#AABBCC');
    }

    public function test_without_either_the_colour_is_null(): void
    {
        Rank::factory()->create(['group' => 'caster']);

        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.0.color', null);
    }

    public function test_a_saved_own_colour_shows_at_once(): void
    {
        $rank = Rank::factory()->create(['group' => 'caster']);
        $this->luckPermsColour('caster', '#aabbcc');
        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', '#AABBCC');

        $rank->forceFill(['color' => '#112233'])->save();

        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', '#112233');
    }

    /**
     * Review 2026-11-30, A3-1: a colour set in another context only
     * (`... meta set color #FF0000 gamemode=creative`) is not the shop's either.
     */
    public function test_a_colour_set_in_another_context_only_is_not_the_shops(): void
    {
        Rank::factory()->create(['group' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => 'dragon', 'permission' => 'meta.color.#FF0000', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{"gamemode":["creative"]}',
        ]);

        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.0.color', null);
    }

    /**
     * The shop does not need LuckPerms to sell: when it cannot be read (down, or
     * the website's user not granted it yet) the ranks come without colours.
     */
    /**
     * Review 2026-11-17, B1: the endpoint is public, and LuckPerms lives on the
     * game servers' shared database, so its colours are read at most once a
     * minute, however many requests come.
     */
    public function test_a_second_request_within_the_minute_does_not_ask_luckperms_again(): void
    {
        Rank::factory()->create(['group' => 'dragon']);
        $queries = 0;
        DB::listen(function (QueryExecuted $query) use (&$queries): void {
            if (str_contains($query->sql, 'luckperms_group_permissions')) {
                $queries++;
            }
        });

        $this->getJson('/api/ranks')->assertOk();
        $this->getJson('/api/ranks')->assertOk();
        $this->assertSame(1, $queries);

        $this->travel(61)->seconds();
        $this->getJson('/api/ranks')->assertOk();
        $this->assertSame(2, $queries);
    }

    /**
     * Review 2026-11-17, B1: a failed read is kept for 15 s too (like the Discord
     * widget's), so an outage does not send every request to a database that
     * takes 5 s to time out; the colours come back once that window passed.
     */
    public function test_after_luckperms_fails_the_colours_come_back_once_the_failure_window_passed(): void
    {
        Rank::factory()->create(['group' => 'dragon']);
        $database = config('database.plugins.luckperms');
        config(['database.plugins.luckperms' => 'center_missing_test']);
        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.0.color', null);

        config(['database.plugins.luckperms' => $database]);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => 'dragon', 'permission' => 'meta.color.#E5675A', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', null);

        $this->travel(16)->seconds();
        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', '#E5675A');
    }

    public function test_the_ranks_still_come_when_luckperms_cannot_be_read(): void
    {
        Rank::factory()->create(['group' => 'dragon']);
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $this->getJson('/api/ranks')
            ->assertOk()
            ->assertJsonPath('data.0.group', 'dragon')
            ->assertJsonPath('data.0.color', null);
    }

    /**
     * The shop's order is the ranks' LuckPerms weight, the lightest first
     * (owner, 2026-11-17), so it follows the game when a weight changes; a rank
     * without a weight comes after them, and sort_order breaks ties.
     */
    public function test_the_ranks_come_by_luckperms_weight_the_lightest_first(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'sort_order' => 1]);
        Rank::factory()->create(['group' => 'caster', 'sort_order' => 2]);
        Rank::factory()->create(['group' => 'noweight', 'sort_order' => 0]);
        Rank::factory()->create(['group' => 'sage', 'sort_order' => 3]);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            ['name' => 'dragon', 'permission' => 'weight.15', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'],
            ['name' => 'caster', 'permission' => 'weight.10', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'],
            ['name' => 'sage', 'permission' => 'weight.12', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'],
        ]);

        $this->getJson('/api/ranks')
            ->assertOk()
            ->assertJsonPath('data.*.group', ['caster', 'sage', 'dragon', 'noweight']);
    }

    /** Without LuckPerms the shop still has an order: the ranks' own sort_order. */
    public function test_without_luckperms_the_ranks_come_by_their_sort_order(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'sort_order' => 2]);
        Rank::factory()->create(['group' => 'caster', 'sort_order' => 1]);
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $this->getJson('/api/ranks')
            ->assertOk()
            ->assertJsonPath('data.*.group', ['caster', 'dragon']);
    }

    public function test_an_empty_shop_is_an_empty_list(): void
    {
        $this->getJson('/api/ranks')->assertOk()->assertExactJson(['data' => []]);
    }

    public function test_a_group_can_be_sold_only_once(): void
    {
        Rank::factory()->create(['group' => 'dragon']);

        $this->expectException(UniqueConstraintViolationException::class);
        Rank::factory()->create(['group' => 'dragon']);
    }

    /**
     * The shop's ranks (owner, 2026-11-17): the network's five buyable groups,
     * their sort_order following the LuckPerms weights (the fallback order),
     * each with its prefix image (public/rank_icons/, later uploaded in the
     * management section). It fills only an empty shop, so running it again
     * must not duplicate them.
     */
    public function test_the_seeder_fills_an_empty_shop_with_the_five_ranks(): void
    {
        $this->seed(RankSeeder::class);
        $this->seed(RankSeeder::class);

        $this->assertSame(
            ['caster' => 'Caster', 'archmage' => 'Archmage', 'sage' => 'Sage', 'rune' => 'Rune', 'dragon' => 'Dragon'],
            Rank::query()->orderBy('sort_order')->pluck('name', 'group')->all(),
        );
        $dragon = Rank::query()->where('group', 'dragon')->sole();
        $this->assertSame('/ranks/dragon.gif', $dragon->gif_url);
        $this->assertSame('/rank_icons/dragon.png', $dragon->prefix_url);
        // Every rank has its own GIF (owner, 2026-11-17: no rank goes on sale without one).
        $this->assertSame(
            ['caster' => '/ranks/caster.gif', 'archmage' => '/ranks/archmage.gif', 'sage' => '/ranks/sage.gif', 'rune' => '/ranks/rune.gif', 'dragon' => '/ranks/dragon.gif'],
            Rank::query()->orderBy('sort_order')->pluck('gif_url', 'group')->all(),
        );
        $this->assertSame(0, Rank::query()->whereNull('prefix_url')->count());
        $this->assertStringContainsString('## Globális', $dragon->details);
        $this->assertSame(0, Rank::query()->whereNotNull('season_ends_at')->count());
        $ranks = Rank::query()->with('prices')->orderBy('sort_order')->get();
        // Each sells for 30 and 90 days, the 30-day price rising with the order.
        $this->assertTrue($ranks->every(fn (Rank $rank): bool => $rank->prices->pluck('days')->all() === [30, 90]));
        $this->assertTrue($ranks->map(fn (Rank $rank): ?int => $rank->prices->firstWhere('days', 30)?->runes)->sliding(2)->every(fn ($pair): bool => $pair->first() < $pair->last()));
    }

    public function test_the_seeder_leaves_a_shop_that_has_ranks_alone(): void
    {
        Rank::factory()->withPrices([30 => 5, 90 => 2600])->create(['group' => 'dragon', 'name' => 'Sárkány']);

        $this->seed(RankSeeder::class);

        $rank = Rank::query()->sole();
        $this->assertSame('Sárkány', $rank->name);
        $this->assertSame(5, $rank->prices->first()?->runes);
    }
}
