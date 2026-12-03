<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;

class DeleteRank
{
    public function __construct(private readonly RunRankAction $runRankAction) {}

    /**
     * Delete a rank for good (owner, 2026-11-30: no archive), logged as
     * rank_deleted with its name. The locked row is deleted; its GIF and
     * prefix image are forgotten after the commit (RankImages::forget keeps a
     * seeded path and a file another rank still uses).
     *
     * @throws RankNotFound when the rank was deleted meanwhile
     */
    public function handle(Account $manager, string $managerEmail, Rank $rank): void
    {
        $this->runRankAction->handle($manager, $managerEmail, $rank, [], function (?Rank $locked): array {
            /** @var Rank $locked */
            $locked->delete();

            return [
                'action' => ManagementAction::RANK_DELETED,
                'group' => $locked->group,
                'old' => $locked->name,
                'replaced' => [$locked->gif_url, $locked->prefix_url],
            ];
        });
    }
}
