<?php

namespace App\Actions;

use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Http\UploadedFile;
use InvalidArgumentException;

class ChangeRankImage
{
    public function __construct(private readonly RunRankAction $runRankAction) {}

    /**
     * Replace a rank's banner GIF or prefix image with an already validated
     * upload (RankGifRequest / RankPrefixRequest), or remove the prefix
     * (null). The new file is written first under a new name, then the locked
     * row points at it, logged as rank_gif_changed / rank_prefix_changed
     * without values; RunRankAction forgets the new file if that fails and
     * the old one after the commit. Removing a prefix the rank does not have
     * changes nothing and writes no row.
     *
     * @param  'gif_url'|'prefix_url'  $column
     *
     * @throws RankNotFound when the rank was deleted meanwhile (the new file is gone again)
     */
    public function handle(Account $manager, string $managerEmail, Rank $rank, string $column, ?UploadedFile $file): void
    {
        [$extension, $action] = match ($column) {
            'gif_url' => ['gif', ManagementAction::RANK_GIF_CHANGED],
            'prefix_url' => ['png', ManagementAction::RANK_PREFIX_CHANGED],
        };

        if ($file === null && $column === 'gif_url') {
            // No rank goes on sale without a GIF (owner, 2026-11-17): it is only ever replaced.
            throw new InvalidArgumentException('A rank always keeps its GIF.');
        }

        $url = $file === null ? null : RankImages::store($file, $extension);

        $this->runRankAction->handle($manager, $managerEmail, $rank, $url === null ? [] : [$url], function (?Rank $locked) use ($column, $url, $action): ?array {
            /** @var Rank $locked */
            $old = $locked->getAttribute($column);

            if ($old === null && $url === null) {
                return null;
            }

            $locked->setAttribute($column, $url);
            $locked->save();

            return ['action' => $action, 'group' => $locked->group, 'replaced' => [$old]];
        });
    }
}
