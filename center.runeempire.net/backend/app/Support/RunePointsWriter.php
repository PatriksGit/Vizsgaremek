<?php

namespace App\Support;

use App\Exceptions\Management\NotEnoughRunes;
use App\Exceptions\Management\RunesBusy;
use Closure;
use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

/**
 * The website's rune writes into the RunePoints plugin's database, under its
 * README "Website contract": every balance change is relative (never an
 * absolute `points = ?`, which would lose the game's own changes made
 * meanwhile), a debit is decided by the affected rows so the balance never
 * goes below 0, and each change is ONE short transaction with its
 * `transactions` row and nothing slow inside (a game server waits only 1 s for
 * a held row, and so does the website: see write()). A failed statement makes
 * Laravel's transaction() roll the whole transaction back. The game is told
 * over Redis by the caller, after the commit.
 *
 * `created_at` is never written: the column defaults to UTC_TIMESTAMP(3).
 */
class RunePointsWriter
{
    /** The website's own `transactions.kind` values. */
    public const string KIND_CREDIT = 'WEB_GIVE';

    public const string KIND_DEBIT = 'WEB_TAKE';

    /** A rank bought with runes; the row's id is the RuneWeb order's `purchase_ref`. */
    public const string KIND_RANK = 'WEB_RANK';

    /** `transactions.source` of every website change. */
    public const string SOURCE = 'website';

    /**
     * Adds runes; a player who never joined gets a row without a name
     * (RunePoints fills it at the first join).
     *
     * @param  int  $amount  at least 1
     * @return int the balance after
     *
     * @throws RunesBusy when the row stayed held by another transaction past 1 s, or in a deadlock
     */
    public function credit(string $uuid, int $amount, string $actor): int
    {
        return $this->write($uuid, self::KIND_CREDIT, $amount, $actor, function (Connection $db, string $balances) use ($uuid, $amount): void {
            $db->insert("INSERT INTO {$balances} (uuid, name, points) VALUES (?, NULL, ?) ON DUPLICATE KEY UPDATE points = points + ?", [$uuid, $amount, $amount]);
        });
    }

    /**
     * Takes runes, only when the balance holds them.
     *
     * @param  int  $amount  at least 1
     * @return int the balance after
     *
     * @throws NotEnoughRunes when the balance is smaller, or the player has no balance row
     * @throws RunesBusy when the row stayed held by another transaction past 1 s, or in a deadlock
     */
    public function debit(string $uuid, int $amount, string $actor): int
    {
        return $this->write($uuid, self::KIND_DEBIT, $amount, $actor, $this->take($uuid, $amount));
    }

    /**
     * Takes the price of a purchase and, in the same transaction, writes what
     * was bought ($order, on the same connection): both stand or neither does.
     *
     * @param  string  $purchaseId  the `transactions` id; a repeated one is refused by the primary key
     * @param  Closure(Connection): void  $order
     * @return int the balance after
     *
     * @throws NotEnoughRunes when the balance is smaller, or the player has no balance row
     * @throws RunesBusy when the row stayed held by another transaction past 1 s, or in a deadlock
     * @throws UniqueConstraintViolationException when the purchase id is taken; nothing changed
     */
    public function purchase(string $uuid, int $amount, string $actor, string $purchaseId, Closure $order): int
    {
        return $this->write($uuid, self::KIND_RANK, $amount, $actor, $this->take($uuid, $amount), $purchaseId, $order);
    }

    /**
     * The conditional debit, decided by the affected rows.
     *
     * @return Closure(Connection, string): void
     */
    private function take(string $uuid, int $amount): Closure
    {
        return function (Connection $db, string $balances) use ($uuid, $amount): void {
            if ($db->update("UPDATE {$balances} SET points = points - ? WHERE uuid = ? AND points >= ?", [$amount, $uuid, $amount]) === 0) {
                throw new NotEnoughRunes;
            }
        };
    }

    /**
     * The id of the change's `transactions` row: a fresh one per change (a
     * repeated id is refused by the primary key and rolls the change back).
     */
    protected function transactionId(): string
    {
        return (string) Str::uuid();
    }

    /**
     * The lock wait is set to 1 s, like RunePoints' own writes (its README
     * "Row locks"): MySQL's default 50 s would let a row a game server holds
     * keep this transaction, and so this player's row, waiting far past the
     * contract's "Short transactions" (a row held over about 5 s stalls a
     * server's database thread and loses `/runa give` payouts), and past the
     * frontend's 15 s timeout, which invites a second click.
     *
     * A lock wait timeout (1205) or a deadlock (1213) is a clean refusal that
     * may be sent again: RunesBusy. With InnoDB's default
     * innodb_rollback_on_timeout=OFF MySQL itself takes back only the
     * timed-out statement (a deadlock it rolls back whole), but Laravel's
     * transaction() rolls the whole transaction back before the exception
     * reaches the catch here, so nothing of the change stays.
     *
     * @param  Closure(Connection, string): void  $change  the one balance statement
     * @param  string|null  $id  the `transactions` id, or null for a fresh one
     * @param  (Closure(Connection): void)|null  $alongside  written in the same transaction, after the `transactions` row
     *
     * @throws RunesBusy
     */
    private function write(string $uuid, string $kind, int $amount, string $actor, Closure $change, ?string $id = null, ?Closure $alongside = null): int
    {
        if ($amount < 1) {
            // A negative debit would be an unchecked credit, a negative credit an unchecked debit.
            throw new InvalidArgumentException("A rune change is at least 1 rune, got [{$amount}].");
        }

        $db = DB::connection('global');
        $database = (string) config('database.plugins.runepoints');

        try {
            return $this->transaction($db, $database, $uuid, $kind, $amount, $actor, $change, $id, $alongside);
        } catch (Throwable $exception) {
            throw self::isBusy($exception) ? new RunesBusy($exception) : $exception;
        }
    }

    /**
     * Whether MySQL refused a statement because another transaction held the
     * row: after the lock wait (1205) or in a deadlock (1213). Laravel hands
     * it on as a QueryException, or wrapped in a DeadlockException inside an
     * outer transaction (the tests' wrapping one).
     */
    private static function isBusy(Throwable $exception): bool
    {
        for ($cause = $exception; $cause !== null; $cause = $cause->getPrevious()) {
            if ($cause instanceof QueryException && in_array($cause->errorInfo[1] ?? null, [1205, 1213], true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  Closure(Connection, string): void  $change
     * @param  (Closure(Connection): void)|null  $alongside
     */
    private function transaction(Connection $db, string $database, string $uuid, string $kind, int $amount, string $actor, Closure $change, ?string $id = null, ?Closure $alongside = null): int
    {
        return $db->transaction(function () use ($db, $database, $uuid, $kind, $amount, $actor, $change, $id, $alongside): int {
            // The first statement inside the transaction, not before it: if the
            // connection dropped in between, beginTransaction() would reconnect
            // to a new session with the server's 50 s again. A session variable
            // set here still holds for the statements after it.
            $db->statement('SET SESSION innodb_lock_wait_timeout = 1');

            $change($db, "`{$database}`.`balances`");

            $balanceAfter = (int) $db->table("{$database}.balances")->where('uuid', $uuid)->value('points');

            $db->table("{$database}.transactions")->insert([
                'id' => $id ?? $this->transactionId(),
                'uuid' => $uuid,
                'kind' => $kind,
                'amount' => $amount,
                'balance_after' => $balanceAfter,
                'actor' => $actor,
                'source' => self::SOURCE,
            ]);

            if ($alongside !== null) {
                $alongside($db);
            }

            return $balanceAfter;
        });
    }
}
