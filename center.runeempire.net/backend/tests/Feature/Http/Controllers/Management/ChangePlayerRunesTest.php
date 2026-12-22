<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PDOException;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\FakeGameRedis;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * POST /api/management/players/{name}/runes (2026-12-03): staff credit or
 * debit a player's runes in RunePoints, logged in the Napló, and the game is
 * told over Redis afterwards.
 */
class ChangePlayerRunesTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss', 'email' => 'boss@example.com']);
        $this->player = Account::factory()->create(['display_name' => 'Steve']);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function send(array $body, string $name = 'Steve'): TestResponse
    {
        return $this->postJson('/api/management/players/'.$name.'/runes', $body, self::FROM_WEBSITE);
    }

    private function credit(int $amount = 500): TestResponse
    {
        return $this->send(['change' => 'credit', 'amount' => $amount, 'reason' => 'Event nyeremény']);
    }

    private function debit(int $amount = 500): TestResponse
    {
        return $this->send(['change' => 'debit', 'amount' => $amount, 'reason' => 'Event nyeremény']);
    }

    private function balance(int $points): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => $points]);
    }

    private function points(): int
    {
        return (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->player->uuid)->value('points');
    }

    private function transactionCount(): int
    {
        return PluginDatabase::table('runepoints', 'transactions')->count();
    }

    private function redis(): FakeGameRedis
    {
        $redis = app(GameRedis::class);
        $this->assertInstanceOf(FakeGameRedis::class, $redis);

        return $redis;
    }

    public function test_guard_applies(): void
    {
        $this->balance(100);

        $this->credit()->assertUnauthorized();

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
    }

    /**
     * @param  array<string, mixed>  $body
     */
    #[DataProvider('invalidBodies')]
    public function test_validation(array $body, string $field, ?string $message): void
    {
        $this->balance(100);
        $this->signInAsManager($this->manager);

        $response = $this->send($body + ['change' => 'credit', 'amount' => 500, 'reason' => 'Event nyeremény'])
            ->assertUnprocessable()->assertJsonValidationErrors($field);
        if ($message !== null) {
            $response->assertJsonPath("errors.{$field}.0", $message);
        }

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame([], $this->redis()->published);
    }

    /**
     * Each body replaces one field of a valid credit. A null is sent as JSON
     * null, which `required` refuses like a missing field; a reason of only
     * spaces is trimmed to an empty string and turned into null by the
     * request middleware, so it is refused the same way.
     *
     * @return array<string, array{array<string, mixed>, string, string|null}>
     */
    public static function invalidBodies(): array
    {
        $amount = '1 és 1 000 000 közötti egész szám kell.';
        $change = 'Válaszd ki, hogy jóváírás vagy levonás.';

        return [
            'no change' => [['change' => null], 'change', $change],
            'an absolute set' => [['change' => 'set'], 'change', $change],
            'amount 0' => [['amount' => 0], 'amount', $amount],
            'amount over a million' => [['amount' => 1000001], 'amount', $amount],
            'a fraction' => [['amount' => 1.5], 'amount', $amount],
            'not a number' => [['amount' => 'abc'], 'amount', $amount],
            'no reason' => [['reason' => null], 'reason', 'Írd be az indokot.'],
            'an empty reason' => [['reason' => '   '], 'reason', 'Írd be az indokot.'],
            'a reason of 201 characters' => [['reason' => str_repeat('á', 201)], 'reason', 'Az indok legfeljebb 200 karakter lehet.'],
        ];
    }

    public function test_a_credit_answers_the_new_balance_and_logs_it(): void
    {
        $this->balance(100);
        $this->signInAsManager($this->manager);

        $this->credit()->assertOk()->assertJsonPath('data.name', 'Steve')->assertJsonPath('data.runes', 600);

        $this->assertSame(600, $this->points());
        $this->assertDatabaseCount('management_actions', 1);
        $this->assertDatabaseHas('management_actions', [
            'action' => 'runes_changed', 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => $this->player->id, 'target_name' => 'Steve', 'old_value' => null, 'new_value' => '+500 · Event nyeremény',
        ]);
        $this->assertTrue(PluginDatabase::table('runepoints', 'transactions')
            ->where(['uuid' => $this->player->uuid, 'kind' => 'WEB_GIVE', 'amount' => 500, 'balance_after' => 600, 'actor' => 'Boss', 'source' => 'website'])
            ->exists());
    }

    public function test_a_debit_logs_a_minus(): void
    {
        $this->balance(1000);
        $this->signInAsManager($this->manager);

        $this->debit()->assertOk()->assertJsonPath('data.runes', 500);

        $this->assertSame(500, $this->points());
        $this->assertDatabaseHas('management_actions', [
            'action' => 'runes_changed', 'target_account_id' => $this->player->id, 'old_value' => null, 'new_value' => '-500 · Event nyeremény',
        ]);
        $this->assertTrue(PluginDatabase::table('runepoints', 'transactions')
            ->where(['uuid' => $this->player->uuid, 'kind' => 'WEB_TAKE', 'amount' => 500, 'balance_after' => 500, 'actor' => 'Boss', 'source' => 'website'])
            ->exists());
    }

    public function test_not_enough_runes_is_409_without_a_log_row_or_a_publish(): void
    {
        $this->balance(100);
        $this->signInAsManager($this->manager);

        $this->debit()->assertConflict()->assertJsonPath('code', 'management.not_enough_runes')->assertJsonPath('message', 'Nincs ennyi rúnája.');

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame(0, $this->transactionCount());
        $this->assertSame([], $this->redis()->published);
    }

    /**
     * A row a game server holds past the 1 s lock wait (here on the
     * `transactions` insert, after the balance statement): MySQL refuses it
     * (1205), the whole change rolls back, and the manager is told to retry.
     */
    public function test_a_busy_row_is_409_without_a_log_row_or_a_publish(): void
    {
        $this->balance(100);
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            protected function transactionId(): string
            {
                $timeout = new PDOException('SQLSTATE[HY000]: General error: 1205 Lock wait timeout exceeded; try restarting transaction');
                $timeout->errorInfo = ['HY000', 1205, 'Lock wait timeout exceeded; try restarting transaction'];

                throw new QueryException('global', 'insert into `transactions` ...', [], $timeout);
            }
        });
        $this->signInAsManager($this->manager);

        $this->credit()->assertConflict()->assertJsonPath('code', 'management.runes_busy')
            ->assertJsonPath('message', 'A rúnák most foglaltak, próbáld újra pár másodperc múlva.');

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame(0, $this->transactionCount());
        $this->assertSame([], $this->redis()->published);
    }

    /**
     * A deadlock with a game server's transaction (1213): InnoDB rolls the
     * change back, so it is as safe to send again as a lock wait timeout.
     */
    public function test_a_deadlock_is_409_without_a_log_row_or_a_publish(): void
    {
        $this->balance(100);
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            protected function transactionId(): string
            {
                $deadlock = new PDOException('SQLSTATE[40001]: Serialization failure: 1213 Deadlock found when trying to get lock; try restarting transaction');
                $deadlock->errorInfo = ['40001', 1213, 'Deadlock found when trying to get lock; try restarting transaction'];

                throw new QueryException('global', 'insert into `transactions` ...', [], $deadlock);
            }
        });
        $this->signInAsManager($this->manager);

        $this->credit()->assertConflict()->assertJsonPath('code', 'management.runes_busy');

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame(0, $this->transactionCount());
        $this->assertSame([], $this->redis()->published);
    }

    public function test_a_protected_account_is_refused_untouched(): void
    {
        $this->balance(100);
        $this->grantManagementPermission($this->player);
        $this->signInAsManager($this->manager);

        $this->credit()->assertForbidden()->assertJsonPath('code', 'management.protected_account');

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame(0, $this->transactionCount());
        $this->assertSame([], $this->redis()->published);
    }

    public function test_the_game_is_told_after_the_change(): void
    {
        $this->balance(100);
        // Notes the balance the database holds when the message goes out, and whether the writer's transaction is
        // still open then (the test's own wrapping transaction is the level the request starts at).
        $redis = new class extends FakeGameRedis
        {
            /** @var list<array{int, int}> [balance, transaction level] */
            public array $whenSent = [];

            public string $uuid = '';

            protected function send(string $channel, string $message): void
            {
                $this->whenSent[] = [
                    (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->uuid)->value('points'),
                    DB::connection('global')->transactionLevel(),
                ];
                parent::send($channel, $message);
            }
        };
        $redis->uuid = $this->player->uuid;
        $this->app->instance(GameRedis::class, $redis);
        $this->signInAsManager($this->manager);
        $outsideTheWrite = DB::connection('global')->transactionLevel();

        $this->credit()->assertOk();

        $this->assertSame([['runepoints:changed', $this->player->uuid]], $redis->published);
        $this->assertSame([[600, $outsideTheWrite]], $redis->whenSent);
    }

    public function test_a_failed_publish_is_still_a_success(): void
    {
        Exceptions::fake();
        $this->balance(100);
        $this->redis()->down = true;
        $this->signInAsManager($this->manager);

        $this->credit()->assertOk()->assertJsonPath('data.runes', 600);

        $this->assertSame(600, $this->points());
        $this->assertSame(1, ManagementAction::count());
        Exceptions::assertReported(RuntimeException::class);
    }

    public function test_a_failed_runepoints_write_leaves_no_log_row(): void
    {
        $this->balance(100);
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            public function credit(string $uuid, int $amount, string $actor): void
            {
                throw new RuntimeException('RunePoints database down');
            }
        });
        $this->signInAsManager($this->manager);

        $this->credit()->assertServerError();

        $this->assertSame(100, $this->points());
        $this->assertSame(0, ManagementAction::count());
        $this->assertSame([], $this->redis()->published);
    }

    public function test_a_failed_log_write_changes_no_balance(): void
    {
        $this->balance(100);
        $this->signInAsManager($this->manager);
        ManagementAction::creating(fn () => throw new RuntimeException('Center database down'));

        $this->credit()->assertServerError();

        $this->assertSame(100, $this->points());
        $this->assertSame(0, $this->transactionCount());
        $this->assertSame([], $this->redis()->published);
    }

    public function test_an_unknown_player_is_404(): void
    {
        $this->signInAsManager($this->manager);

        $this->send(['change' => 'credit', 'amount' => 500, 'reason' => 'Event nyeremény'], 'Nobody')
            ->assertNotFound()->assertJsonPath('code', 'players.not_found');

        $this->assertSame(0, ManagementAction::count());
        $this->assertSame(0, $this->transactionCount());
    }

    public function test_the_log_filters_by_the_new_kind(): void
    {
        ManagementAction::factory()->create();
        $this->balance(100);
        $this->signInAsManager($this->manager);
        $this->credit()->assertOk();

        $this->getJson('/api/management/actions?kind=runes_changed', self::FROM_WEBSITE)->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.action', 'runes_changed')
            ->assertJsonPath('data.0.new_value', '+500 · Event nyeremény');
    }
}
