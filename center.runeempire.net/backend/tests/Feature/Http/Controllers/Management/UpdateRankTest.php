<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\UpdateRank;
use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Models\RankPrice;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * PUT /api/management/ranks/{rank} (Rangok tool, 2026-11-30): staff edit a
 * rank's text and prices; only the changed fields are logged, in a fixed
 * order, and never the details text.
 */
class UpdateRankTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function send(string $group, array $body): TestResponse
    {
        return $this->putJson('/api/management/ranks/'.$group, $body, self::FROM_WEBSITE);
    }

    private function archmage(): Rank
    {
        return Rank::factory()->withPrices([30 => 300, 90 => 800])->create([
            'group' => 'archmage', 'name' => 'Archmage', 'details' => "a\nb", 'season_ends_at' => null,
        ]);
    }

    /**
     * A valid body equal to the stored archmage, changed by $overrides.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function body(array $overrides = []): array
    {
        return $overrides + [
            'name' => 'Archmage', 'details' => "a\nb", 'prices' => [['days' => 30, 'runes' => 300], ['days' => 90, 'runes' => 800]], 'color' => null, 'season_ends_on' => null,
        ];
    }

    private function loggedRow(): ManagementAction
    {
        $this->assertSame(1, ManagementAction::count());

        return ManagementAction::query()->firstOrFail();
    }

    public function test_guard_applies(): void
    {
        $this->archmage();

        $this->send('archmage', $this->body(['name' => 'X']))->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->send('archmage', $this->body(['name' => 'X']))->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
        $this->assertSame('Archmage', Rank::query()->value('name'));
    }

    public function test_an_unknown_rank_is_ranks_not_found(): void
    {
        $this->signInAsManager($this->manager);

        $this->send('ghost', $this->body())->assertNotFound()->assertJsonPath('code', 'ranks.not_found');
    }

    public function test_updates_and_logs_only_the_changed_fields(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['name' => 'Archmágus', 'prices' => [['days' => 30, 'runes' => 350], ['days' => 90, 'runes' => 800]]]))->assertOk()
            ->assertJsonPath('data.name', 'Archmágus')
            ->assertJsonPath('data.prices', [['days' => 30, 'runes' => 350], ['days' => 90, 'runes' => 800]]);

        $rank = Rank::query()->firstOrFail();
        $this->assertSame('Archmágus', $rank->name);
        $this->assertSame([30 => 350, 90 => 800], $rank->prices->pluck('runes', 'days')->all());
        $this->assertDatabaseHas('management_actions', [
            'action' => 'rank_updated', 'manager_account_id' => $this->manager->id, 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => null, 'target_name' => 'archmage',
            'old_value' => 'Név: Archmage; Árak: 30 nap 300, 90 nap 800', 'new_value' => 'Név: Archmágus; Árak: 30 nap 350, 90 nap 800',
        ]);
        $this->assertSame(1, ManagementAction::count());
    }

    public function test_every_changed_field_is_listed_in_the_fixed_order(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', ['details' => 'new text', 'season_ends_on' => '2026-12-26', 'color' => '#9b1fd6', 'prices' => [['days' => 90, 'runes' => 900], ['days' => 30, 'runes' => 350]], 'name' => 'B'])
            ->assertOk()
            ->assertJsonPath('data.season_ends_on', '2026-12-26')
            ->assertJsonPath('data.season_ends_at', '2026-12-26T23:00:00Z');

        $row = $this->loggedRow();
        $this->assertSame('Név: Archmage; Árak: 30 nap 300, 90 nap 800; Szín: LuckPerms; Szezon vége: nincs; Leírás', $row->old_value);
        $this->assertSame('Név: B; Árak: 30 nap 350, 90 nap 900; Szín: #9B1FD6; Szezon vége: 2026.12.26.; Leírás', $row->new_value);
    }

    public function test_a_colour_change_is_logged_after_the_prices(): void
    {
        Rank::factory()->withPrices([30 => 1000, 90 => 800])->create(['group' => 'archmage', 'name' => 'Archmage', 'details' => "a\nb"]);
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['prices' => [['days' => 30, 'runes' => 1200], ['days' => 90, 'runes' => 800]], 'color' => '#9B1FD6']))->assertOk()
            ->assertJsonPath('data.own_color', '#9B1FD6');

        $row = $this->loggedRow();
        $this->assertSame('Árak: 30 nap 1000, 90 nap 800; Szín: LuckPerms', $row->old_value);
        $this->assertSame('Árak: 30 nap 1200, 90 nap 800; Szín: #9B1FD6', $row->new_value);
        $this->assertSame('#9B1FD6', Rank::query()->value('color'));
    }

    public function test_clearing_the_colour_logs_luckperms(): void
    {
        $this->archmage()->forceFill(['color' => '#9B1FD6'])->save();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['color' => null]))->assertOk();

        $row = $this->loggedRow();
        $this->assertSame('Szín: #9B1FD6', $row->old_value);
        $this->assertSame('Szín: LuckPerms', $row->new_value);
        $this->assertNull(Rank::query()->value('color'));
    }

    public function test_a_put_without_the_colour_key_is_refused(): void
    {
        $this->archmage()->forceFill(['color' => '#9B1FD6'])->save();
        $this->signInAsManager($this->manager);
        $body = $this->body();
        unset($body['color']);

        $this->send('archmage', $body)->assertUnprocessable()->assertOnlyJsonValidationErrors(['color']);

        $this->assertSame('#9B1FD6', Rank::query()->value('color'));
        $this->assertSame(0, ManagementAction::count());
    }

    public function test_the_same_colour_in_another_case_is_no_change(): void
    {
        $this->archmage()->forceFill(['color' => '#9B1FD6'])->save();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['color' => '#9b1fd6']))->assertOk();

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame('#9B1FD6', Rank::query()->value('color'));
    }

    public function test_the_markdown_text_is_never_in_the_log(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['details' => "## Titkos\n- szöveg"]))->assertOk();

        $row = $this->loggedRow();
        $this->assertSame('Leírás', $row->old_value);
        $this->assertSame('Leírás', $row->new_value);
        $this->assertSame("## Titkos\n- szöveg", Rank::query()->value('details'));
    }

    public function test_a_save_that_changes_nothing_writes_no_row(): void
    {
        $rank = $this->archmage();
        Rank::query()->whereKey($rank->id)->toBase()->update(['updated_at' => '2026-01-01 10:00:00']);
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body())->assertOk()->assertJsonPath('data.name', 'Archmage');

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame('2026-01-01 10:00:00', Rank::query()->firstOrFail()->updated_at->format('Y-m-d H:i:s'));
    }

    public function test_a_price_sent_as_a_numeric_string_is_not_a_change(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['prices' => [['days' => '30', 'runes' => '300'], ['days' => '90', 'runes' => '800']]]))->assertOk();

        $this->assertSame(0, ManagementAction::count());
    }

    /**
     * The whole list is one "Árak" entry on each side (spec 2026-12-04): the
     * per-duration form went past the 255 column. A price-only change still
     * moves updated_at.
     */
    public function test_changing_the_durations_logs_one_prices_entry(): void
    {
        $rank = $this->archmage();
        Rank::query()->whereKey($rank->id)->toBase()->update(['updated_at' => '2026-01-01 10:00:00']);
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['prices' => [['days' => 30, 'runes' => 300], ['days' => 180, 'runes' => 1500]]]))->assertOk()
            ->assertJsonPath('data.prices', [['days' => 30, 'runes' => 300], ['days' => 180, 'runes' => 1500]]);

        $this->assertSame([30 => 300, 180 => 1500], RankPrice::query()->where('rank_id', $rank->id)->orderBy('days')->pluck('runes', 'days')->all());
        $row = $this->loggedRow();
        $this->assertSame('Árak: 30 nap 300, 90 nap 800', $row->old_value);
        $this->assertSame('Árak: 30 nap 300, 180 nap 1500', $row->new_value);
        $this->assertNotSame('2026-01-01 10:00:00', Rank::query()->firstOrFail()->updated_at->format('Y-m-d H:i:s'));
    }

    public function test_a_timed_rank_becomes_permanent(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);
        $body = $this->body(['prices' => [['days' => null, 'runes' => 5000]]]);

        $this->send('archmage', $body)->assertOk()->assertJsonPath('data.prices', [['days' => null, 'runes' => 5000]]);

        $row = $this->loggedRow();
        $this->assertSame('Árak: 30 nap 300, 90 nap 800', $row->old_value);
        $this->assertSame('Árak: örökre 5000', $row->new_value);

        $this->send('archmage', $body)->assertOk();
        $this->assertSame(1, ManagementAction::count(), 'The same permanent price is no change.');
    }

    public function test_the_same_prices_in_another_order_change_nothing(): void
    {
        $rank = $this->archmage();
        Rank::query()->whereKey($rank->id)->toBase()->update(['updated_at' => '2026-01-01 10:00:00']);
        $ids = RankPrice::query()->orderBy('id')->pluck('id')->all();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['prices' => [['days' => 90, 'runes' => 800], ['days' => 30, 'runes' => 300]]]))->assertOk();

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame($ids, RankPrice::query()->orderBy('id')->pluck('id')->all());
        $this->assertSame('2026-01-01 10:00:00', Rank::query()->firstOrFail()->updated_at->format('Y-m-d H:i:s'));
    }

    public function test_the_same_text_with_crlf_is_not_a_change(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['details' => "a\r\nb"]))->assertOk();

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame("a\nb", Rank::query()->value('details'));
    }

    public function test_a_name_only_save_keeps_an_odd_season_end(): void
    {
        $rank = $this->archmage();
        // 18:00 in Budapest, entered by hand: no midnight.
        Rank::query()->whereKey($rank->id)->toBase()->update(['season_ends_at' => '2026-12-27 17:00:00']);
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['name' => 'Archmágus', 'season_ends_on' => '2026-12-27']))->assertOk();

        $this->assertSame('2026-12-27 17:00:00', Rank::query()->firstOrFail()->season_ends_at?->format('Y-m-d H:i:s'));
        $row = $this->loggedRow();
        $this->assertSame('Név: Archmage', $row->old_value);
        $this->assertSame('Név: Archmágus', $row->new_value);
    }

    public function test_the_longest_summary_is_stored_whole(): void
    {
        Rank::factory()->withPrices([362 => 999999, 363 => 999999, 364 => 999999, 365 => 999999])->create([
            'group' => 'archmage', 'name' => str_repeat('a', 64), 'details' => "a\nb", 'color' => '#112233', 'season_ends_at' => Rank::seasonEnd('2026-12-26'),
        ]);
        $this->signInAsManager($this->manager);

        $this->send('archmage', [
            'name' => str_repeat('b', 64), 'details' => 'changed', 'color' => '#9B1FD6', 'season_ends_on' => '2027-12-26',
            'prices' => array_map(fn (int $days): array => ['days' => $days, 'runes' => 1000000], [358, 359, 360, 361]),
        ])->assertOk();

        $row = $this->loggedRow();
        $this->assertLessThan(255, mb_strlen((string) $row->old_value));
        $this->assertLessThan(255, mb_strlen((string) $row->new_value));
        $this->assertStringEndsWith('; Leírás', (string) $row->old_value);
        $this->assertStringEndsWith('; Szín: #9B1FD6; Szezon vége: 2027.12.26.; Leírás', (string) $row->new_value);
        $this->assertStringContainsString('Árak: 358 nap 1000000, 359 nap 1000000, 360 nap 1000000, 361 nap 1000000', (string) $row->new_value);
    }

    public function test_a_past_season_end_is_allowed(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['season_ends_on' => '2020-01-01']))->assertOk()->assertJsonPath('data.season_ends_on', '2020-01-01');

        $this->assertNotNull(Rank::query()->value('season_ends_at'));
    }

    public function test_ignores_fields_it_does_not_edit(): void
    {
        $rank = $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', $this->body(['name' => 'Archmágus']) + [
            'group' => 'other', 'sort_order' => 9, 'gif_url' => 'x', 'prefix_url' => 'y', 'id' => 999,
        ])->assertOk();

        $fresh = Rank::query()->firstOrFail();
        $this->assertSame($rank->id, $fresh->id);
        $this->assertSame('archmage', $fresh->group);
        $this->assertSame(0, $fresh->sort_order);
        $this->assertNull($fresh->gif_url);
        $this->assertNull($fresh->prefix_url);
    }

    /**
     * @return array<string, array{string, array<string, mixed>, list<string>, string}>
     */
    public static function invalidBodies(): array
    {
        return [
            'name missing' => ['name', [], ['name'], 'Név megadása kötelező.'],
            'name of 65 characters' => ['name', ['name' => str_repeat('a', 65)], [], 'Név legfeljebb 64 karakter lehet.'],
            'details missing' => ['details', [], ['details'], 'Leírás megadása kötelező.'],
            'details of 15,001 characters' => ['details', ['details' => str_repeat('a', 15001)], [], 'Leírás legfeljebb 15000 karakter lehet.'],
            // Every price refusal is in CreateRankTest (the same RankRules); these prove the edit uses them too.
            'prices missing' => ['prices', [], ['prices'], 'Legalább egy időtartam kell.'],
            'five durations' => ['prices', ['prices' => array_map(fn (int $days): array => ['days' => $days, 'runes' => 100], [1, 2, 3, 4, 5])], [], 'Legfeljebb 4 időtartam adható meg.'],
            'season missing' => ['season_ends_on', [], ['season_ends_on'], 'Szezon vége megadása kötelező.'],
            'season month 13' => ['season_ends_on', ['season_ends_on' => '2026-13-01'], [], 'Szezon vége formátuma érvénytelen.'],
            'season on 30 February' => ['season_ends_on', ['season_ends_on' => '2027-02-30'], [], 'Szezon vége formátuma érvénytelen.'],
            'season in another format' => ['season_ends_on', ['season_ends_on' => '26/12/2026'], [], 'Szezon vége formátuma érvénytelen.'],
            'season in 2038' => ['season_ends_on', ['season_ends_on' => '2038-01-01'], [], 'A szezon vége legkésőbb 2037.12.31. lehet.'],
            'season with a five-digit year' => ['season_ends_on', ['season_ends_on' => '20266-01-01'], [], 'Szezon vége formátuma érvénytelen.'],
            'season in the year 202' => ['season_ends_on', ['season_ends_on' => '0202-12-26'], [], 'A szezon vége legkorábban 2000.01.01. lehet.'],
            'season before 1970' => ['season_ends_on', ['season_ends_on' => '1969-12-31'], [], 'A szezon vége legkorábban 2000.01.01. lehet.'],
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @param  list<string>  $except
     */
    #[DataProvider('invalidBodies')]
    public function test_validation(string $field, array $overrides, array $except, string $message): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->send('archmage', array_diff_key($this->body($overrides), array_flip($except)))->assertUnprocessable()
            ->assertOnlyJsonValidationErrors([$field])
            ->assertJsonPath("errors.{$field}.0", $message);

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame('Archmage', Rank::query()->value('name'));
    }

    public function test_a_rank_deleted_meanwhile_is_ranks_not_found(): void
    {
        $rank = $this->archmage();
        $rank->delete();

        try {
            app(UpdateRank::class)->handle($this->manager, 'boss@example.com', $rank, $this->body(['name' => 'X']));
            $this->fail('RankNotFound was not thrown.');
        } catch (RankNotFound) {
            // expected
        }

        $this->assertSame(0, ManagementAction::count());
    }
}
