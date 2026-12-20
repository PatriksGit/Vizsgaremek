<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Support\RankImages;
use Closure;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * The one way a staff action changes a rank (the Rangok tool): the rank and
 * its log row are both in Center, so one transaction covers them -- never a
 * rank change without its row. Image files live on a disk, outside the
 * transaction: the caller writes a new one before, this takes it back when
 * anything fails, and deletes a replaced one only after the commit.
 */
class RunRankAction
{
    /**
     * In one Center transaction: lock the rank's row (when there is one; gone
     * -> RankNotFound), run the change on that locked row, write the log row.
     * When anything throws, the files stored for this change are forgotten
     * and the error rethrown. After the commit the files the change replaced
     * are forgotten (RankImages::forget keeps any file a rank still uses).
     *
     * The change gets the re-read row, never the caller's copy (which may be
     * FindShopRanks' decorated one with its not-column fields), and
     * returns what to log, or null when nothing changed (no row). A caller
     * that needs the changed rank keeps it from its closure by reference.
     *
     * @param  list<string>  $stored  the urls of the files stored for this change
     * @param  Closure(Rank|null): (array{action: string, group: string, old?: string|null, new?: string|null, replaced?: list<string|null>}|null)  $change
     *
     * @throws RankNotFound when the rank was deleted meanwhile
     */
    public function handle(Account $manager, string $managerEmail, ?Rank $rank, array $stored, Closure $change): void
    {
        try {
            $log = DB::transaction(function () use ($manager, $managerEmail, $rank, $change): ?array {
                $locked = $rank === null ? null : (Rank::query()->lockForUpdate()->find($rank->id) ?? throw new RankNotFound);

                $log = $change($locked);

                if ($log !== null) {
                    ManagementAction::query()->create([
                        'manager_account_id' => $manager->id,
                        'manager_name' => $manager->display_name,
                        'manager_email' => $managerEmail,
                        'action' => $log['action'],
                        'target_account_id' => null,
                        'target_name' => $log['group'],
                        'old_value' => self::fit($log['old'] ?? null),
                        'new_value' => self::fit($log['new'] ?? null),
                    ]);
                }

                return $log;
            });
        } catch (Throwable $exception) {
            // Outside the transaction: inside it, forget() would still see the
            // uncommitted row pointing at the file and keep it.
            foreach ($stored as $url) {
                RankImages::forget($url);
            }

            throw $exception;
        }

        // Plain code after the commit, not DB::afterCommit: the tests wrap
        // everything in a transaction, so a callback would never run there.
        foreach ($log['replaced'] ?? [] as $url) {
            RankImages::forget($url);
        }
    }

    /**
     * A log value cut to its 255-character column (by characters, as MySQL counts them).
     */
    private static function fit(?string $value): ?string
    {
        return $value === null ? null : mb_substr($value, 0, 255);
    }
}
