<?php

namespace App\Actions;

use App\Exceptions\Management\NotEnoughRunes;
use App\Exceptions\Management\ProtectedAccount;
use App\Exceptions\Management\RunesBusy;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Support\GameRedis;
use App\Support\RunePointsWriter;
use InvalidArgumentException;

/**
 * A staff rune change (2026-12-03): a credit or a debit of the player's
 * RunePoints balance with a reason, logged in the Napló, then the game
 * servers are told over Redis, so an online player's balance updates at once.
 *
 * Accepted limit: if the RunePoints commit lands but its answer is lost (MySQL
 * drops mid-commit), RunManagementAction takes back the Napló row although
 * the runes changed. RunePoints' own `transactions` row (source `website`,
 * actor the manager) still records it: rare, and visible in that table. The
 * same holds the other way: when the browser loses the answer (a timeout, a
 * dropped connection), the manager cannot tell whether the change landed, and
 * sending it again would apply it twice (each request is a new transaction
 * id), so the page asks the balance and the Napló again and says so.
 */
class ChangeAccountRunes
{
    public const string CREDIT = 'credit';

    public const string DEBIT = 'debit';

    public function __construct(
        private readonly RunManagementAction $runManagementAction,
        private readonly RunePointsWriter $runePointsWriter,
        private readonly GameRedis $gameRedis,
    ) {}

    /**
     * @param  string  $change  self::CREDIT or self::DEBIT
     * @param  int  $amount  1..1,000,000 (ChangePlayerRunesRequest)
     *
     * @throws ProtectedAccount
     * @throws NotEnoughRunes
     * @throws RunesBusy
     */
    public function handle(Account $manager, string $managerEmail, Account $target, string $change, int $amount, string $reason): void
    {
        $sign = match ($change) {
            self::CREDIT => '+',
            self::DEBIT => '-',
            default => throw new InvalidArgumentException("Unknown rune change [{$change}]."),
        };

        $this->runManagementAction->handle($manager, $managerEmail, $target, ManagementAction::RUNES_CHANGED, null, $sign.$amount.' · '.$reason, function () use ($manager, $target, $change, $amount): void {
            // One RunePoints transaction, committed as the last statement: nothing slow runs while it holds the row.
            if ($change === self::CREDIT) {
                $this->runePointsWriter->credit($target->uuid, $amount, $manager->display_name);
            } else {
                $this->runePointsWriter->debit($target->uuid, $amount, $manager->display_name);
            }
        });

        // Only after the commit (a throw above skips it); a failed publish is reported, never a failed request.
        $this->gameRedis->runesChanged($target->uuid);
    }
}
