<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Pagination\Cursor;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * GET /api/me/rune-log: the player's Napló, from RunePoints' `transactions`.
 */
class MyRuneLogControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
    }

    private function row(string $kind, int $amount, int $after, string $actor = 'CONSOLE', string $at = '2026-12-10 19:36:22.123', ?string $uuid = null): string
    {
        $id = fake()->unique()->uuid();
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => $id, 'uuid' => $uuid ?? $this->player->uuid, 'kind' => $kind, 'amount' => $amount, 'balance_after' => $after, 'actor' => $actor, 'source' => 'lobby', 'created_at' => $at,
        ]);

        return $id;
    }

    private function log(string $query = ''): TestResponse
    {
        return $this->actingAs($this->player)->getJson('/api/me/rune-log'.$query);
    }

    public function test_a_guest_is_refused(): void
    {
        $this->getJson('/api/me/rune-log')->assertUnauthorized();
    }

    /**
     * The amount is stored without a sign; a SET stores the new balance, so
     * the change itself is not known.
     */
    #[DataProvider('kinds')]
    public function test_each_kind(string $stored, string $actor, string $kind, ?int $amount, ?int $before, ?string $by): void
    {
        Account::factory()->create(['display_name' => 'Boss']);
        $id = $this->row($stored, 200, 1000, $actor);

        $this->log()->assertOk()->assertExactJson([
            'data' => [[
                'id' => $id, 'kind' => $kind, 'amount' => $amount, 'balance_before' => $before, 'balance_after' => 1000,
                'by' => $by, 'rank' => null, 'at' => '2026-12-10T19:36:22Z',
            ]],
            'meta' => ['next_cursor' => null],
        ]);
    }

    /**
     * @return array<string, array{string, string, string, int|null, int|null, string|null}>
     */
    public static function kinds(): array
    {
        return [
            'staff give in game' => ['GIVE', 'Boss', 'credit', 200, 800, 'Boss'],
            'a give by the console' => ['GIVE', 'CONSOLE', 'credit', 200, 800, null],
            'staff give on the website' => ['WEB_GIVE', 'Boss', 'credit', 200, 800, 'Boss'],
            'staff take in game' => ['TAKE', 'Boss', 'debit', -200, 1200, 'Boss'],
            'staff take on the website' => ['WEB_TAKE', 'Boss', 'debit', -200, 1200, 'Boss'],
            'a shop in game' => ['TAKE', 'CONSOLE', 'purchase', -200, 1200, null],
            'a plugin' => ['TAKE', 'AxAuctions', 'purchase', -200, 1200, null],
            'sent' => ['PAY_SENDER', 'Steve', 'sent', -200, 1200, null],
            'received' => ['PAY_RECEIVER', 'Boss', 'received', 200, 800, null],
            'set' => ['SET', 'Boss', 'set', null, null, 'Boss'],
            'moved over from PlayerPoints' => ['IMPORT', 'RunePoints', 'set', null, null, null],
            'a kind of a later version' => ['VALAMI', 'Boss', 'other', null, null, null],
        ];
    }

    /** Only the website's payments: the game writes down the plugin, not the other player. */
    public function test_a_website_payment_names_the_other_player(): void
    {
        $alex = Account::factory()->create(['display_name' => 'Alex']);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1000]);
        app(RunePointsWriter::class)->transfer($this->player->uuid, $alex->uuid, 300, 'Steve', fake()->uuid());

        $this->log()->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kind', 'sent')->assertJsonPath('data.0.amount', -300)->assertJsonPath('data.0.by', 'Alex');
        $this->actingAs($alex)->getJson('/api/me/rune-log')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kind', 'received')->assertJsonPath('data.0.amount', 300)->assertJsonPath('data.0.by', 'Steve');
    }

    public function test_a_bought_rank_is_named_from_its_order(): void
    {
        Rank::factory()->create(['group' => 'dragon', 'name' => 'Sárkány']);
        foreach ([['dragon', 'pending'], ['dragon', 'delivered'], ['regi', 'failed'], ['dragon', 'uncertain']] as $minute => [$group, $status]) {
            PluginDatabase::table('runeweb', 'orders')->insert([
                'purchase_ref' => $this->row('WEB_RANK', 500, 1000, 'Steve', "2026-12-10 10:0{$minute}:00"), 'server' => 'global', 'type' => 'rank', 'item' => $group,
                'duration_seconds' => 2592000, 'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'price' => 500, 'currency' => 'rune', 'status' => $status,
            ]);
        }

        $response = $this->log()->assertOk()->assertJsonPath('data.0.kind', 'rank')->assertJsonPath('data.0.amount', -500)->assertJsonPath('data.0.by', null);

        $this->assertSame([
            // `uncertain`: staff are checking it, so it is still on its way.
            ['group' => 'dragon', 'name' => 'Sárkány', 'days' => 30, 'status' => 'pending'],
            ['group' => 'regi', 'name' => 'Regi', 'days' => 30, 'status' => 'failed'],
            ['group' => 'dragon', 'name' => 'Sárkány', 'days' => 30, 'status' => 'delivered'],
            ['group' => 'dragon', 'name' => 'Sárkány', 'days' => 30, 'status' => 'pending'],
        ], $response->json('data.*.rank'));
    }

    public function test_an_unreadable_runeweb_leaves_the_rank_unnamed(): void
    {
        Exceptions::fake();
        $this->row('WEB_RANK', 500, 1000, 'Steve');
        config(['database.plugins.runeweb' => 'center_missing_test']);

        $this->log()->assertOk()->assertJsonPath('data.0.kind', 'rank')->assertJsonPath('data.0.rank', null);
    }

    public function test_only_the_players_own_rows(): void
    {
        $this->row('GIVE', 5, 5, uuid: Account::factory()->create()->uuid);

        $this->log()->assertOk()->assertExactJson(['data' => [], 'meta' => ['next_cursor' => null]]);
    }

    /** Rows of the same millisecond on the page's edge come once each, and a new row does not shift the next page. */
    public function test_the_pages_hold_every_row_once(): void
    {
        $ids = [];
        for ($i = 0; $i < 45; $i++) {
            $ids[] = $this->row('GIVE', 1, $i, at: '2026-12-10 10:00:00.'.($i < 5 ? '100' : '200'));
        }

        $first = $this->log()->assertOk()->assertJsonCount(20, 'data');
        $this->row('GIVE', 1, 99, at: '2026-12-11 10:00:00.000');
        $second = $this->log('?cursor='.$first->json('meta.next_cursor'))->assertOk()->assertJsonCount(20, 'data');
        $third = $this->log('?cursor='.$second->json('meta.next_cursor'))->assertOk()->assertJsonCount(5, 'data')->assertJsonPath('meta.next_cursor', null);

        $this->assertEqualsCanonicalizing($ids, [...$first->json('data.*.id'), ...$second->json('data.*.id'), ...$third->json('data.*.id')]);
    }

    /**
     * @param  array<string, mixed>  $values
     */
    #[DataProvider('editedCursors')]
    public function test_an_edited_cursor_is_refused(array $values): void
    {
        $this->log('?cursor='.(new Cursor($values))->encode())->assertUnprocessable()->assertJsonValidationErrors('cursor');
    }

    /**
     * @return array<string, array{array<string, mixed>}>
     */
    public static function editedCursors(): array
    {
        return [
            'no id' => [['created_at' => '2026-12-10 10:00:00.000']],
            'no time' => [['id' => 'a']],
            'a time that is none' => [['id' => 'a', 'created_at' => 'tegnap']],
            'a list' => [['id' => ['a'], 'created_at' => '2026-12-10 10:00:00.000']],
        ];
    }

    public function test_an_unreadable_runepoints_is_503(): void
    {
        Exceptions::fake();
        config(['database.plugins.runepoints' => 'center_missing_test']);

        $this->log()->assertServiceUnavailable()->assertJsonPath('code', 'runes.unavailable');
    }
}
