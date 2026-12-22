<?php

namespace Tests\Feature\Support;

use App\Exceptions\Management\NotEnoughRunes;
use App\Exceptions\Management\RunesBusy;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The website's rune writes under RunePoints' "Website contract": relative
 * statements only, one transaction with its `transactions` row, the balance
 * never below 0.
 */
class RunePointsWriterTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string UUID = '8667ba71-b85a-4004-af54-457a9734eed7';

    private function writer(): RunePointsWriter
    {
        return app(RunePointsWriter::class);
    }

    private function balance(int $points): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => self::UUID, 'name' => 'Steve', 'points' => $points]);
    }

    private function points(): ?int
    {
        $points = PluginDatabase::table('runepoints', 'balances')->where('uuid', self::UUID)->value('points');

        return $points === null ? null : (int) $points;
    }

    private function transactionCount(): int
    {
        return PluginDatabase::table('runepoints', 'transactions')->count();
    }

    public function test_a_credit_adds_to_the_balance(): void
    {
        $this->balance(100);

        $this->writer()->credit(self::UUID, 50, 'Boss');

        $this->assertSame(150, $this->points());
    }

    public function test_a_credit_to_a_never_joined_account_creates_the_row_without_a_name(): void
    {
        $this->writer()->credit(self::UUID, 500, 'Boss');

        $row = PluginDatabase::table('runepoints', 'balances')->where('uuid', self::UUID)->first();
        $this->assertNotNull($row);
        $this->assertNull($row->name);
        $this->assertSame(500, (int) $row->points);
    }

    public function test_a_debit_takes_from_the_balance(): void
    {
        $this->balance(100);

        $this->writer()->debit(self::UUID, 30, 'Boss');

        $this->assertSame(70, $this->points());
    }

    public function test_a_debit_of_the_whole_balance_leaves_zero(): void
    {
        $this->balance(100);

        $this->writer()->debit(self::UUID, 100, 'Boss');

        $this->assertSame(0, $this->points());
    }

    public function test_a_debit_below_zero_is_refused_and_changes_nothing(): void
    {
        $this->balance(100);

        try {
            $this->writer()->debit(self::UUID, 101, 'Boss');
            $this->fail('NotEnoughRunes was not thrown.');
        } catch (NotEnoughRunes) {
        }

        $this->assertSame(100, $this->points());
        $this->assertSame(0, $this->transactionCount());
    }

    public function test_a_debit_without_a_balance_row_is_refused(): void
    {
        $this->expectException(NotEnoughRunes::class);

        try {
            $this->writer()->debit(self::UUID, 1, 'Boss');
        } finally {
            $this->assertNull($this->points());
            $this->assertSame(0, $this->transactionCount());
        }
    }

    public function test_the_transaction_row_says_what_happened(): void
    {
        $this->balance(100);

        $this->writer()->credit(self::UUID, 50, 'Boss');
        $this->writer()->debit(self::UUID, 30, 'Boss');

        $rows = PluginDatabase::table('runepoints', 'transactions')->where('uuid', self::UUID)->get()->keyBy('kind');
        $this->assertCount(2, $rows);

        $give = $rows['WEB_GIVE'];
        $this->assertSame(36, strlen($give->id));
        $this->assertSame([50, 150, 'Boss', 'website'], [(int) $give->amount, (int) $give->balance_after, $give->actor, $give->source]);

        $take = $rows['WEB_TAKE'];
        $this->assertSame(36, strlen($take->id));
        $this->assertNotSame($give->id, $take->id);
        $this->assertSame([30, 120, 'Boss', 'website'], [(int) $take->amount, (int) $take->balance_after, $take->actor, $take->source]);
    }

    /**
     * The website never writes created_at: the column's default is UTC
     * (RunePoints' README), whatever the connection's time zone is.
     */
    public function test_created_at_is_utc(): void
    {
        $this->writer()->credit(self::UUID, 50, 'Boss');

        $seconds = (int) PluginDatabase::table('runepoints', 'transactions')->where('uuid', self::UUID)
            ->value(DB::raw('TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP(3))'));

        $this->assertGreaterThanOrEqual(0, $seconds);
        $this->assertLessThanOrEqual(5, $seconds);
    }

    /**
     * RunePoints' contract: an absolute `points = ?` from a value read earlier
     * loses the game's own takes made meanwhile and creates runes.
     */
    public function test_every_balance_statement_is_relative(): void
    {
        $this->balance(100);
        $statements = [];
        DB::connection('global')->listen(function (QueryExecuted $query) use (&$statements): void {
            if (preg_match('/^\s*(insert|update)\b.*\bbalances\b/is', $query->sql) === 1) {
                $statements[] = $query->sql;
            }
        });

        $this->writer()->credit(self::UUID, 50, 'Boss');
        $this->writer()->credit('00000000-0000-0000-0000-000000000001', 50, 'Boss');
        $this->writer()->debit(self::UUID, 30, 'Boss');

        $this->assertCount(3, $statements);
        $this->assertStringStartsWith('INSERT', ltrim($statements[0]));
        $this->assertStringStartsWith('UPDATE', ltrim($statements[2]));
        foreach ($statements as $sql) {
            $this->assertMatchesRegularExpression('/points\s*=\s*points\s*[+-]\s*\?/i', $sql);
            $this->assertDoesNotMatchRegularExpression('/points\s*=\s*\?/i', $sql);
        }
    }

    /**
     * RunePoints' "Row locks": a row another transaction holds refuses the
     * write after 1 s instead of MySQL's default 50, so the website never
     * holds a row longer than the contract's short transaction.
     */
    public function test_the_lock_wait_is_set_to_one_second_before_every_balance_statement(): void
    {
        $this->balance(100);
        $statements = [];
        DB::connection('global')->listen(function (QueryExecuted $query) use (&$statements): void {
            if (preg_match('/^\s*SET SESSION innodb_lock_wait_timeout = 1\s*$/i', $query->sql) === 1) {
                $statements[] = 'set';
            } elseif (preg_match('/^\s*(insert|update)\b.*\bbalances\b/is', $query->sql) === 1) {
                $statements[] = 'balances';
            }
        });

        $this->writer()->credit(self::UUID, 50, 'Boss');
        $this->writer()->debit(self::UUID, 30, 'Boss');
        $this->assertSame(['set', 'balances', 'set', 'balances'], $statements);

        // A transfer is two transactions (the receiver's row, then the move): the connection may be a new one in each.
        $statements = [];
        $this->writer()->transfer(self::UUID, '00000000-0000-0000-0000-000000000001', 30, 'Steve', '11111111-2222-3333-4444-555555555555');
        $this->assertSame(['set', 'balances', 'set', 'balances', 'balances'], $statements);
    }

    /**
     * A real lock: another connection holds the player's row (its own
     * uncommitted insert), so the credit and the debit wait for it, give up
     * after about 1 s and change nothing.
     */
    public function test_a_row_held_elsewhere_answers_busy_after_about_a_second(): void
    {
        config(['database.connections.global_holder' => config('database.connections.global')]);
        $holder = DB::connection('global_holder');
        $holder->beginTransaction();

        try {
            $holder->table(config('database.plugins.runepoints').'.balances')->insert(['uuid' => self::UUID, 'name' => null, 'points' => 100]);

            foreach (['credit', 'debit'] as $change) {
                $started = microtime(true);
                try {
                    $this->writer()->{$change}(self::UUID, 50, 'Boss');
                    $this->fail("The {$change} did not wait for the held row.");
                } catch (RunesBusy) {
                }
                $this->assertLessThan(5, microtime(true) - $started, "The {$change} waited longer than RunePoints' 1 s.");
            }

            $this->assertNull($this->points());
            $this->assertSame(0, $this->transactionCount());
        } finally {
            $holder->rollBack();
            DB::purge('global_holder');
        }
    }

    /**
     * A change of less than 1 rune would turn the statements around (a
     * negative debit is an unchecked credit), so the writer refuses it before
     * any statement.
     */
    #[DataProvider('amountsBelowOne')]
    public function test_an_amount_below_one_is_refused_and_changes_nothing(string $change, int $amount): void
    {
        $this->balance(100);

        try {
            $this->writer()->{$change}(self::UUID, $amount, 'Boss');
            $this->fail("A {$change} of {$amount} was accepted.");
        } catch (InvalidArgumentException) {
        }

        $this->assertSame(100, $this->points());
        $this->assertSame(0, $this->transactionCount());
    }

    /**
     * @return array<string, array{string, int}>
     */
    public static function amountsBelowOne(): array
    {
        return [
            'a credit of 0' => ['credit', 0],
            'a negative credit' => ['credit', -5],
            'a debit of 0' => ['debit', 0],
            'a negative debit' => ['debit', -5],
        ];
    }

    public function test_a_taken_transaction_id_rolls_the_balance_back(): void
    {
        $this->balance(100);
        $takenId = '11111111-2222-3333-4444-555555555555';
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => $takenId, 'uuid' => self::UUID, 'kind' => 'GIVE', 'amount' => 100, 'balance_after' => 100, 'actor' => 'CONSOLE', 'source' => 'lobby',
        ]);
        $writer = new class($takenId) extends RunePointsWriter
        {
            public function __construct(private readonly string $id) {}

            protected function transactionId(): string
            {
                return $this->id;
            }
        };

        try {
            $writer->credit(self::UUID, 50, 'Boss');
            $this->fail('The repeated transaction id was accepted.');
        } catch (UniqueConstraintViolationException) {
        }

        $this->assertSame(100, $this->points());
        $this->assertSame(1, $this->transactionCount());
    }
}
