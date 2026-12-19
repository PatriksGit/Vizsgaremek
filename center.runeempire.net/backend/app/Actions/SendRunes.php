<?php

namespace App\Actions;

use App\Exceptions\Management\NotEnoughRunes as BalanceTooSmall;
use App\Exceptions\Management\RunesBusy;
use App\Exceptions\Runes\NotEnoughRunes;
use App\Exceptions\Runes\TransferBusy;
use App\Exceptions\Runes\TransferUnavailable;
use App\Models\Account;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Validation\ValidationException;
use PDOException;

/**
 * Sending runes to another player (Átutalás), under RunePoints' README
 * "Website contract": the debit, the credit and both players' `transactions`
 * rows are one transaction (RunePointsWriter::transfer).
 *
 * The transfer id comes from the browser, one per transfer, and is the
 * sender's row's id, so a request sent again (a lost answer, a double click)
 * never sends the runes twice: it answers the transfer that was made.
 */
class SendRunes
{
    public function __construct(
        private readonly RunePointsWriter $runePointsWriter,
        private readonly GameRedis $gameRedis,
    ) {}

    /**
     * @throws NotEnoughRunes
     * @throws TransferBusy
     * @throws TransferUnavailable when RunePoints failed; the same transfer id may be sent again
     * @throws ValidationException when the recipient is the sender, or the transfer id belongs to something else
     */
    public function handle(Account $sender, Account $recipient, int $amount, string $transferId): void
    {
        if ($recipient->uuid === $sender->uuid) {
            throw ValidationException::withMessages(['recipient' => 'Magadnak nem küldhetsz rúnát.']);
        }

        try {
            if (! $this->alreadySent($sender, $recipient, $amount, $transferId)) {
                $this->send($sender, $recipient, $amount, $transferId);
            }
        } catch (PDOException $exception) {
            // Not only a QueryException (its subclass): a connection lost at COMMIT or ROLLBACK throws the bare PDOException.
            report($exception);

            throw new TransferUnavailable($exception);
        }

        // Only after the commit. Also for a repeated request: the first one may have died before it got here.
        $this->gameRedis->runesChanged($sender->uuid);
        $this->gameRedis->runesChanged($recipient->uuid);
    }

    private function send(Account $sender, Account $recipient, int $amount, string $transferId): void
    {
        try {
            $this->runePointsWriter->transfer($sender->uuid, $recipient->uuid, $amount, $sender->display_name, $transferId);
        } catch (UniqueConstraintViolationException|BalanceTooSmall|RunesBusy $exception) {
            // The same request may have gone through in parallel (a double click): it then took the id, and maybe the
            // runes this one misses. This one changed nothing.
            if ($this->alreadySent($sender, $recipient, $amount, $transferId)) {
                return;
            }

            throw match (true) {
                $exception instanceof BalanceTooSmall => new NotEnoughRunes,
                $exception instanceof RunesBusy => new TransferBusy($exception),
                // The id is some other rune transaction's (a game server's, say).
                default => self::idTaken(),
            };
        }
    }

    /**
     * Whether this very transfer was made already.
     *
     * @throws ValidationException when the id is another rune transaction's
     */
    private function alreadySent(Account $sender, Account $recipient, int $amount, string $transferId): bool
    {
        $receivedId = RunePointsWriter::receivedId($transferId);
        $rows = PluginDatabase::table('runepoints', 'transactions')
            ->whereIn('id', [$transferId, $receivedId])
            ->get(['id', 'uuid', 'amount'])
            ->keyBy('id');

        $sent = $rows->get($transferId);
        if ($sent === null) {
            return false;
        }
        if ($sent->uuid !== $sender->uuid || (int) $sent->amount !== $amount || $rows->get($receivedId)?->uuid !== $recipient->uuid) {
            throw self::idTaken();
        }

        return true;
    }

    private static function idTaken(): ValidationException
    {
        return ValidationException::withMessages(['transfer_id' => 'Ez az átutalás már nem folytatható. Zárd be az ablakot, és kezdd újra.']);
    }
}
