<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\FakeGameRedis;
use Tests\TestCase;

/**
 * POST /api/me/rune-transfers (2026-12-18): RunePoints' README "Website
 * contract", Transfer. The debit, the credit and both `transactions` rows are
 * written together or not at all, and the same transfer id never sends twice.
 */
class SendRunesControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string ID = '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11';

    private Account $steve;

    private Account $alex;

    protected function setUp(): void
    {
        parent::setUp();

        // The sender's uuid is the larger one: the locks must not simply follow the direction.
        $this->steve = Account::factory()->create(['display_name' => 'Steve', 'uuid' => 'f0000000-0000-3000-8000-000000000001']);
        $this->alex = Account::factory()->create(['display_name' => 'Alex', 'uuid' => '10000000-0000-3000-8000-000000000002']);
        $this->balance($this->steve, 1500);
        $this->balance($this->alex, 40);
    }

    private function balance(Account $player, int $points): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $player->uuid, 'name' => $player->display_name, 'points' => $points]);
    }

    private function points(Account $player): ?int
    {
        $points = PluginDatabase::table('runepoints', 'balances')->where('uuid', $player->uuid)->value('points');

        return $points === null ? null : (int) $points;
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function send(array $body = []): TestResponse
    {
        return $this->actingAs($this->steve)->postJson('/api/me/rune-transfers', $body + ['recipient' => 'Alex', 'amount' => 500, 'transfer_id' => self::ID], self::FROM_WEBSITE);
    }

    private function redis(): FakeGameRedis
    {
        $redis = app(GameRedis::class);
        $this->assertInstanceOf(FakeGameRedis::class, $redis);

        return $redis;
    }

    private function assertNothingMoved(): void
    {
        $this->assertSame([1500, 40], [$this->points($this->steve), $this->points($this->alex)]);
        $this->assertSame(0, PluginDatabase::table('runepoints', 'transactions')->count());
        $this->assertSame([], $this->redis()->published);
    }

    /** Sent exactly once: 500 moved, with one row for each player. */
    private function assertSentOnce(): void
    {
        $this->assertSame([1000, 540], [$this->points($this->steve), $this->points($this->alex)]);
        $this->assertSame(2, PluginDatabase::table('runepoints', 'transactions')->count());
    }

    public function test_a_guest_cannot_send(): void
    {
        $this->postJson('/api/me/rune-transfers', [], self::FROM_WEBSITE)->assertUnauthorized();

        $this->assertNothingMoved();
    }

    public function test_it_moves_the_runes_and_writes_both_rows(): void
    {
        $this->send()->assertCreated()->assertExactJson(['data' => ['recipient' => 'Alex', 'amount' => 500]]);

        $this->assertSentOnce();
        $rows = PluginDatabase::table('runepoints', 'transactions')->get()->keyBy('kind');
        $this->assertEquals(
            ['id' => self::ID, 'uuid' => $this->steve->uuid, 'kind' => 'PAY_SENDER', 'amount' => 500, 'balance_after' => 1000, 'actor' => 'Steve', 'source' => 'website'],
            array_diff_key((array) $rows['PAY_SENDER'], ['created_at' => 0]),
        );
        $this->assertEquals(
            ['id' => RunePointsWriter::receivedId(self::ID), 'uuid' => $this->alex->uuid, 'kind' => 'PAY_RECEIVER', 'amount' => 500, 'balance_after' => 540, 'actor' => 'Steve', 'source' => 'website'],
            array_diff_key((array) $rows['PAY_RECEIVER'], ['created_at' => 0]),
        );
    }

    public function test_the_name_may_be_typed_in_any_case(): void
    {
        $this->send(['recipient' => 'aLEX'])->assertCreated()->assertJsonPath('data.recipient', 'Alex');

        $this->assertSentOnce();
    }

    public function test_the_whole_balance_can_be_sent(): void
    {
        $this->send(['amount' => 1500])->assertCreated();

        $this->assertSame([0, 1540], [$this->points($this->steve), $this->points($this->alex)]);
    }

    /** RunePoints fills the name in at the first join. */
    public function test_a_player_who_never_joined_gets_a_balance_row(): void
    {
        $new = Account::factory()->create(['display_name' => 'Newcomer']);

        $this->send(['recipient' => 'Newcomer'])->assertCreated();

        $row = PluginDatabase::table('runepoints', 'balances')->where('uuid', $new->uuid)->sole();
        $this->assertSame([null, 500], [$row->name, (int) $row->points]);
    }

    public function test_the_game_is_told_about_both_after_the_commit(): void
    {
        $redis = new class extends FakeGameRedis
        {
            /** @var list<int> */
            public array $levels = [];

            protected function send(string $channel, string $message): void
            {
                $this->levels[] = DB::connection('global')->transactionLevel();
                parent::send($channel, $message);
            }
        };
        $this->app->instance(GameRedis::class, $redis);
        $outside = DB::connection('global')->transactionLevel();

        $this->send()->assertCreated();

        $this->assertSame([['runepoints:changed', $this->steve->uuid], ['runepoints:changed', $this->alex->uuid]], $redis->published);
        $this->assertSame([$outside, $outside], $redis->levels);
    }

    /** RunePoints' own order (the uuids as text), whoever sends: two opposite transfers then wait instead of deadlocking. */
    public function test_the_rows_are_locked_in_uuid_order_in_both_directions(): void
    {
        $locked = [];
        DB::connection('global')->listen(function (QueryExecuted $query) use (&$locked): void {
            if (preg_match('/balances.*for update/is', $query->sql) === 1) {
                $locked[] = $query->bindings[0];
            }
        });

        $this->send()->assertCreated();
        $this->actingAs($this->alex)->postJson('/api/me/rune-transfers', ['recipient' => 'Steve', 'amount' => 10, 'transfer_id' => fake()->uuid()], self::FROM_WEBSITE)->assertCreated();

        $this->assertSame([$this->alex->uuid, $this->steve->uuid, $this->alex->uuid, $this->steve->uuid], $locked);
    }

    public function test_the_same_transfer_sent_again_moves_the_runes_once(): void
    {
        $this->send()->assertCreated();

        $this->send(['transfer_id' => strtoupper(self::ID)])->assertCreated()->assertJsonPath('data.amount', 500);

        $this->assertSentOnce();
        // The first request may have died before it told the game.
        $this->assertCount(4, $this->redis()->published);
    }

    /** A double click: the first request commits after the second one looked for it, and took the runes the second would need. */
    #[DataProvider('balancesForTheRace')]
    public function test_a_parallel_copy_answers_the_first_ones_transfer(int $balance): void
    {
        PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->steve->uuid)->update(['points' => $balance]);
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            public function transfer(string $fromUuid, string $toUuid, int $amount, string $actor, string $transferId): void
            {
                parent::transfer($fromUuid, $toUuid, $amount, $actor, $transferId);
                parent::transfer($fromUuid, $toUuid, $amount, $actor, $transferId);
            }
        });

        $this->send()->assertCreated();

        $this->assertSame([$balance - 500, 540], [$this->points($this->steve), $this->points($this->alex)]);
        $this->assertSame(2, PluginDatabase::table('runepoints', 'transactions')->count());
    }

    /**
     * @return array<string, array{int}>
     */
    public static function balancesForTheRace(): array
    {
        return ['enough for two (the id is taken)' => [1500], 'enough for one only' => [600]];
    }

    /**
     * @param  array<string, mixed>  $body
     */
    #[DataProvider('otherTransfers')]
    public function test_an_id_used_for_another_transfer_is_refused(array $body): void
    {
        Account::factory()->create(['display_name' => 'Third']);
        $this->send()->assertCreated();

        $this->send($body)->assertUnprocessable()->assertJsonValidationErrors('transfer_id');

        $this->assertSentOnce();
    }

    /**
     * @return array<string, array{array<string, mixed>}>
     */
    public static function otherTransfers(): array
    {
        return ['another amount' => [['amount' => 400]], 'another recipient' => [['recipient' => 'Third']]];
    }

    public function test_the_id_of_another_players_transaction_is_refused(): void
    {
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => self::ID, 'uuid' => $this->alex->uuid, 'kind' => 'GIVE', 'amount' => 500, 'balance_after' => 40, 'actor' => 'CONSOLE', 'source' => 'lobby',
        ]);

        $this->send()->assertUnprocessable()->assertJsonValidationErrors('transfer_id');

        $this->assertSame([1500, 40], [$this->points($this->steve), $this->points($this->alex)]);
    }

    /** The same receiver and amount: another player's transfer is not answered as their own. */
    public function test_the_id_of_another_senders_transfer_is_refused(): void
    {
        $this->send()->assertCreated();
        $third = Account::factory()->create(['display_name' => 'Third']);
        $this->balance($third, 1500);

        $this->actingAs($third)->postJson('/api/me/rune-transfers', ['recipient' => 'Alex', 'amount' => 500, 'transfer_id' => self::ID], self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors('transfer_id');

        $this->assertSame(1500, $this->points($third));
        $this->assertSentOnce();
    }

    public function test_too_few_runes(): void
    {
        $this->send(['amount' => 1501])->assertConflict()->assertJsonPath('code', 'runes.not_enough');

        $this->assertNothingMoved();
    }

    public function test_a_sender_without_a_balance_row_has_no_runes(): void
    {
        PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->steve->uuid)->delete();

        $this->send(['amount' => 1])->assertConflict()->assertJsonPath('code', 'runes.not_enough');

        $this->assertNull($this->points($this->steve));
    }

    public function test_an_unknown_player_gets_nothing(): void
    {
        $this->send(['recipient' => 'Nobody'])->assertNotFound()->assertJsonPath('code', 'players.not_found');

        $this->assertNothingMoved();
    }

    public function test_nobody_can_send_to_themselves(): void
    {
        $this->send(['recipient' => 'steve'])->assertUnprocessable()->assertJsonValidationErrors('recipient');

        $this->assertNothingMoved();
    }

    /** The receiver's row fails to be written after the debit: the runes come back. */
    public function test_a_half_done_transfer_is_taken_back(): void
    {
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => RunePointsWriter::receivedId(self::ID), 'uuid' => $this->alex->uuid, 'kind' => 'GIVE', 'amount' => 1, 'balance_after' => 40, 'actor' => 'CONSOLE', 'source' => 'lobby',
        ]);

        $this->send()->assertUnprocessable()->assertJsonValidationErrors('transfer_id');

        $this->assertSame([1500, 40], [$this->points($this->steve), $this->points($this->alex)]);
        $this->assertSame(1, PluginDatabase::table('runepoints', 'transactions')->count());
    }

    /** Another connection holds the new receiver's row, as a game server would. */
    public function test_a_balance_held_elsewhere_is_busy(): void
    {
        $new = Account::factory()->create(['display_name' => 'Newcomer']);
        config(['database.connections.global_holder' => config('database.connections.global')]);
        $holder = DB::connection('global_holder');
        $holder->beginTransaction();

        try {
            $holder->table(config('database.plugins.runepoints').'.balances')->insert(['uuid' => $new->uuid, 'name' => null, 'points' => 0]);
            $started = microtime(true);

            $this->send(['recipient' => 'Newcomer'])->assertConflict()->assertJsonPath('code', 'runes.transfer_busy');

            $this->assertLessThan(5, microtime(true) - $started);
            $this->assertNothingMoved();
        } finally {
            $holder->rollBack();
            DB::purge('global_holder');
        }
    }

    public function test_an_unreadable_runepoints_is_503(): void
    {
        Exceptions::fake();
        $database = config('database.plugins.runepoints');
        config(['database.plugins.runepoints' => 'center_missing_test']);

        $this->send()->assertServiceUnavailable()->assertJsonPath('code', 'runes.transfer_unavailable');

        config(['database.plugins.runepoints' => $database]);
        $this->assertNothingMoved();
    }

    public function test_a_dead_redis_is_still_a_transfer(): void
    {
        Exceptions::fake();
        $this->redis()->down = true;

        $this->send()->assertCreated();

        $this->assertSentOnce();
    }

    #[DataProvider('invalidBodies')]
    public function test_validation(string $field, mixed $value): void
    {
        $this->send([$field => $value])->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertNothingMoved();
    }

    /**
     * @return array<string, array{string, mixed}>
     */
    public static function invalidBodies(): array
    {
        return [
            'no recipient' => ['recipient', null],
            'a recipient that is no player name' => ['recipient', 'ké k'],
            'a list of recipients' => ['recipient', ['Alex']],
            'no amount' => ['amount', null],
            'nothing' => ['amount', 0],
            'a negative amount' => ['amount', -5],
            'half a rune' => ['amount', 1.5],
            'more than RunePoints can count' => ['amount', 1_000_000_001],
            'no transfer id' => ['transfer_id', null],
            'a transfer id that is no UUID' => ['transfer_id', 'abc'],
        ];
    }

    public function test_it_is_limited_per_account(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->send(['amount' => 5000])->assertConflict();
        }

        $this->send()->assertTooManyRequests();
        $this->assertNothingMoved();
    }
}
